import secrets
from urllib.parse import urlparse, parse_qs
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, insert, update
from sqlalchemy.orm import Session
from app.main import app
from app.api.v1.endpoints import auth
from app.db.session import engine

base = "/api/v1/auth"


@pytest.fixture
def client(monkeypatch):
    if engine.url.host not in (
        "127.0.0.1",
        "localhost",
    ) or not engine.url.database.endswith("_test"):
        pytest.skip("Requires local *_test MySQL")
    monkeypatch.setattr(auth.cfg, "jwt_secret", secrets.token_hex(32))
    from app.api.v1.endpoints import account

    monkeypatch.setattr(account, "configured_otp_secret", lambda: b"a" * 32)
    monkeypatch.setattr(account, "send_otp_email", lambda *args: None)
    auth.attempts.clear()
    with engine.connect() as conn:
        tx = conn.begin()
        db = Session(conn, join_transaction_mode="rollback_only")
        app.dependency_overrides[account.get_db] = lambda: db
        app.dependency_overrides[auth.database] = lambda: db
        for name in ["KHACH", "ADMIN", "QUAN_LY"]:
            if not db.scalar(
                select(auth.roles.c.id).where(auth.roles.c.ten_vai_tro == name)
            ):
                db.execute(insert(auth.roles).values(ten_vai_tro=name))
        try:
            yield (
                TestClient(
                    app,
                    headers={"Origin": "http://localhost:5173"},
                    follow_redirects=False,
                ),
                db,
            )
        finally:
            app.dependency_overrides.pop(auth.database)
            app.dependency_overrides.pop(account.get_db)
            db.close()
            tx.rollback()


def signup(c, db, email, password):
    uid = auth.create_customer(db, email, "Test", auth.passwords.hash(password))
    db.commit()
    result = c.post(base + "/login", json=dict(email=email, password=password)).json()[
        "identity"
    ]
    assert result["id"] == str(uid)
    return result


def test_sessions(client):
    c, db = client
    fields = dict(email="testauth@example.com", password=secrets.token_hex(10))
    assert signup(c, db, fields["email"], fields["password"])["permission"] == "KHACH"
    assert c.get(base + "/staff").status_code == 403
    old = c.cookies["refresh"]
    assert c.post(base + "/refresh").status_code == 200
    assert c.cookies["refresh"] != old
    assert (
        c.post(base + "/refresh", headers={"cookie": "refresh=" + old}).status_code
        == 401
    )
    access = c.cookies["access"]
    assert c.post(base + "/logout").is_success
    assert (
        c.get(base + "/me", headers={"cookie": "access=" + access}).status_code == 401
    )
    assert c.post(base + "/login", json=fields).is_success
    for name in ["QUAN_LY", "ADMIN"]:
        db.execute(
            update(auth.users)
            .where(auth.users.c.email == fields["email"])
            .values(
                vai_tro_id=db.scalar(
                    select(auth.roles.c.id).where(auth.roles.c.ten_vai_tro == name)
                )
            )
        )
        assert c.get(base + "/staff").json()["identity"]["permission"] == name
        assert c.get(base + "/accounts").status_code == (
            200 if name == "ADMIN" else 403
        )
    assert c.post(base + "/logout-all").is_success
    assert c.get(base + "/me").status_code == 401


@pytest.mark.parametrize("provider", ["google", "facebook"])
def test_social(client, provider, monkeypatch):
    c, db = client
    for field in [
        "google_client_id",
        "google_client_secret",
        "google_redirect_uri",
        "facebook_app_id",
        "facebook_app_secret",
        "facebook_redirect_uri",
    ]:
        monkeypatch.setattr(auth.cfg, field, "test")
    monkeypatch.setattr(
        auth,
        "exchange",
        lambda p, code: ("1234", dict(email="social@example.com", name="Test")),
    )
    url = base + "/" + provider
    assert "failed" in c.get(url + "/callback?state=bad&code=x").headers["location"]
    ids = []
    for _ in range(2):
        state = parse_qs(urlparse(c.get(url + "/start").headers["location"]).query)[
            "state"
        ][0]
        assert (
            "oauth=ok"
            in c.get(url + "/callback?state=" + state + "&code=x").headers["location"]
        )
        ids.append(c.get(base + "/me").json()["identity"]["id"])
        c.post(base + "/logout")
    assert ids[0] == ids[1]


