from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.v1.endpoints.account import router
from app.dependencies.database import get_db


@pytest.fixture
def context():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    with engine.begin() as c:
        c.execute(text("CREATE TABLE vai_tro (id INTEGER PRIMARY KEY, ten_vai_tro TEXT NOT NULL, mo_ta TEXT)"))
        c.execute(text("""CREATE TABLE nguoi_dung (
            id INTEGER PRIMARY KEY, vai_tro_id INTEGER NOT NULL, ho_ten TEXT NOT NULL,
            ten_dang_nhap TEXT, email TEXT UNIQUE NOT NULL, mat_khau_bam TEXT,
            so_dien_thoai TEXT, anh_dai_dien TEXT, trang_thai TEXT NOT NULL,
            email_da_xac_minh BOOLEAN NOT NULL DEFAULT 1,
            so_lan_dang_nhap_sai INTEGER NOT NULL DEFAULT 0, khoa_dang_nhap_den DATETIME,
            ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            ngay_cap_nhat DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )"""))
        c.execute(text("""CREATE TABLE ma_otp (id INTEGER PRIMARY KEY, nguoi_dung_id INTEGER NOT NULL,
            ma_otp_bam TEXT NOT NULL, muc_dich TEXT NOT NULL, het_han_luc DATETIME NOT NULL,
            da_su_dung_luc DATETIME, so_lan_thu INTEGER NOT NULL DEFAULT 0, ngay_tao DATETIME NOT NULL)"""))
        c.execute(text("""CREATE TABLE phien_dang_nhap (id INTEGER PRIMARY KEY, nguoi_dung_id INTEGER NOT NULL,
            ma_phien_bam TEXT NOT NULL, ngay_tao DATETIME NOT NULL,
            het_han_luc DATETIME NOT NULL, thu_hoi_luc DATETIME)"""))
        c.execute(text("INSERT INTO vai_tro VALUES (1, 'KHACH', NULL)"))
    with Session(engine, expire_on_commit=False) as session:
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_db] = lambda: session
        with TestClient(app) as client, patch("app.api.v1.endpoints.account.configured_otp_secret", return_value=b"x"*32), patch("app.api.v1.endpoints.account.send_otp_email") as mail:
            yield client, session, mail
    engine.dispose()


def test_register_verify_login_session_and_logout(context):
    client, db, mail = context
    result = client.post("/register", json={"name": "An", "email": "AN@example.com", "password": "Password123!"})
    assert result.status_code == 202
    code = mail.call_args.args[1]
    assert len(code) == 6
    assert client.post("/login", json={"email": "an@example.com", "password": "Password123!"}).status_code == 403
    assert client.post("/verify-registration", json={"email": "an@example.com", "otp": "abcdef"}).status_code == 422
    assert client.post("/verify-registration", json={"email": "an@example.com", "otp": code}).status_code == 200
    assert client.post("/verify-registration", json={"email": "an@example.com", "otp": code}).status_code == 400
    assert client.post("/login", json={"email": "an@example.com", "password": "wrong"}).status_code == 401
    login = client.post("/login", json={"email": "an@example.com", "password": "Password123!"})
    assert login.status_code == 200
    assert "HttpOnly" in login.headers["set-cookie"]
    assert client.get("/me").json()["email"] == "an@example.com"
    assert client.post("/logout").status_code == 200
    assert client.get("/me").status_code == 401
    assert "Password123!" not in db.scalar(text("SELECT mat_khau_bam FROM nguoi_dung"))


def test_duplicate_email_and_wrong_code(context):
    client, _, mail = context
    data = {"name": "An", "email": "an@example.com", "password": "Password123!"}
    assert client.post("/register", json=data).status_code == 202
    assert client.post("/register", json=data).status_code == 409
    code = mail.call_args.args[1]
    wrong = "000000" if code != "000000" else "000001"
    for _ in range(5):
        assert client.post("/verify-registration", json={"email": data["email"], "otp": wrong}).status_code == 400
    assert client.post("/verify-registration", json={"email": data["email"], "otp": code}).status_code == 400


@pytest.mark.parametrize("password", [
    "Abcdef!",       # fewer than eight characters
    "abcdefgh!",     # missing uppercase
    "ABCDEFGH!",     # missing lowercase
    "Abcdefgh1",     # missing punctuation or symbol
    "Abcdefgh ",     # whitespace is not a special character
    "Aa!" + "a" * 126,  # exceeds 128 characters
])
def test_registration_rejects_incomplete_password(context, password):
    client, db, mail = context
    response = client.post("/register", json={"name": "An", "email": "invalid@example.com", "password": password})
    assert response.status_code == 422
    assert db.scalar(text("SELECT COUNT(*) FROM nguoi_dung")) == 0
    mail.assert_not_called()


