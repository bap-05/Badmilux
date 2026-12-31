"""Returns integration tests run only against the disposable checkout database."""
from base64 import b64encode
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from io import BytesIO
from uuid import uuid4

import pytest
from fastapi import HTTPException
from PIL import Image
from sqlalchemy import func, insert, select, update

from app.api.v1.endpoints import auth
from app.db.session import SessionLocal
from app.models.catalog import ProductVariant
from app.models.shop import orders, order_history, order_items, payments, roles, users
from app.services import returns
from test_cart import add, buyer, variants, customer, pytestmark
from test_orders import buy, advance, manager, confirmed, ORDERS, ADMIN


def image():
    stream = BytesIO()
    Image.new("RGB", (8, 8), "green").save(stream, "PNG")
    return b64encode(stream.getvalue()).decode()


def action(version, **data):
    return dict(version=version, requestKey=str(uuid4()), **data)


@pytest.fixture(autouse=True)
def isolated_login_attempts(monkeypatch):
    # TestClient shares a single client IP across the checkout and returns suites.
    monkeypatch.setattr(auth, "attempts", {})


@pytest.fixture
def completed(buyer, variants, manager):
    client, uid = buyer
    admin, actor = manager
    path = buy(client, variants[0])
    for stage in ["DA_XAC_NHAN", "DANG_DONG_GOI", "DANG_GIAO", "DA_GIAO"]:
        assert advance(admin, path, stage).is_success
    url = ORDERS + path
    detail = client.get(url).json()
    assert client.get(url + "/return-eligibility").json()["blocked"]
    with SessionLocal.begin() as db:
        db.execute(insert(payments).values(don_hang_id=detail["id"], phuong_thuc="COD", so_tien=detail["total"],
                                           trang_thai="THANH_CONG", ngay_thanh_toan=func.now()))
    assert client.post(url + "/confirm-receipt", json={"version": detail["version"]}).is_success
    assert admin.get("/api/v1/admin/returns").status_code == 403
    with SessionLocal.begin() as db:
        role = db.scalar(select(roles.c.id).where(roles.c.ten_vai_tro == "ADMIN"))
        if not role:
            role = db.execute(insert(roles).values(ten_vai_tro="ADMIN")).lastrowid
        db.execute(update(users).where(users.c.id == actor).values(vai_tro_id=role))
    eligibility = client.get(url + "/return-eligibility").json()
    assert not eligibility["blocked"], eligibility
    assert "REQUEST_RETURN" in client.get(url).json()["allowedActions"]
    assert "REQUEST_RETURN" in client.get(ORDERS).json()["items"][0]["allowedActions"]
    item = detail["items"][0]["id"]
    body = action(eligibility["version"], received=True, images=[image()],
                  items=[dict(orderItemId=item, quantity=2, reason="HANG_LOI")])
    return client, admin, url, body, item, variants[0].id


def test_ownership_evidence_and_withdraw(completed):
    client, admin, url, body, item, _ = completed
    post = url + "/returns"
    for images in ([], [image()] * 5, ["!!!!"], [b64encode(b"text").decode()]):
        assert client.post(post, json=dict(body, images=images)).status_code == 422
    for data in (dict(quantity=3), dict(reason="GIAO_THIEU"), dict(orderItemId=item + 1)):
        assert client.post(post, json=dict(body, items=[dict(body["items"][0], **data)])).status_code == 422
    result = client.post(post, json=body)
    assert result.status_code == 201, result.text
    assert client.post(post, json=body).json() == result.json()
    new = dict(body, requestKey=str(uuid4()))
    assert client.post(post, json=new).status_code == 409
    path = "/api/v1/returns/" + str(result.json()["id"])
    detail = client.get(path).json()
    photo = path + "/evidence/" + str(detail["images"][0])
    assert client.get(photo).headers["content-type"] == "image/webp"
    assert "no-store" in admin.get(photo).headers["cache-control"]
    other, _ = customer()
    with other:
        for endpoint in (path, photo, url + "/return-eligibility"):
            assert other.get(endpoint).status_code == 404
        assert other.post(path + "/withdraw", json=action(1)).status_code == 404
    assert client.post(path + "/withdraw", json=action(1)).is_success
    assert "RESUBMIT_RETURN" in client.get(url).json()["allowedActions"]
    result = client.post(post, json=new)
    assert result.status_code == 201
    target = "/api/v1/admin/returns/" + str(result.json()["id"])
    assert admin.post(target + "/decision", json=action(1, items=[
        dict(orderItemId=item, approved=0, reason="Sai sản phẩm")
    ])).is_success
    assert client.post(post, json=dict(body, requestKey=str(uuid4()))).status_code == 409
    assert client.get(url).json()["status"] == "HOAN_THANH"
    assert admin.get("/api/v1/admin/returns?status=TU_CHOI").json()["total"] >= 1


