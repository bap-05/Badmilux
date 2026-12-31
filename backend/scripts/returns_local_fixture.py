"""Generate an isolated pair of accounts and one completed promotional order."""
import json
import argparse
import secrets
from uuid import uuid4

from sqlalchemy import func, insert, select

from app.api.v1.endpoints.auth import passwords
from app.db.session import engine, SessionLocal
from app.models.catalog import ProductVariant
from app.models.shop import order_history, order_items, orders, payments, roles, users


def account(db, role):
    rid = db.scalar(select(roles.c.id).where(roles.c.ten_vai_tro == role))
    if not rid:
        rid = db.execute(insert(roles).values(ten_vai_tro=role)).lastrowid
    credentials = dict(email=f"returns-{uuid4().hex[:10]}@example.com", password=secrets.token_urlsafe(18))
    uid = db.execute(insert(users).values(
        vai_tro_id=rid, ho_ten="Test " + role, email=credentials["email"],
        email_da_xac_minh=True, mat_khau_bam=passwords.hash(credentials["password"]))).lastrowid
    return uid, credentials


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--delivered", action="store_true")
    delivered = parser.parse_args().delivered
    url = engine.url
    if (url.host, url.database, url.username) != ("cart-mysql", "badmilux_cart_test", "cart_test"):
        raise SystemExit("Requires the disposable compose.cart-local.yml service.")
    with SessionLocal.begin() as db:
        customer, buyer = account(db, "KHACH")
        actor, admin = account(db, "ADMIN")
        variant = db.scalar(select(ProductVariant).limit(1))
        code = "BL-QA-" + uuid4().hex[:12]
        oid = db.execute(insert(orders).values(
            nguoi_dung_id=customer, ma_don_hang=code, khoa_xac_nhan=str(uuid4()),
            ten_nguoi_nhan="Test", so_dien_thoai="0900000000", dia_chi_giao_hang="Test",
            email_nhan=buyer["email"], tien_hang=300000, tien_giam=30000, tong_tien=270000,
            trang_thai="DA_GIAO" if delivered else "HOAN_THANH")).lastrowid
        db.execute(insert(order_items).values(
            don_hang_id=oid, bien_the_id=variant.id, ten_san_pham="Vợt thử", ma_sku=variant.sku,
            mo_ta_bien_the={}, so_luong=3, don_gia=100000, so_luong_duoc_giam=1, giam_gia_moi_sp=30000))
        db.execute(insert(payments).values(don_hang_id=oid, phuong_thuc="COD", so_tien=270000,
                                           trang_thai="THANH_CONG", ngay_thanh_toan=func.now()))
        transitions = [(actor, "DANG_GIAO", "DA_GIAO")]
        if not delivered:
            transitions.append((customer, "DA_GIAO", "HOAN_THANH"))
        for who, old, new in transitions:
            db.execute(insert(order_history).values(don_hang_id=oid, nguoi_cap_nhat_id=who,
                                                    trang_thai_cu=old, trang_thai_moi=new))
    print(json.dumps(dict(buyer=buyer, admin=admin, code=code, orderId=oid)))


if __name__ == "__main__":
    main()
