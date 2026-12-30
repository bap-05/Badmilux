"""Run database-backed Stripe tests against a dedicated local MySQL database."""
import os
import re
from pathlib import Path
import sys
from getpass import getpass
from uuid import uuid4

from dotenv import dotenv_values
from sqlalchemy.engine import URL

BACKEND_DIR = Path(__file__).resolve().parents[1]
TEST_CONFIG = BACKEND_DIR / ".env.stripe-order-test"
sys.path.insert(0, str(BACKEND_DIR))


def configure_test_environment():
    values = dotenv_values(TEST_CONFIG)
    user = (values.get("MYSQL_TEST_USER") or "").strip()
    password = values.get("MYSQL_TEST_PASSWORD") or ""
    dbname = (values.get("MYSQL_TEST_DATABASE") or "").strip()
    port_text = (values.get("MYSQL_TEST_PORT") or "3306").strip()
    jwt_secret = values.get("TEST_JWT_SECRET") or ""
    otp_secret = values.get("TEST_OTP_SECRET") or ""
    if not user or not password or not re.fullmatch(r"[A-Za-z0-9_]{1,59}_test", dbname) or not port_text.isdigit():
        raise ValueError("Test MySQL credentials and a database ending in _test are required")
    port = int(port_text)
    if not 1 <= port <= 65535 or len(jwt_secret) < 32:
        raise ValueError("Invalid local test configuration")
    try:
        otp_bytes = bytes.fromhex(otp_secret)
    except ValueError as exc:
        raise ValueError("Invalid test OTP secret") from exc
    if len(otp_bytes) < 32:
        raise ValueError("Invalid test OTP secret")
    # The host is deliberately fixed; this script must never connect to Aiven.
    url = URL.create(
        "mysql+pymysql", username=user, password=password,
        host="127.0.0.1", port=port, database=dbname,
        query={"charset": "utf8mb4"},
    )
    os.environ.update({
        "DATABASE_URL": url.render_as_string(hide_password=False),
        "JWT_SECRET": jwt_secret,
        "OTP_SECRET": otp_secret,
        "STRIPE_TEST_ENABLED": "true",
        "STRIPE_ORDER_TEST_ENABLED": "true",
        "FRONTEND_URL": "http://localhost:5173",
        "CORS_ORIGINS": '["http://127.0.0.1:8010","http://localhost:8010","http://localhost:5173","http://127.0.0.1:5173"]',
    })
    test_password = values.get("TEST_ACCOUNT_PASSWORD") or ""
    if test_password:
        os.environ["STRIPE_ORDER_TEST_ACCOUNT_PASSWORD"] = test_password
    else:
        os.environ.pop("STRIPE_ORDER_TEST_ACCOUNT_PASSWORD", None)
    os.chdir(BACKEND_DIR)


def create_empty_test_database():
    """Create a fresh local database; never reuse or erase an existing schema."""
    from sqlalchemy import create_engine, text
    from sqlalchemy.engine import make_url

    url = make_url(os.environ["DATABASE_URL"])
    if url.host != "127.0.0.1" or not re.fullmatch(r"[A-Za-z0-9_]{1,59}_test", url.database or ""):
        raise ValueError("A dedicated local test database is required")
    server_url = URL.create(
        url.drivername, username=url.username, password=url.password,
        host=url.host, port=url.port, query=url.query,
    )
    engine = create_engine(server_url, pool_pre_ping=True)
    try:
        with engine.connect() as connection:
            exists = connection.execute(text(
                "SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = :name"
            ), {"name": url.database}).first()
            if exists:
                raise FileExistsError("Test database already exists; refusing to change it")
            # The schema name has already been restricted to ASCII letters, digits and underscores.
            connection.exec_driver_sql(
                f"CREATE DATABASE `{url.database}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
        print("Created a new isolated local test database.")
    finally:
        engine.dispose()


def seed_test_order():
    from argon2 import PasswordHasher
    from pydantic import ValidationError
    from sqlalchemy import insert, select
    from sqlalchemy.orm import Session
    from sqlalchemy import create_engine

    from app.api.v1.endpoints.account import Registration
    from app.models.shop import orders, roles, users

    password = os.environ.get("STRIPE_ORDER_TEST_ACCOUNT_PASSWORD", "")
    if not password:
        password = getpass("Mat khau cho tai khoan test (khong hien thi): ")
        confirm = getpass("Nhap lai mat khau test: ")
        if password != confirm:
            raise ValueError("Passwords do not match")
    email = "stripe-" + uuid4().hex[:12] + "@example.com"
    try:
        Registration(name="Stripe Test", email=email, password=password)
    except ValidationError as exc:
        raise ValueError("Test password must have 8-128 characters, uppercase, lowercase, and a symbol") from exc
    engine = create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)
    code = "ST-" + uuid4().hex[:16].upper()
    try:
        with Session(engine) as db, db.begin():
            role = db.execute(select(roles.c.id).where(roles.c.ten_vai_tro == "KHACH")).scalar_one_or_none()
            if role is None:
                role = db.execute(insert(roles).values(ten_vai_tro="KHACH")).lastrowid
            user_id = db.execute(insert(users).values(
                vai_tro_id=role, ho_ten="Stripe Test", email=email,
                mat_khau_bam=PasswordHasher().hash(password),
                email_da_xac_minh=True, trang_thai="HOAT_DONG",
            )).lastrowid
            order_id = db.execute(insert(orders).values(
                nguoi_dung_id=user_id, ma_don_hang=code, khoa_xac_nhan=code,
                ten_nguoi_nhan="Stripe Test", so_dien_thoai="0900000000",
                dia_chi_giao_hang="Dia chi kiem thu", email_nhan=email,
                tien_hang=100000, tien_giam=0, phi_van_chuyen=0,
                tong_tien=100000, trang_thai="CHO_THANH_TOAN",
            )).lastrowid
        print("Created an isolated test account and test order.")
        print("TEST_EMAIL:", email)
        print("TEST_ORDER_ID:", order_id)
    finally:
        engine.dispose()


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ("init", "migrate", "seed", "serve"):
        print("Usage: python scripts/stripe_order_test.py [init|migrate|seed|serve]")
        return 2
    try:
        configure_test_environment()
        if sys.argv[1] == "init":
            create_empty_test_database()
        elif sys.argv[1] == "migrate":
            from alembic import command
            from alembic.config import Config
            command.upgrade(Config(str(BACKEND_DIR / "alembic.ini")), "head")
            print("Local test database migrations completed.")
        elif sys.argv[1] == "seed":
            seed_test_order()
        else:
            import uvicorn
            uvicorn.run("app.main:app", host="127.0.0.1", port=8010)
    except ValueError:
        print("Invalid test configuration. Check .env.stripe-order-test; database must end in _test.")
        return 1
    except FileExistsError:
        print("Test database already exists; no changes made by init.")
        return 1
    except Exception as exc:
        # Do not print database URLs, passwords, OTP secrets, or SQL parameters.
        print("Stripe local test setup failed:", type(exc).__name__)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
