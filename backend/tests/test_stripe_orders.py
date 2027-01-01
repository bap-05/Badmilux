import hashlib
import hmac
import json
import time
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.v1.endpoints.auth import current, database
from app.api.v1.endpoints.stripe_orders import router, stripe_settings
from app.services.stripe_orders import StripeOrderError, ensure_isolated_database, prepare_shop_payment
from app.services.stripe_sandbox import StripeTestSettings

WEBHOOK_SECRET = "whsec_unit_test_only"


def config(**overrides):
    values = {
        "stripe_test_enabled": True, "stripe_order_test_enabled": True,
        "stripe_secret_key": "sk_test_unit_test_only", "stripe_webhook_secret": WEBHOOK_SECRET,
    }
    values.update(overrides)
    return StripeTestSettings(_env_file=None, **values)


@pytest.fixture
def context():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE cau_hinh_thanh_toan (phuong_thuc TEXT PRIMARY KEY, trang_thai INTEGER)"))
        conn.execute(text("INSERT INTO cau_hinh_thanh_toan VALUES ('STRIPE', 1)"))
        conn.execute(text("""CREATE TABLE don_hang (
            id INTEGER PRIMARY KEY, nguoi_dung_id INTEGER, ma_don_hang TEXT,
            tong_tien INTEGER, trang_thai TEXT, ngay_cap_nhat DATETIME
        )"""))
        conn.execute(text("""CREATE TABLE thanh_toan (
            id INTEGER PRIMARY KEY, don_hang_id INTEGER, phuong_thuc TEXT,
            so_tien INTEGER, don_vi TEXT, trang_thai TEXT,
            stripe_checkout_session_id TEXT UNIQUE, stripe_payment_intent_id TEXT,
            refund_review TEXT, refund_attempt INTEGER, refund_admin_id INTEGER,
            ma_hoan_tien_stripe TEXT, ly_do_hoan TEXT, so_tien_hoan INTEGER, ngay_hoan_tien DATETIME,
            don_hang_da_thu_id INTEGER, ngay_tao DATETIME, ngay_thanh_toan DATETIME
        )"""))
        conn.execute(text("""CREATE TABLE su_kien_thanh_toan (
            id INTEGER PRIMARY KEY, thanh_toan_id INTEGER, ma_su_kien_stripe TEXT UNIQUE,
            loai_su_kien TEXT, du_lieu JSON, trang_thai TEXT, ngay_nhan DATETIME,
            da_xu_ly_luc DATETIME
        )"""))
        conn.execute(text("""CREATE TABLE lich_su_trang_thai (
            id INTEGER PRIMARY KEY, don_hang_id INTEGER, nguoi_cap_nhat_id INTEGER,
            trang_thai_cu TEXT, trang_thai_moi TEXT, ghi_chu TEXT, ngay_thay_doi DATETIME
        )"""))
        conn.execute(text("INSERT INTO don_hang VALUES (1,10,'DH001',1250000,'CHO_THANH_TOAN',CURRENT_TIMESTAMP)"))
    with Session(engine, expire_on_commit=False) as db:
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[database] = lambda: db
        app.dependency_overrides[current] = lambda: {"id": "10"}
        app.dependency_overrides[stripe_settings] = lambda: config()
        with TestClient(app) as client:
            yield client, db, app
    engine.dispose()


def checkout_object(**kwargs):
    return {
        "id": "cs_test_123", "url": "https://checkout.stripe.com/test/session",
        "livemode": False, "mode": "payment", "status": "open",
        "currency": "vnd", "amount_total": 1250000,
        "metadata": kwargs.get("metadata", {"badmilux_payment_id": "1", "badmilux_order_id": "1"}),
    }


def signed_event(event):
    body = json.dumps(event).encode()
    timestamp = int(time.time())
    digest = hmac.new(WEBHOOK_SECRET.encode(), str(timestamp).encode() + b"." + body, hashlib.sha256).hexdigest()
    return body, {"Stripe-Signature": f"t={timestamp},v1={digest}"}


def event(event_id="evt_123", kind="checkout.session.completed", status="paid"):
    return {
        "id": event_id, "type": kind, "livemode": False,
        "data": {"object": {**checkout_object(), "payment_status": status, "payment_intent": "pi_test_123"}},
    }


def create_payment(client):
    with patch("app.services.stripe_orders.stripe.checkout.Session.create", side_effect=lambda **kwargs: checkout_object(**kwargs)) as create:
        response = client.post("/orders/1/checkout")
    assert response.status_code == 200, response.text
    return response.json(), create.call_args.kwargs