@pytest.mark.parametrize("approved,accepted,restock", [(2, 2, 1), (1, 1, 0), (2, 0, 0)])
def test_inspection(completed, approved, accepted, restock):
    client, admin, url, body, item, variant_id = completed
    ident = client.post(url + "/returns", json=body).json()["id"]
    path = "/api/v1/admin/returns/" + str(ident)
    decision = action(1, items=[dict(orderItemId=item, approved=approved, reason="Đã xem ảnh")])
    assert client.post(path + "/decision", json=decision).status_code == 403
    assert admin.post(path + "/decision", json=decision).is_success
    assert client.post(f"/api/v1/returns/{ident}/withdraw", json=action(2)).status_code == 409
    values = dict(orderItemId=item, received=approved, accepted=accepted, restock=restock)
    if accepted < approved:
        assert admin.post(path + "/inspection", json=action(2, items=[values])).status_code == 422
        values["reason"] = "Hàng không đúng"
    inspect = action(2, items=[values])
    for _ in range(2):
        result = admin.post(path + "/inspection", json=inspect)
        assert result.is_success, result.text
    result = admin.get(path).json()
    assert result["amount"] == accepted * 100 and result["refundStatus"] is None
    assert len(result["history"]) == 3
    assert client.get(url).json()["status"] == ("HOAN_HANG" if accepted == 2 else "HOAN_THANH")
    with SessionLocal() as db:
        assert db.get(ProductVariant, variant_id).stock == 3 + restock


def test_studio_inspection_restocks_racket_only(completed, variants):
    client, admin, url, body, item, variant_id = completed
    material = variants[1]
    with SessionLocal.begin() as db:
        db.execute(update(order_items).where(order_items.c.id == item).values(
            bien_the_day_id=material.id, muc_cang_kg=10, mau_day="Đen", gia_day=15,
            gia_quan_can=0, phi_cang_day=5, phi_quan_can=0, trang_thai_cang_day="HOAN_THANH",
            mo_ta_bien_the={"designSummary": "Dây đen · 10 kg"}))
        db.get(ProductVariant, variant_id).price = 250
    case_id = client.post(url + "/returns", json=body).json()["id"]
    path = "/api/v1/admin/returns/" + str(case_id)
    assert admin.post(path + "/decision", json=action(1, items=[
        dict(orderItemId=item, approved=2)])).is_success
    values = dict(orderItemId=item, received=1, accepted=1, restock=1)
    assert admin.post(path + "/inspection", json=action(2, items=[values])).status_code == 422
    values["reason"] = "Thiếu một bộ vợt"
    assert admin.post(path + "/inspection", json=action(2, items=[dict(values, restock=2)])).status_code == 422
    assert admin.post(path + "/inspection", json=action(2, items=[values])).is_success
    assert admin.get(path).json()["amount"] == 80
    assert client.get(url).json()["status"] == "HOAN_THANH"
    with SessionLocal() as db:
        assert db.get(ProductVariant, variant_id).stock == 4
        assert db.get(ProductVariant, material.id).stock == 5


def test_deadline(completed, monkeypatch):
    client, _, url, body, *_ = completed
    with SessionLocal() as db:
        stamp = db.scalar(select(order_history.c.ngay_thay_doi).where(
            order_history.c.don_hang_id == int(url.split("/")[-1]), order_history.c.trang_thai_moi == "DA_GIAO"))
    for seconds in (-1, 0, 1):
        monkeypatch.setattr(returns, "now", lambda: stamp + timedelta(hours=168, seconds=seconds))
        assert bool(client.get(url + "/return-eligibility").json()["blocked"]) == (seconds >= 0)
    assert client.post(url + "/returns", json=body).status_code == 409


