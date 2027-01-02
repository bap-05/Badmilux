"""Run against the disposable database in compose.cart-test.yml only."""
from concurrent.futures import ThreadPoolExecutor
from os import getenv
from threading import Barrier
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, insert, select

from app.api.v1.endpoints import auth
from app.db.session import SessionLocal, engine
from app.main import app
from app.models.shop import addresses, roles, sessions, users
from app.repositories import addresses as repo
from app.schemas.addresses import AREAS

BASE = "/api/v1/addresses"
ORIGIN = {"Origin": "http://localhost:5173"}
DATA = {"name": "Nguyễn An", "phone": "0901234567", "areaCode": "00004", "detail": "12 Đường A"}


@pytest.fixture
def new_customer():
    if (getenv("BADMILUX_CART_TEST"), engine.url.host, engine.url.database) != (
        "1", "127.0.0.1", "badmilux_cart_test",
    ):
        pytest.skip("Requires the isolated MySQL service in compose.cart-test.yml")
    created = []

    def make():
        email, password = f"{uuid4().hex}@example.com", uuid4().hex
        with SessionLocal.begin() as db:
            if not db.scalar(select(roles.c.id).where(roles.c.ten_vai_tro == "KHACH")):
                db.execute(insert(roles).values(ten_vai_tro="KHACH"))
            uid = auth.create_customer(db, email, "Address Test", auth.passwords.hash(password))
        created.append(uid)
        return uid, {"email": email, "password": password}

    yield make
    # Separate connections are needed for races. Remove only this test's committed fixtures.
    with SessionLocal.begin() as db:
        db.execute(delete(addresses).where(addresses.c.nguoi_dung_id.in_(created)))
        db.execute(delete(sessions).where(sessions.c.nguoi_dung_id.in_(created)))
        db.execute(delete(users).where(users.c.id.in_(created)))


@pytest.fixture
def buyer(new_customer):
    uid, credentials = new_customer()
    with TestClient(app, headers=ORIGIN) as client:
        assert client.post("/api/v1/auth/login", json=credentials).status_code == 200
        yield client, uid


def create(client, **values):
    response = client.post(BASE, json={**DATA, **values})
    assert response.status_code == 201, response.text
    return response.json()


def path(item):
    return f"{BASE}/{item['id']}"


def test_area_codes_and_openapi():
    assert len(AREAS) == 3321
    assert len({province for province, ward in AREAS.values()}) == 34
    assert AREAS["00004"] == ("Thành phố Hà Nội", "Phường Ba Đình")
    paths = app.openapi()["paths"]
    schemas = app.openapi()["components"]["schemas"]
    assert set(schemas["CreateAddress"]["required"]) == {"name", "phone", "detail", "areaCode"}
    assert set(schemas["UpdateAddress"]["properties"]) == {"name", "phone", "detail", "areaCode"}
    assert set(paths[BASE]) == {"get", "post"}
    assert set(paths[BASE + "/{address_id}"]) == {"patch", "delete"}
    assert set(paths[BASE + "/{address_id}/default"]) == {"put"}


def test_crud_and_default_protection(buyer):
    client, _ = buyer
    areas = client.get(BASE + "/areas").json()
    assert areas["Thành phố Hà Nội"]["Phường Ba Đình"] == "00004"
    assert sum(len(wards) for wards in areas.values()) == len(AREAS)
    result = client.get(BASE)
    assert result.json() == [] and result.headers["cache-control"] == "no-store"
    first = create(client, name="  Nguyễn An  ", phone="090 123 4567")
    assert first == {
        **DATA, "id": first["id"], "isDefault": False,
        "province": "Thành phố Hà Nội", "ward": "Phường Ba Đình",
    }
    default = client.put(path(first) + "/default").json()
    assert default == [{**first, "isDefault": True}]
    assert client.delete(path(first)).status_code == 409
    changes = {"areaCode": "00008", "detail": "8 Đường B"}
    edited = client.patch(path(first), json=changes).json()
    assert edited == {**default[0], **changes, "ward": "Phường Ngọc Hà"}
    second = create(client, isDefault=True)
    assert client.get(BASE).json() == [second, {**edited, "isDefault": False}]
    for _ in range(2):
        assert client.put(path(first) + "/default").json() == [edited, {**second, "isDefault": False}]
    assert client.delete(path(first)).status_code == 409
    result = client.delete(path(second))
    assert result.status_code == 204 and result.content == b""
    assert client.delete(path(second)).status_code == 404
    assert client.get(BASE).json() == [edited]