def test_shop_order_reuses_reserved_stripe_payment_and_returns_to_order(context):
    client, db, app = context
    cfg = config(stripe_shop_enabled=True, stripe_order_test_enabled=False)
    app.dependency_overrides[stripe_settings] = lambda: cfg
    with patch("app.services.stripe_orders.StripeTestSettings", return_value=cfg):
        prepare_shop_payment(db, 1, 1250000)
        db.commit()
    _, args = create_payment(client)
    assert args["success_url"].endswith("/tai-khoan/don-hang/1?stripe=return")
    assert args["cancel_url"].endswith("/tai-khoan/don-hang/1?stripe=cancel")
    assert db.scalar(text("SELECT COUNT(*) FROM thanh_toan")) == 1
    body, headers = signed_event(event())
    assert client.post("/webhook", content=body, headers=headers).status_code == 200
    assert client.get("/orders/1").json()["order_status"] == "DA_THANH_TOAN"


def test_checkout_uses_order_amount_and_is_idempotent(context):
    client, db, _ = context
    data, args = create_payment(client)
    assert data["test_mode"] is True
    assert args["line_items"][0]["price_data"]["unit_amount"] == 1250000
    assert args["line_items"][0]["price_data"]["currency"] == "vnd"
    assert args["metadata"] == {"badmilux_payment_id": "1", "badmilux_order_id": "1"}
    with patch("app.services.stripe_orders.stripe.checkout.Session.retrieve", return_value=checkout_object()):
        assert client.post("/orders/1/checkout").json() == data
    assert db.scalar(text("SELECT COUNT(*) FROM thanh_toan")) == 1


def test_webhook_signature_paid_and_duplicate_are_atomic(context):
    client, db, _ = context
    create_payment(client)
    body, headers = signed_event(event())
    assert client.post("/webhook", content=body).status_code == 400
    assert client.post("/webhook", content=body + b" ", headers=headers).status_code == 400
    response = client.post("/webhook", content=body, headers=headers)
    assert response.status_code == 200 and response.json()["result"] == "DA_XU_LY"
    assert db.scalar(text("SELECT trang_thai FROM thanh_toan")) == "THANH_CONG"
    assert db.scalar(text("SELECT trang_thai FROM don_hang")) == "DA_THANH_TOAN"
    assert db.scalar(text("SELECT COUNT(*) FROM lich_su_trang_thai")) == 1
    assert client.post("/webhook", content=body, headers=headers).json()["result"] == "duplicate"
    assert db.scalar(text("SELECT COUNT(*) FROM su_kien_thanh_toan")) == 1


def test_unpaid_completion_and_late_failure_do_not_mark_paid(context):
    client, db, _ = context
    create_payment(client)
    body, headers = signed_event(event("evt_unpaid", status="unpaid"))
    assert client.post("/webhook", content=body, headers=headers).status_code == 200
    assert db.scalar(text("SELECT trang_thai FROM thanh_toan")) == "DANG_CHO"
    body, headers = signed_event(event("evt_paid", "checkout.session.async_payment_succeeded"))
    assert client.post("/webhook", content=body, headers=headers).status_code == 200
    body, headers = signed_event(event("evt_late", "checkout.session.async_payment_failed", "unpaid"))
    assert client.post("/webhook", content=body, headers=headers).status_code == 200
    assert db.scalar(text("SELECT trang_thai FROM thanh_toan")) == "THANH_CONG"


def test_mismatch_and_live_events_cannot_mutate_database(context):
    client, db, _ = context
    create_payment(client)
    wrong = event()
    wrong["data"]["object"]["amount_total"] = 1
    body, headers = signed_event(wrong)
    assert client.post("/webhook", content=body, headers=headers).status_code == 409
    live = event()
    live["livemode"] = True
    body, headers = signed_event(live)
    assert client.post("/webhook", content=body, headers=headers).status_code == 400
    assert db.scalar(text("SELECT trang_thai FROM thanh_toan")) == "DANG_CHO"
    assert db.scalar(text("SELECT COUNT(*) FROM su_kien_thanh_toan")) == 0


def test_cancelled_order_requires_reconciliation(context):
    client, db, _ = context
    create_payment(client)
    db.execute(text("UPDATE don_hang SET trang_thai='DA_HUY' WHERE id=1"))
    db.commit()
    body, headers = signed_event(event())
    assert client.post("/webhook", content=body, headers=headers).json()["result"] == "CAN_DOI_SOAT"
    assert db.scalar(text("SELECT trang_thai FROM don_hang")) == "DA_HUY"
    assert db.scalar(text("SELECT trang_thai FROM thanh_toan")) == "THANH_CONG"