def test_verified_partial_delivery(buyer, variants, manager, monkeypatch):
    client, _ = buyer
    admin, actor = manager
    add(client, variants[0], 3)
    cart = add(client, variants[1], 1).json()
    payload = confirmed(client, {"source": "CART", "items": [
        {"lineId": i["lineId"], "quantity": i["quantity"]} for i in cart["items"]]})
    path = "/" + str(client.post(ORDERS, json=payload).json()["id"])
    url = ORDERS + path
    for stage in ["DA_XAC_NHAN", "DANG_DONG_GOI", "DANG_GIAO", "DA_GIAO"]:
        assert advance(admin, path, stage).is_success
    assert admin.post("/api/v1/payments/orders" + path + "/cod/confirm").is_success
    order = client.get(url).json()
    item = next(i["id"] for i in order["items"] if i["quantity"] == 3)
    missing = next(i["id"] for i in order["items"] if i["quantity"] == 1)
    version = order["version"]
    deadline = client.get(url + "/return-eligibility").json()["expiresAt"]
    report = dict(version=version, description="Thiếu hai sản phẩm")
    line = dict(orderItemId=item, received=2)
    absent = dict(orderItemId=missing, received=0)
    for bad in [[line], [line, line], [dict(line, received=4), absent],
                [dict(line, received=3), dict(absent, received=1)],
                [dict(line, orderItemId=item + 100), absent], [dict(line, received=-1), absent]]:
        assert client.post(url + "/report-missing", json=dict(report, items=bad)).status_code == 422
    for _ in range(2):
        assert client.post(url + "/report-missing", json=dict(report, items=[line, absent])).status_code == 204
    pending = client.get(url).json()
    assert sorted(i["reportedReceived"] for i in pending["items"]) == [0, 2]
    assert "HOAN_THANH" not in pending["allowedActions"]
    consent = dict(version=version, items=[absent, line])
    assert client.post(url + "/confirm-receipt", json=consent).status_code == 409
    verify = ADMIN + path + "/verify-delivery"
    decision = dict(consent, conclusion="Đã đối chiếu với bên giao hàng")
    assert client.post(verify, json=decision).status_code == 403
    assert admin.post(verify, json=decision).status_code == 403
    queue = "/api/v1/admin/delivery-reports"
    assert client.get(queue).status_code == 403
    assert admin.get(queue).status_code == 403
    with SessionLocal.begin() as db:
        role = db.scalar(select(roles.c.id).where(roles.c.ten_vai_tro == "ADMIN"))
        if not role:
            role = db.execute(insert(roles).values(ten_vai_tro="ADMIN")).lastrowid
        db.execute(update(users).where(users.c.id == actor).values(vai_tro_id=role))
    match = dict(q=order["orderCode"])
    waiting = admin.get(queue, params=match).json()["items"]
    assert len(waiting) == 1 and sorted(i["reported"] for i in waiting[0]["items"]) == [0, 2]
    assert admin.post(verify, json=dict(decision, version=version-1)).status_code == 409
    assert admin.post(verify, json=dict(decision, items=[dict(line, received=0), absent])).status_code == 422
    assert admin.post(verify, json=decision).status_code == 204
    assert admin.post(verify, json=decision).status_code == 204
    assert admin.post(verify, json=dict(decision, items=[dict(line, received=3), absent])).status_code == 409
    assert not admin.get(queue, params=match).json()["items"]
    assert client.get(url).json()["deliveryConclusion"] == decision["conclusion"]
    assert sorted(i["verifiedReceived"] for i in client.get(ORDERS).json()["items"][0]["items"]) == [0, 2]
    assert client.post(url + "/confirm-receipt", json=dict(version=version)).status_code == 409
    assert client.post(url + "/confirm-receipt", json=dict(consent, items=[dict(line, received=3), absent])).status_code == 409
    assert client.post(url + "/confirm-receipt", json=consent).is_success
    assert "REQUEST_RETURN" in client.get(url).json()["allowedActions"]
    eligible = client.get(url + "/return-eligibility").json()
    assert eligible["expiresAt"] == deadline
    assert {i["orderItemId"]: i["returnableQuantity"] for i in eligible["items"]} == {item: 2, missing: 0}
    assert not eligible["requests"]
    claim = action(eligible["version"], received=True, images=[image()])
    assert client.post(url + "/returns", json=dict(claim, items=[
        dict(orderItemId=missing, quantity=1, reason="HANG_LOI")])).status_code == 422
    for n, expected in [(3, 422), (2, 201)]:
        result = client.post(url + "/returns", json=dict(claim, items=[
            dict(orderItemId=item, quantity=n, reason="HANG_LOI")]))
        assert result.status_code == expected, result.text
    assert client.post("/api/v1/returns/" + str(result.json()["id"]) + "/withdraw", json=action(1)).is_success
    stamp = returns.now() + timedelta(days=8)
    monkeypatch.setattr(returns, "now", lambda: stamp)
    assert client.post(url + "/returns", json=dict(claim, requestKey=str(uuid4()), items=[
        dict(orderItemId=item, quantity=1, reason="HANG_LOI")])).status_code == 409


