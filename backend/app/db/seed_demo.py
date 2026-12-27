import argparse
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from secrets import token_hex
from uuid import uuid4

from sqlalchemy import insert, select
from sqlalchemy.dialects.mysql import insert as mysql_insert

from app.db.session import SessionLocal
from app.models import shop
from app.models.catalog import Product, ProductVariant


def insert_id(session, table, **values):
    return session.execute(insert(table).values(**values)).inserted_primary_key[0]


def add_order(session, sample, customer, variants, now, admin_id):
    code = sample["code"]
    method = sample["method"]
    history = sample["history"]
    placed = now - timedelta(days=sample["days_ago"])
    line_data = [(item, *variants[item["sku"]]) for item in sample["items"]]
    subtotal = sum(item["quantity"] * variant.price for item, variant, _ in line_data)
    discount = sum(item["quantity"] * item.get("discount", 0) for item, _, _ in line_data)
    shipping = 0 if subtotal - discount >= 1_000_000 else 30_000
    total = subtotal - discount + shipping
    order_id = insert_id(session, shop.orders, ma_don_hang=code, khoa_xac_nhan=code,
                         nguoi_dung_id=customer["id"], ten_nguoi_nhan=customer["name"],
                         so_dien_thoai=customer["phone"], dia_chi_giao_hang=customer["address"],
                         email_nhan=customer["email"], tien_hang=subtotal, tien_giam=discount,
                         phi_van_chuyen=shipping, tong_tien=total, trang_thai=history[-1],
                         ghi_chu="Don hang demo", ngay_dat=placed,
                         ngay_cap_nhat=placed + timedelta(minutes=10 * (len(history) - 1)))
    paid_status = "DA_GIAO" if method == "COD" else "DA_THANH_TOAN"
    paid_at = placed + timedelta(minutes=10 * history.index(paid_status)) if paid_status in history else None
    for item, variant, product in line_data:
        if paid_at is None and item["quantity"] > variant.stock:
            raise ValueError(f"So luong giu vuot ton cua SKU {variant.sku}")
        line_id = insert_id(session, shop.order_items, don_hang_id=order_id, bien_the_id=variant.id,
                            ten_san_pham=product.name, ma_sku=variant.sku,
                            mo_ta_bien_the={"label": variant.label}, so_luong=item["quantity"],
                            don_gia=variant.price, giam_gia_moi_sp=item.get("discount", 0))
        session.execute(insert(shop.reservations).values(
            chi_tiet_don_hang_id=line_id, so_luong=item["quantity"],
            trang_thai="DA_TRU" if paid_at else "DANG_GIU", ngay_giu=placed,
            het_han_luc=placed + timedelta(minutes=45), ngay_cap_nhat=paid_at or placed,
        ))
    session.execute(insert(shop.order_history), [
        dict(don_hang_id=order_id, nguoi_cap_nhat_id=admin_id if index > 0 and state != "DA_THANH_TOAN" else None,
             trang_thai_cu=history[index - 1] if index else None, trang_thai_moi=state,
             ngay_thay_doi=placed + timedelta(minutes=index * 10))
        for index, state in enumerate(history)
    ])
    stripe_id = f"cs_test_demo_{code.lower()}" if method == "STRIPE" else None
    payment_id = insert_id(session, shop.payments, don_hang_id=order_id, phuong_thuc=method,
                           so_tien=total, trang_thai="THANH_CONG" if paid_at else "DANG_CHO",
                           stripe_checkout_session_id=stripe_id,
                           stripe_payment_intent_id=f"pi_demo_{code.lower()}" if stripe_id and paid_at else None,
                           ngay_tao=placed, ngay_thanh_toan=paid_at)
    if paid_at and stripe_id:
        session.execute(insert(shop.payment_events).values(
            thanh_toan_id=payment_id, ma_su_kien_stripe=f"evt_demo_{code.lower()}",
            loai_su_kien="checkout.session.completed", du_lieu={"demo": True, "order": code, "amount": total},
            trang_thai="DA_XU_LY", ngay_nhan=paid_at, da_xu_ly_luc=paid_at,
        ))
    if paid_at:
        session.execute(insert(shop.mail_jobs).values(
            don_hang_id=order_id, khoa_gui=f"demo:payment:{code}", email_nhan=customer["email"],
            mau_email="XAC_NHAN_THANH_TOAN", du_lieu={"demo": True, "order": code, "amount": total},
            trang_thai="DA_GUI", so_lan_thu=1, ngay_tao=paid_at, da_gui_luc=paid_at,
        ))