def test_wrong_owner_and_existing_cod_are_rejected(context):
    client, db, app = context
    app.dependency_overrides[current] = lambda: {"id": "11"}
    assert client.post("/orders/1/checkout").status_code == 404
    app.dependency_overrides[current] = lambda: {"id": "10"}
    db.execute(text("INSERT INTO thanh_toan (don_hang_id, phuong_thuc, so_tien, don_vi, trang_thai) VALUES (1,'COD',1250000,'VND','DANG_CHO')"))
    db.commit()
    assert client.post("/orders/1/checkout").status_code == 409


def test_shared_database_and_disabled_config_fail_closed(context):
    client, _, app = context
    app.dependency_overrides[stripe_settings] = lambda: config(stripe_order_test_enabled=False)
    assert client.post("/orders/1/checkout").status_code == 503
    for url in ("mysql+pymysql://x:y@example.com/shop", "mysql+pymysql://x:y@localhost/shop",
                "mysql+pymysql://x:y@example.com/shop_test", "sqlite:///shop.db"):
        fake_db = SimpleNamespace(get_bind=lambda: SimpleNamespace(url=make_url(url)))
        with pytest.raises(StripeOrderError):
            ensure_isolated_database(fake_db, config())


def test_frontend_status_is_authorized_and_reports_test_data(context):
    client, _, app = context
    assert client.get("/orders/1").status_code == 404
    create_payment(client)
    result = client.get("/orders/1")
    assert result.status_code == 200
    assert result.json() == {
        "order_id": 1, "payment_id": 1, "amount": 1250000, "currency": "VND",
        "payment_status": "DANG_CHO", "order_status": "CHO_THANH_TOAN", "test_mode": True,
    }
    app.dependency_overrides[current] = lambda: {"id": "11"}
    assert client.get("/orders/1").status_code == 404


def test_stripe_network_retry_reuses_one_attempt_and_idempotency_key(context):
    client, db, _ = context
    import stripe
    captured = []
    def request(**kwargs):
        captured.append(kwargs["idempotency_key"])
        if len(captured) == 1:
            raise stripe.error.APIConnectionError("unavailable")
        return checkout_object(**kwargs)
    with patch("app.services.stripe_orders.stripe.checkout.Session.create", side_effect=request):
        assert client.post("/orders/1/checkout").status_code == 503
        assert client.post("/orders/1/checkout").status_code == 200
    assert captured[0] == captured[1]
    assert db.scalar(text("SELECT COUNT(*) FROM thanh_toan")) == 1


def test_unassociated_webhook_is_retried_without_creating_records(context):
    client, db, _ = context
    body, headers = signed_event(event())
    assert client.post("/webhook", content=body, headers=headers).status_code == 409
    assert db.scalar(text("SELECT COUNT(*) FROM thanh_toan")) == 0
    assert db.scalar(text("SELECT COUNT(*) FROM su_kien_thanh_toan")) == 0


def test_authentication_is_required(context):
    from app.api.v1.endpoints.auth import guard
    client, _, app = context
    del app.dependency_overrides[current]
    app.dependency_overrides[guard] = lambda: None
    assert client.post("/orders/1/checkout").status_code == 401
    assert client.get("/orders/1").status_code == 401