def test_concurrent_requests(completed):
    client, _, url, body, *_ = completed
    with ThreadPoolExecutor(max_workers=2) as pool:
        requests = [pool.submit(client.post, url + "/returns", json=dict(body, requestKey=str(uuid4())))
                    for _ in range(2)]
        assert sorted(r.result().status_code for r in requests) == [201, 409]
    assert len(client.get(url + "/return-eligibility").json()["requests"]) == 1


def test_failed_inventory_write_rolls_back(completed, monkeypatch):
    client, admin, url, body, item, sku = completed
    case_id = client.post(url + "/returns", json=body).json()["id"]
    path = f"/api/v1/admin/returns/{case_id}"
    assert admin.post(path + "/decision", json=action(1, items=[
        dict(orderItemId=item, approved=2)])).is_success

    def unavailable(*args):
        raise HTTPException(409, "Kho bận")

    monkeypatch.setattr(returns, "lock_skus", unavailable)
    assert admin.post(path + "/inspection", json=action(2, items=[
        dict(orderItemId=item, received=2, accepted=2, restock=1)])).status_code == 409
    case = admin.get(path).json()
    assert case["items"][0]["accepted"] is None and case["version"] == 2
    assert client.get(url).json()["status"] == "HOAN_THANH"
    with SessionLocal() as db:
        assert db.get(ProductVariant, sku).stock == 3


def test_reconciled_refund_is_separate(completed):
    client, admin, url, body, item, sku = completed
    case_id = client.post(url + "/returns", json=body).json()["id"]
    path = f"/api/v1/admin/returns/{case_id}"
    assert admin.post(path + "/decision", json=action(1, items=[
        dict(orderItemId=item, approved=2)])).is_success
    assert admin.post(path + "/inspection", json=action(2, items=[
        dict(orderItemId=item, received=2, accepted=2, restock=1)])).is_success
    case = admin.get(path).json()
    args = dict(case_id=case_id, order_id=case["orderId"], payment_id=case["paymentId"],
                reference=str(uuid4()), value=case["amount"])
    with SessionLocal.begin() as db, pytest.raises(HTTPException):
        returns.sync_refund_result(db, **dict(args, value=201), status="THANH_CONG")
    for status in ("DANG_CHO", "THAT_BAI", "THANH_CONG", "THANH_CONG"):
        with SessionLocal.begin() as db:
            returns.sync_refund_result(db, **args, status=status)
        customer_view = client.get(f"/api/v1/returns/{case_id}").json()
        assert customer_view["refundStatus"] == status
        assert customer_view["status"] == "DA_KIEM_NHAN"
        assert customer_view["orderStatus"] == "HOAN_HANG"
    with SessionLocal.begin() as db, pytest.raises(HTTPException):
        returns.sync_refund_result(db, **args, status="THAT_BAI")
    with SessionLocal() as db:
        assert db.get(ProductVariant, sku).stock == 4
    assert "TRACK_RETURN" in client.get(url).json()["allowedActions"]