def seed_demo(path: Path) -> bool:
    data = json.loads(path.read_text(encoding="utf-8"))
    now = datetime.now(UTC).replace(tzinfo=None, microsecond=0)
    with SessionLocal.begin() as session:
        roles = [{"ten_vai_tro": "ADMIN", "mo_ta": "Quản trị viên"},
                 {"ten_vai_tro": "KHACH", "mo_ta": "Khách hàng"}]
        role_insert = mysql_insert(shop.roles).values(roles)
        session.execute(role_insert.on_duplicate_key_update(ten_vai_tro=shop.roles.c.ten_vai_tro))
        role_ids = dict(session.execute(select(shop.roles.c.ten_vai_tro, shop.roles.c.id)).tuples().all())
        if session.scalar(select(shop.orders.c.id).where(shop.orders.c.ma_don_hang == data["orders"][0]["code"])):
            return False

        requested = {item["sku"] for order in data["orders"] for item in order["items"]}
        requested.update(item["sku"] for item in data["cart"]["items"])
        variants = {variant.sku: (variant, product) for variant, product in session.execute(
            select(ProductVariant, Product).join(Product, Product.id == ProductVariant.product_id)
            .where(ProductVariant.sku.in_(requested))
        )}
        if missing := requested - variants.keys():
            raise ValueError(f"Chay seed catalog truoc, dang thieu SKU: {', '.join(sorted(missing))}")

        admin_id = insert_id(session, shop.users, vai_tro_id=role_ids["ADMIN"], ho_ten="Badmilux Demo Admin",
                             ten_dang_nhap="demo-quan-tri", email="demo-admin@badmilux.example")
        customers = {}
        for fixture in data["customers"]:
            email = f"{fixture['username']}@badmilux.example"
            user_id = insert_id(session, shop.users, vai_tro_id=role_ids["KHACH"], ho_ten=fixture["name"],
                                ten_dang_nhap=fixture["username"], email=email, so_dien_thoai=fixture["phone"])
            customers[fixture["username"]] = dict(fixture, id=user_id, email=email)
            session.execute(insert(shop.addresses).values(nguoi_dung_id=user_id, ten_nguoi_nhan=fixture["name"],
                            so_dien_thoai=fixture["phone"], dia_chi_chi_tiet=fixture["address"], mac_dinh=True))

        cart = data["cart"]
        cart_id = insert_id(session, shop.carts, nguoi_dung_id=customers[cart["customer"]]["id"])
        session.execute(insert(shop.cart_items), [dict(gio_hang_id=cart_id, bien_the_id=variants[item["sku"]][0].id,
                    so_luong=item["quantity"]) for item in cart["items"]])
        for order in data["orders"]:
            add_order(session, order, customers[order["customer"]], variants, now, admin_id)

        promo = data["promotion"]
        product = session.scalar(select(Product).where(Product.slug == promo["product"]))
        promotion_id = insert_id(session, shop.promotions, ma_khuyen_mai=promo["code"],
                                 ten_khuyen_mai=promo["name"], loai_giam="PHAN_TRAM", gia_tri=promo["percent"],
                                 bat_dau=now + timedelta(days=1), ket_thuc=now + timedelta(days=3))
        session.execute(insert(shop.product_promotions).values(san_pham_id=product.id, khuyen_mai_id=promotion_id))

        customer_id = next(iter(customers.values()))["id"]
        expired = now - timedelta(days=1)
        session.execute(insert(shop.identities).values(
            nguoi_dung_id=customer_id, nha_cung_cap="GOOGLE", ma_tai_khoan="badmilux-demo-subject",
        ))
        session.execute(insert(shop.otps).values(
            nguoi_dung_id=customer_id, ma_otp_bam=token_hex(32), muc_dich="QUEN_MAT_KHAU",
            ngay_tao=expired - timedelta(minutes=10), het_han_luc=expired, so_lan_thu=1,
        ))
        session.execute(insert(shop.sessions).values(
            nguoi_dung_id=customer_id, ma_phien_bam=token_hex(32), ngay_tao=expired - timedelta(hours=8),
            het_han_luc=expired, thu_hoi_luc=expired,
        ))
        conversation_id = insert_id(session, shop.conversations, khach_hang_id=customer_id, admin_id=admin_id,
                                    trang_thai="NHAN_VIEN_DANG_XU_LY", ngay_tao=now - timedelta(minutes=10),
                                    ngay_cap_nhat=now)
        conversation = [
            ("KHACH", customer_id, "Mình mới chơi đánh đôi, ngân sách khoảng 1,5 triệu."),
            ("AI", None, "Bạn có thể xem Arcsaber 7 Play bản 4U / G5 trong danh mục."),
            ("KHACH", customer_id, "Cho mình hỏi người bán về cách chọn căng dây."),
            ("ADMIN", admin_id, "Mình có thể tư vấn cước và mức căng theo lực cổ tay của bạn."),
        ]
        session.execute(insert(shop.messages), [dict(hoi_thoai_id=conversation_id, loai_nguoi_gui=kind,
                        nguoi_gui_id=sender, noi_dung=body, ma_tin_client=f"demo-chat-{index}",
                        ngay_gui=now - timedelta(minutes=10 - index * 2))
                        for index, (kind, sender, body) in enumerate(conversation)])
        variant = variants["ARCSABER-7-4U-G5"][0]
        session.execute(insert(shop.order_proposals).values(
            hoi_thoai_id=conversation_id, khoa_xac_nhan=f"demo-{uuid4().hex}",
            ban_xem_truoc={"lines": [{"variant_id": variant.id, "sku": variant.sku, "quantity": 1,
                                       "unit_price": variant.price}], "total": variant.price, "currency": "VND"},
            trang_thai="CHO_XAC_NHAN", ngay_tao=now, het_han_luc=now + timedelta(minutes=30),
        ))
    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Add local Badmilux demo scenarios after catalog seeding.")
    parser.add_argument("seed_file", type=Path)
    args = parser.parse_args()
    print("Demo scenarios created." if seed_demo(args.seed_file) else "Demo scenarios already present.")