def test_legacy_and_owner_isolation(buyer, new_customer):
    client, uid = buyer
    other, _ = new_customer()
    with SessionLocal.begin() as db:
        for owner in (uid, other):
            address_id = db.execute(insert(addresses).values(
                nguoi_dung_id=owner, ten_nguoi_nhan="Test", so_dien_thoai="0901234567",
                dia_chi_chi_tiet="Dòng cũ", mac_dinh=True,
            )).lastrowid
    legacy, = client.get(BASE).json()
    assert legacy["areaCode"] is None and legacy["ward"] is None and legacy["detail"] == "Dòng cũ"
    forbidden = f"{BASE}/{address_id}"
    assert client.patch(forbidden, json={"name": "Test"}).status_code == 404
    assert client.delete(forbidden).status_code == 404
    assert client.put(forbidden + "/default").status_code == 404
    assert client.get(BASE).json() == [legacy]
    assert client.patch(path(legacy), json=DATA).json()["areaCode"] == "00004"


def test_session_and_input_validation(buyer):
    client, _ = buyer
    with TestClient(app, headers=ORIGIN) as guest:
        assert guest.get(BASE).status_code == 401
        assert guest.get(BASE + "/areas").status_code == 401
        assert guest.post(BASE, json=DATA).status_code == 401
    assert client.post(BASE, json=DATA, headers={"Origin": "https://other.invalid"}).status_code == 403
    for extra in ({"isDefault": 1}, {"email": "other@example.com"}, {"userId": 1}):
        assert client.post(BASE, json={**DATA, **extra}).status_code == 422
    first = create(client)
    for changes in (
        {"phone": "---------"}, {"phone": "01234abcd"}, {"name": " "}, {"name": "x" * 151},
        {"areaCode": "99999"}, {"areaCode": 4}, {"areaCode": "4"}, {"detail": "x" * 256},
        {"detail": None}, {"province": "Tỉnh khác"}, {"nguoi_dung_id": 2},
    ):
        assert client.post(BASE, json={**DATA, **changes}).status_code == 422
        assert client.patch(path(first), json=changes).status_code == 422
    for changes in ({}, {"isDefault": True}, {"phone": None}):
        assert client.patch(path(first), json=changes).status_code == 422
    assert client.get(BASE).json() == [first]
    assert client.delete(BASE + "/0").status_code == 422
    assert client.delete(BASE + "/" + str(2**63)).status_code == 422
    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.get(BASE).status_code == 401


def test_duplicates_and_partial_updates(buyer, new_customer):
    client, _ = buyer
    primary = create(client, detail="Nhà riêng", isDefault=True)
    saved = create(client)
    for data in (DATA, {**DATA, "name": "  NGUYỄN   an ", "phone": "090 123-4567",
                        "detail": "12   đường a", "isDefault": True}):
        response = client.post(BASE, json=data)
        assert response.status_code == 409
        assert "đã có trong sổ địa chỉ" in response.json()["detail"]
    assert client.patch(path(primary), json={"detail": DATA["detail"]}).status_code == 409
    assert client.patch(path(saved), json={"name": DATA["name"]}).status_code == 200
    assert client.get(BASE).json() == [primary, saved]
    for changes in ({"name": "Nguyễn Ân"}, {"phone": "0901234568"}, {"areaCode": "00008"}):
        create(client, **changes)
    _, credentials = new_customer()
    with TestClient(app, headers=ORIGIN) as other:
        assert other.post("/api/v1/auth/login", json=credentials).status_code == 200
        create(other)


def test_failed_switch_rolls_back(buyer, monkeypatch):
    client, _ = buyer
    first, second = create(client, isDefault=True), create(client, detail="Nhà thứ hai")

    def fail(*args):
        raise RuntimeError("simulated failure after clearing default")

    monkeypatch.setattr(repo, "change", fail)
    with pytest.raises(RuntimeError, match="simulated failure"):
        client.put(path(second) + "/default")
    assert client.get(BASE).json() == [first, second]


def race(*calls):
    barrier = Barrier(len(calls))

    def run(call):
        barrier.wait(timeout=10)
        return call().status_code

    with ThreadPoolExecutor(max_workers=len(calls)) as pool:
        return list(pool.map(run, calls))


def test_concurrent_duplicate_creates(buyer):
    client, _ = buyer
    statuses = race(lambda: client.post(BASE, json=DATA), lambda: client.post(BASE, json=DATA))
    assert sorted(statuses) == [201, 409]
    assert len(client.get(BASE).json()) == 1


def test_concurrent_default_and_delete(buyer):
    client, _ = buyer
    a, b = create(client), create(client, detail="Nhà thứ hai")
    assert race(
        lambda: client.put(path(a) + "/default"),
        lambda: client.put(path(b) + "/default"),
    ) == [200, 200]
    current, other = client.get(BASE).json()
    assert current["isDefault"] and not other["isDefault"]
    result = race(
        lambda: client.put(path(other) + "/default"),
        lambda: client.delete(path(other)),
    )
    assert result in ([200, 409], [404, 204])
    rows = client.get(BASE).json()
    assert sum(row["isDefault"] for row in rows) == 1
    assert rows[0]["id"] == (other if result[0] == 200 else current)["id"]