def test_local_test_runner_rejects_non_test_db_and_keeps_existing_env(tmp_path, monkeypatch):
    from scripts import stripe_order_test
    path = tmp_path / "test.env"
    path.write_text(
        "MYSQL_TEST_USER=root\nMYSQL_TEST_PASSWORD=localpassword\nMYSQL_TEST_DATABASE=production\n"
        + "TEST_JWT_SECRET=" + "x" * 32 + "\nTEST_OTP_SECRET=" + "ab" * 32 + "\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(stripe_order_test, "TEST_CONFIG", path)
    monkeypatch.setenv("DATABASE_URL", "unchanged")
    with pytest.raises(ValueError):
        stripe_order_test.configure_test_environment()
    assert __import__("os").environ["DATABASE_URL"] == "unchanged"


def test_local_test_runner_forces_loopback_and_encodes_password(tmp_path, monkeypatch):
    from scripts import stripe_order_test
    import os
    path = tmp_path / "test.env"
    path.write_text(
        "MYSQL_TEST_USER=tester\nMYSQL_TEST_PASSWORD='abc@123:xyz'\n"
        "MYSQL_TEST_DATABASE=badmilux_stripe_test\nMYSQL_TEST_PORT=3306\n"
        + "TEST_JWT_SECRET=" + "x" * 32 + "\nTEST_OTP_SECRET=" + "ab" * 32 + "\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(stripe_order_test, "TEST_CONFIG", path)
    monkeypatch.chdir(tmp_path)
    for key in ("DATABASE_URL", "JWT_SECRET", "OTP_SECRET", "STRIPE_TEST_ENABLED", "STRIPE_ORDER_TEST_ENABLED", "FRONTEND_URL", "CORS_ORIGINS"):
        monkeypatch.setenv(key, "before")
    stripe_order_test.configure_test_environment()
    url = make_url(os.environ["DATABASE_URL"])
    assert url.host == "127.0.0.1"
    assert url.database == "badmilux_stripe_test"
    assert url.password == "abc@123:xyz"
    assert os.environ["STRIPE_ORDER_TEST_ENABLED"] == "true"


def test_local_database_init_refuses_existing_schema(monkeypatch):
    import sqlalchemy
    from contextlib import nullcontext
    from scripts import stripe_order_test
    executed = []
    connection = SimpleNamespace(
        execute=lambda *_args, **_kwargs: SimpleNamespace(first=lambda: ("badmilux_stripe_test",)),
        exec_driver_sql=lambda sql: executed.append(sql),
    )
    fake_engine = SimpleNamespace(connect=lambda: nullcontext(connection), dispose=lambda: None)
    urls = []
    def create_engine(url, **_kwargs):
        urls.append(url)
        return fake_engine
    monkeypatch.setattr(sqlalchemy, "create_engine", create_engine)
    monkeypatch.setenv("DATABASE_URL", "mysql+pymysql://u:p@127.0.0.1/badmilux_stripe_test")
    with pytest.raises(FileExistsError):
        stripe_order_test.create_empty_test_database()
    assert urls[0].database is None
    assert executed == []


def test_local_database_init_rejects_remote_and_invalid_name(monkeypatch):
    from scripts import stripe_order_test
    for url in ("mysql+pymysql://u:p@example.com/badmilux_stripe_test",
                "mysql+pymysql://u:p@127.0.0.1/bad-name_test"):
        monkeypatch.setenv("DATABASE_URL", url)
        with pytest.raises(ValueError):
            stripe_order_test.create_empty_test_database()


def test_cancelled_order_requires_admin_approval_and_signed_refund(context):
    client, db, app = context
    create_payment(client)
    body, headers = signed_event(event())
    assert client.post("/webhook", content=body, headers=headers).status_code == 200
    db.execute(text("UPDATE don_hang SET trang_thai='DA_HUY' WHERE id=1"))
    db.execute(text("UPDATE thanh_toan SET refund_review='REFUND_REVIEW'"))
    db.commit()
    url = "/orders/1/refund/approve"
    app.dependency_overrides[stripe_settings] = lambda: config(stripe_shop_enabled=True)
    with patch("stripe.Refund.create", return_value=SimpleNamespace(id="re_1")) as create:
        app.dependency_overrides[current] = lambda: {"id": "10", "permission": "KHACH"}
        assert client.post(url).status_code == 403
        create.assert_not_called()
        app.dependency_overrides[current] = lambda: {"id": "12", "permission": "ADMIN"}
        assert client.post(url).status_code == 204
        create.assert_called_once()

        refund = dict(id="re_1", status="succeeded", amount=1250000, currency="vnd",
                      payment_intent="pi_test_123", metadata={"attempt": "1", "payment": "1"})
        e = dict(id="evt_refund", type="refund.updated", livemode=False, data={"object": refund})
        raw, signed = signed_event(e)
        assert client.post("/webhook", content=raw).status_code == 400
        for _ in range(2):
            assert client.post("/webhook", content=raw, headers=signed).status_code == 200
        assert db.scalar(text("SELECT trang_thai FROM thanh_toan")) == "DA_HOAN_TIEN"
        assert client.post(url).status_code == 204
        create.assert_called_once()

def test_denied_refund_cannot_be_submitted(context):
    client, db, app = context
    create_payment(client)
    body, headers = signed_event(event())
    assert client.post("/webhook", content=body, headers=headers).status_code == 200
    db.execute(text("UPDATE don_hang SET trang_thai='DA_HUY' WHERE id=1"))
    db.execute(text("UPDATE thanh_toan SET refund_review='REFUND_REVIEW'"))
    db.commit()
    app.dependency_overrides[current] = lambda: {"id": "12", "permission": "ADMIN"}
    with patch("stripe.Refund.create") as create:
        assert client.post("/orders/1/refund/deny").status_code == 204
        assert client.post("/orders/1/refund/approve").status_code == 409
        assert db.scalar(text("SELECT refund_review FROM thanh_toan")) == "REFUND_DENIED"
        create.assert_not_called()