def test_fail_closed(client):
    c, db = client
    assert c.get(base + "/session").json() == {"identity": None}
    fields = dict(
        email="closed@example.com", password="Aa!" + secrets.token_hex(10), name="Test"
    )
    assert (
        c.post(
            base + "/register",
            json=fields,
            headers={"origin": "https://untrusted.example"},
        ).status_code
        == 403
    )
    assert c.post(base + "/register", json=fields).is_success
    assert (
        c.post(base + "/login", json=dict(fields, password="incorrect")).status_code
        == 401
    )
    assert c.get(base + "/me", headers={"cookie": "access=invalid"}).status_code == 401
    db.execute(
        update(auth.users)
        .where(auth.users.c.email == fields["email"])
        .values(trang_thai="KHOA")
    )
    assert c.get(base + "/me").status_code == 401
    assert c.post(base + "/refresh").status_code == 401


def test_team(client, monkeypatch):
    from datetime import datetime, timezone, timedelta
    from app.api.v1.endpoints import team
    from app.models.shop import appointments

    c, db = client
    ids = {r.ten_vai_tro: r.id for r in db.execute(select(auth.roles))}
    if "ADMIN_TAM_THOI" not in ids:
        db.execute(insert(auth.roles).values(ten_vai_tro="ADMIN_TAM_THOI"))
    old = secrets.token_hex(10)

    def create(client, n):
        return signup(client, db, n + "@example.com", old)["id"]

    owner = create(c, "owner")
    db.execute(
        update(auth.users)
        .where(auth.users.c.id == owner)
        .values(vai_tro_id=ids["ADMIN"])
    )
    other = TestClient(app, headers={"Origin": "http://localhost:5173"})
    clients = [create(other, "customer" + str(i)) for i in range(4)]
    a, b, d, e = clients
    url = base + "/team"

    def act(uid, action, client=c, **extra):
        return client.post(
            url + "/people/" + uid, json=dict(action=action, **extra)
        ).status_code

    assert act(e, "Bổ nhiệm quản lý") == 200
    assert act(a, "Bổ nhiệm quản lý") == 200
    assert act(b, "Bổ nhiệm quản lý") == 409
    assert act(owner, "Khóa", other) == 403
    assert act(b, "Xóa", other) == 403
    assert act(b, "Khóa", other) == 200
    assert act(b, "Mở khóa") == 200
    stamp = datetime.now(timezone.utc)
    interval = dict(
        start=stamp.isoformat(), end=(stamp + timedelta(days=1)).isoformat()
    )
    assert act(e, "Admin tạm thời", **interval) == 200
    assert act(b, "Admin tạm thời", **interval) == 409
    assert (
        other.get(base + "/staff").json()["identity"]["permission"] == "ADMIN_TAM_THOI"
    )
    assert act(a, "Thu hồi quản lý", other) == 403
    db.execute(
        update(appointments)
        .where(appointments.c.loai_bo_nhiem == "ADMIN_TAM_THOI")
        .values(
            thoi_gian_bat_dau=stamp - timedelta(hours=2),
            thoi_gian_ket_thuc=stamp - timedelta(hours=1),
        )
    )
    assert other.get(base + "/staff").json()["identity"]["permission"] == "QUAN_LY"
    assert act(a, "Chọn kế nhiệm") == 200
    assert act(a, "Hủy kế nhiệm") == 200
    assert act(d, "Xóa") == 200
    assert act(e, "Thu hồi quản lý") == 200
    assert act(e, "Khóa") == 200
    assert other.get(base + "/me").status_code == 401
    monkeypatch.setattr(team, "upload", lambda _: "https://example.com/avatar.webp")
    assert c.post(
        url + "/profile", json=dict(name="Owner", phone="0912345678", avatar="test")
    ).is_success
    assert c.get(base + "/me").json()["identity"]["avatar"].endswith("avatar.webp")
    assert c.post(
        url + "/password", json={"old": old, "new": secrets.token_hex(12)}
    ).is_success
    assert c.post(url + "/logout-others", json={}).is_success
    assert len(c.get(url).json()["logs"]) >= 10