def test_existing_password_policy_does_not_apply_to_login(context):
    client, db, _ = context
    from app.services.account import hash_password
    db.execute(text("INSERT INTO nguoi_dung (vai_tro_id, ho_ten, email, mat_khau_bam, trang_thai, email_da_xac_minh) VALUES (1, 'An', 'existing@example.com', :password, 'HOAT_DONG', 1)"), {"password": hash_password("legacy123")})
    db.commit()
    assert client.post("/login", json={"email": "existing@example.com", "password": "legacy123"}).status_code == 200


def create_verified_user(client, mail, email="reset@example.com"):
    registration = client.post("/register", json={"name": "An", "email": email, "password": "Password123!"})
    assert registration.status_code == 202
    code = mail.call_args.args[1]
    assert client.post("/verify-registration", json={"email": email, "otp": code}).status_code == 200
    mail.reset_mock()


def test_reset_password_with_otp_revokes_sessions(context):
    client, db, mail = context
    create_verified_user(client, mail)
    assert client.post("/login", json={"email": "reset@example.com", "password": "Password123!"}).status_code == 200
    response = client.post("/forgot-password", json={"email": "reset@example.com"})
    assert response.status_code == 202 and "otp" not in response.json()
    code = mail.call_args.args[1]
    bad = "000000" if code != "000000" else "000001"
    payload = {"email": "reset@example.com", "otp": bad, "password": "NewPassword!"}
    assert client.post("/reset-password", json=payload).status_code == 400
    assert db.scalar(text("SELECT so_lan_thu FROM ma_otp WHERE muc_dich='QUEN_MAT_KHAU'")) == 1
    payload["otp"] = code
    assert client.post("/reset-password", json=payload).status_code == 200
    assert client.get("/me").status_code == 401
    assert client.post("/reset-password", json=payload).status_code == 400
    assert client.post("/login", json={"email": "reset@example.com", "password": "Password123!"}).status_code == 401
    assert client.post("/login", json={"email": "reset@example.com", "password": "NewPassword!"}).status_code == 200


def test_reset_expiry_and_password_validation(context):
    client, db, mail = context
    create_verified_user(client, mail)
    assert client.post("/forgot-password", json={"email": "reset@example.com"}).status_code == 202
    code = mail.call_args.args[1]
    assert client.post("/reset-password", json={"email": "reset@example.com", "otp": code, "password": "weak"}).status_code == 422
    db.execute(text("UPDATE ma_otp SET het_han_luc='2000-01-01 00:00:00' WHERE muc_dich='QUEN_MAT_KHAU'"))
    db.commit()
    assert client.post("/reset-password", json={"email": "reset@example.com", "otp": code, "password": "NewPassword!"}).status_code == 400


def test_reset_request_generic_for_unknown_and_cooldown(context):
    client, _, mail = context
    create_verified_user(client, mail)
    unknown = client.post("/forgot-password", json={"email": "unknown@example.com"})
    assert unknown.status_code == 202
    mail.assert_not_called()
    known = client.post("/forgot-password", json={"email": "reset@example.com"})
    assert known.status_code == 202
    repeat = client.post("/forgot-password", json={"email": "reset@example.com"})
    assert repeat.status_code == 202
    assert unknown.json() == known.json() == repeat.json()
    assert mail.call_count == 1


def test_registration_otp_cannot_reset_password(context):
    client, _, mail = context
    data = {"name": "An", "email": "reset@example.com", "password": "Password123!"}
    assert client.post("/register", json=data).status_code == 202
    registration_code = mail.call_args.args[1]
    assert client.post("/verify-registration", json={"email": data["email"], "otp": registration_code}).status_code == 200
    response = client.post("/reset-password", json={"email": data["email"], "otp": registration_code, "password": "NewPassword!"})
    assert response.status_code == 400


def test_reset_email_failure_does_not_disclose_account(context):
    from app.services.email import EmailDeliveryError
    client, _, mail = context
    create_verified_user(client, mail)
    mail.side_effect = EmailDeliveryError("delivery failed")
    response = client.post("/forgot-password", json={"email": "reset@example.com"})
    unknown = client.post("/forgot-password", json={"email": "missing@example.com"})
    assert response.status_code == unknown.status_code == 202
    assert response.json() == unknown.json()
