import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.api.v1.endpoints.cod import AuthenticatedActor, require_actor, router
from app.dependencies.database import get_db
from app.services.cod import CodError, confirm_cod_collected, create_cod


@pytest.fixture
def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE don_hang (id INTEGER PRIMARY KEY, nguoi_dung_id INTEGER NOT NULL, tong_tien INTEGER NOT NULL, trang_thai TEXT NOT NULL, loai_don TEXT NOT NULL)"))
        conn.execute(text("""CREATE TABLE thanh_toan (
            id INTEGER PRIMARY KEY, don_hang_id INTEGER NOT NULL,
            phuong_thuc TEXT NOT NULL, so_tien INTEGER NOT NULL,
            don_vi TEXT NOT NULL, trang_thai TEXT NOT NULL, ngay_thanh_toan DATETIME,
            ngay_tao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )"""))
        conn.execute(text("INSERT INTO don_hang VALUES (1, 10, 1250000, 'CHO_XAC_NHAN', 'BAN_HANG')"))
    with Session(engine, expire_on_commit=False) as session:
        yield session
    engine.dispose()


def test_create_uses_order_amount_and_is_idempotent(db):
    payment = create_cod(db, 1, actor_id=10)
    db.commit()
    assert payment["so_tien"] == 1250000
    assert payment["trang_thai"] == "DANG_CHO"
    assert create_cod(db, 1, actor_id=10)["id"] == payment["id"]
    assert db.scalar(text("SELECT COUNT(*) FROM thanh_toan")) == 1


def test_wrong_owner_and_cancelled_order_rejected(db):
    with pytest.raises(CodError) as error:
        create_cod(db, 1, actor_id=11)
    assert error.value.status_code == 404
    db.execute(text("UPDATE don_hang SET trang_thai='DA_HUY' WHERE id=1"))
    with pytest.raises(CodError):
        create_cod(db, 1, actor_id=10)


def test_confirm_only_after_delivery_and_repeat_safe(db):
    create_cod(db, 1, actor_id=10)
    with pytest.raises(CodError):
        confirm_cod_collected(db, 1)
    db.execute(text("UPDATE don_hang SET trang_thai='DA_GIAO' WHERE id=1"))
    result = confirm_cod_collected(db, 1)
    assert result["trang_thai"] == "THANH_CONG"
    assert result["ngay_thanh_toan"] is not None
    assert confirm_cod_collected(db, 1)["ngay_thanh_toan"] == result["ngay_thanh_toan"]


def test_other_pending_payment_is_rejected(db):
    db.execute(text("INSERT INTO thanh_toan (don_hang_id, phuong_thuc, so_tien, don_vi, trang_thai) VALUES (1, 'STRIPE', 1250000, 'VND', 'DANG_CHO')"))
    with pytest.raises(CodError):
        create_cod(db, 1, actor_id=10)


def test_payment_amount_mismatch_rejected(db):
    create_cod(db, 1, actor_id=10)
    db.execute(text("UPDATE don_hang SET tong_tien=2000000, trang_thai='DA_GIAO'"))
    with pytest.raises(CodError):
        confirm_cod_collected(db, 1)


def test_api_fails_closed_and_admin_is_required(db, monkeypatch):
    from app.api.v1.endpoints.auth import cfg

    monkeypatch.setattr(cfg, "jwt_secret", "cod-unit-test-secret-at-least-32-characters")
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_db] = lambda: db
    client = TestClient(app)
    assert client.post("/orders/1/cod", headers={"Origin": "http://localhost:5173"}).status_code == 401
    app.dependency_overrides[require_actor] = lambda: AuthenticatedActor(10, False)
    assert client.post("/orders/1/cod").status_code == 200
    assert client.post("/orders/1/cod/confirm").status_code == 403
    db.execute(text("UPDATE don_hang SET trang_thai='DA_GIAO'"))
    db.commit()
    app.dependency_overrides[require_actor] = lambda: AuthenticatedActor(99, True)
    response = client.post("/orders/1/cod/confirm")
    assert response.status_code == 200
    assert response.json()["trang_thai"] == "THANH_CONG"