def test_people_pages(client):
    c, db = client
    ids = {r.ten_vai_tro: r.id for r in db.execute(select(auth.roles))}
    uid = signup(c, db, "paging@example.com", secrets.token_hex(12))["id"]
    db.execute(
        update(auth.users).where(auth.users.c.id == uid).values(vai_tro_id=ids["ADMIN"])
    )
    for i in range(13):
        db.execute(
            insert(auth.users).values(
                ho_ten=f"Sample {i}",
                email=f"sample{i}@example.com",
                vai_tro_id=ids["KHACH"],
                trang_thai="KHOA" if i == 12 else "HOAT_DONG",
            )
        )
    url = base + "/team/people"
    one, two = [c.get(url, params=dict(page=i, role="KHACH")).json() for i in (1, 2)]
    assert one["total"] == 13 and len(one["people"]) == 10 and len(two["people"]) == 3
    assert not {p["id"] for p in one["people"]}.intersection(
        p["id"] for p in two["people"]
    )
    assert c.get(url + "?q=sample12&status=KHOA").json()["total"] == 1
    assert c.get(url + "?page=0").status_code == 422
    assert len(c.get(base + "/team").json()["people"]) == 1


def test_email_to_jwt(client, monkeypatch):
    from app.api.v1.endpoints import account

    c, db = client
    codes = []
    monkeypatch.setattr(
        account, "send_otp_email", lambda email, code, ttl: codes.append(code)
    )
    fields = dict(name="Sample", email="sample@example.com", password="Sample123!")
    assert c.post(base + "/register", json=fields).status_code == 202
    assert c.post(base + "/login", json=fields).status_code == 403
    assert c.post(
        base + "/verify-registration", json=dict(email=fields["email"], otp=codes.pop())
    ).is_success
    assert (
        c.post(base + "/login", json=fields).json()["identity"]["permission"] == "KHACH"
    )
    assert c.post(base + "/refresh").is_success
    assert c.post(base + "/forgot-password", json=fields).is_success
    assert c.post(
        base + "/reset-password",
        json=dict(email=fields["email"], otp=codes.pop(), password="NewPass1!"),
    ).is_success
    assert c.get(base + "/me").status_code == 401


def test_team_security(client, monkeypatch):
    import re
    from app.api.v1.endpoints import team_security as sec

    c, db = client
    out = []
    monkeypatch.setattr(sec, "configured_otp_secret", lambda: b"a" * 32)
    monkeypatch.setattr(
        sec, "send_sandbox_message", lambda address, subject, body: out.append(body)
    )
    uid = signup(c, db, "boss@example.com", "Boss123!")
    admin = db.scalar(
        select(auth.roles.c.id).where(auth.roles.c.ten_vai_tro == "ADMIN")
    )
    db.execute(
        update(auth.users).where(auth.users.c.id == uid["id"]).values(vai_tro_id=admin)
    )
    url = base + "/team/"

    def post(path, **fields):
        return c.post(url + path, json=fields)

    def code(body):
        return re.search(r"[0-9]{6}", body)[0]

    email = "owner2@example.com"
    assert post("email", email=email).is_success
    old, new = map(code, out)
    assert post("email", email="bad@example.com", old=old, new=new).status_code == 400
    assert post("email", email=email, old=old, new=new).is_success
    assert c.get(base + "/me").status_code == 401
    assert c.post(
        base + "/login", json=dict(email=email, password="Boss123!")
    ).is_success
    invited = "invite@example.com"
    assert post("invite", email=invited).is_success
    link = parse_qs(urlparse(out[-1].split()[-1]).fragment)
    fields = dict(
        name="Invited", email=invited, invite=link["invite"][0], password="Test123!"
    )
    assert post("accept", **fields).is_success
    assert post("accept", **fields).status_code == 400
    target = str(
        db.scalar(select(auth.users.c.id).where(auth.users.c.email == invited))
    )
    assert post("people/" + target, action="Chọn kế nhiệm").is_success
    assert post("transfer/" + target).is_success
    pin = code(out[-1])
    assert post("people/" + target, action="Hủy kế nhiệm").is_success
    assert post("people/" + target, action="Chọn kế nhiệm").is_success
    assert post("transfer/" + target, otp=pin).status_code == 400
    from app.models.shop import otps
    from datetime import timedelta

    db.execute(
        update(otps)
        .where(otps.c.muc_dich == "CHUYEN_ADMIN")
        .values(ngay_tao=auth.now() - timedelta(minutes=2))
    )
    assert post("transfer/" + target).is_success
    ticket = post("transfer/" + target, otp=code(out[-1])).json()["ticket"]
    assert c.get(base + "/staff").status_code == 403
    assert post("exit", ticket=ticket, choice="QUAN_LY").is_success
    assert db.scalar(
        select(auth.users.c.id).where(auth.users.c.vai_tro_id == admin)
    ) == int(target)
