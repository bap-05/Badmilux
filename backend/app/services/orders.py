import hashlib
import json
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import insert, select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.models.shop import order_history, order_items, orders, reservations, users
from app.repositories import addresses, cart
from app.repositories import orders as repo
from app.schemas.addresses import AREAS
from app.schemas.orders import (
    AdminCheckout, AdminCreateOrder, Checkout, Confirmation, CreateOrder, OrderResult, Quote, QuoteLine,
)
from app.services import cod, studio
from app.services.stripe_orders import prepare_shop_payment


def fingerprint(data: dict) -> str:
    return hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()


def quote(db: Session, owner: int | None, body: Checkout | AdminCheckout, *, lock: bool = False):
    if body.source == "ADMIN" and owner is not None and not lock:
        repo.customer_email(db, owner, lock=False, customer_only=True)
    lines = {}
    if body.source == "CART":
        lines = repo.selected_lines(db, owner, [i.line_id for i in body.items], lock)
        for item in body.items:
            line = lines[item.line_id]
            if line.bien_the_day_id or line.bien_the_quan_can_id:
                raise HTTPException(409, "Vui lòng đặt thiết kế qua Racket Studio.")
            if item.quantity > line.so_luong:
                raise HTTPException(409, "Số lượng trong giỏ đã thay đổi.")
        ids = [lines[i.line_id].bien_the_id for i in body.items]
    else:
        ids = [item.variant_id for item in body.items]

    if lock:
        repo.lock_variants(db, ids)
    variants, available = studio.stock(db, ids, lock=lock)
    images = cart.image_urls(db, {v.product_id for v in variants.values()})
    items = []
    for item, variant_id in zip(body.items, ids, strict=True):
        variant = variants.get(variant_id)
        if not variant or not variant.on_sale or item.quantity > available[variant_id]:
            raise HTTPException(409, {
                "message": "Sản phẩm đã ngừng bán hoặc không đủ hàng.",
                "lineId": item.line_id,
                "variantId": variant_id,
                "available": available.get(variant_id, 0),
            })
        gifted = item.gift_quantity if isinstance(body, AdminCheckout) else 0
        items.append(QuoteLine(
            line_id=item.line_id, variant_id=variant_id, sku=variant.sku,
            slug=variant.slug, name=variant.name, label=variant.label,
            image=images.get((variant.product_id, variant_id)) or images.get((variant.product_id, None)),
            quantity=item.quantity, unit_price=variant.price, gift_quantity=gifted,
            line_total=variant.price * (item.quantity - gifted),
        ))
    total = sum(i.line_total for i in items)
    if sum(i.unit_price * i.quantity for i in items) > 2**63 - 1:
        raise HTTPException(422, "Tổng tiền vượt giới hạn.")
    version = fingerprint({
        "owner": owner, "source": body.source,
        "gift": body.gift_reason if isinstance(body, AdminCheckout) else None,
        "items": [i.model_dump(exclude={"image"}) for i in items],
    })
    return Quote(items=items, total=total, quote_version=version), lines


def delivery(db: Session, owner: int | None, body: Confirmation):
    if body.address_id is not None:
        row = addresses.find_for_update(db, owner, body.address_id)
        if row is None:
            raise HTTPException(404, "Không tìm thấy địa chỉ.")
        name, phone = row.ten_nguoi_nhan, row.so_dien_thoai
        detail, code = row.dia_chi_chi_tiet, row.ma_dia_chi
    else:
        address = body.address
        name, phone = address.name, address.phone
        detail, code = address.detail, address.area_code
    if code not in AREAS:
        raise HTTPException(422, "Vui lòng cập nhật phường/xã cho địa chỉ nhận hàng.")
    province, ward = AREAS[code]
    return name, phone, f"{detail}, {ward}, {province}"


def create(db: Session, actor: int, body: CreateOrder | AdminCreateOrder) -> OrderResult:
    # Auth has already opened this session's transaction. Retry a MySQL deadlock
    # only after the entire attempt has been rolled back.
    for attempt in range(3):
        try:
            result = _place(db, actor, body)
            db.commit()
            return result
        except cod.CodError as error:
            db.rollback()
            raise HTTPException(error.status_code, str(error)) from error
        except OperationalError as error:
            db.rollback()
            if error.orig.args[0] not in (1205, 1213):
                raise
            if attempt == 2:
                raise HTTPException(409, "Giỏ hàng đang được cập nhật. Vui lòng thử lại.") from error


def _place(db: Session, actor: int, body: CreateOrder | AdminCreateOrder) -> OrderResult:
    owner = body.customer_id if isinstance(body, AdminCreateOrder) else actor
    gift = body.gift_reason if isinstance(body, AdminCreateOrder) else None
    if owner is None:
        # Serialize guest retries for this staff member, including the first insert.
        db.scalar(select(users.c.id).where(users.c.id == actor).with_for_update())
        email = body.guest_email
    else:
        email = repo.customer_email(db, owner, lock=True, customer_only=body.source == "ADMIN")
    prefix = f"admin-{actor}" if body.source == "ADMIN" else "order"
    key = f"{prefix}-{body.confirmation_key}"
    card = isinstance(body, CreateOrder) and body.payment_method == "STRIPE"
    request_hash = fingerprint(body.model_dump(mode="json", exclude=set() if card else {"payment_method"}))
    previous = repo.previous_order(db, owner, key)
    if previous:
        if previous.mo_ta_bien_the.get("requestHash") != request_hash:
            raise HTTPException(409, "Khóa xác nhận đã được dùng cho nội dung khác.")
        return OrderResult(id=previous.id, order_code=previous.ma_don_hang,
                           total=previous.tong_tien, status=previous.trang_thai)

    name, phone, address = delivery(db, owner, body)
    current, lines = quote(db, owner, body, lock=True)
    if current.quote_version != body.quote_version:
        raise HTTPException(409, {
            "message": "Báo giá đã thay đổi. Vui lòng xác nhận lại.",
            "quote": current.model_dump(by_alias=True),
        })

    code = "BL-" + uuid4().hex.upper()
    status = "CHO_THANH_TOAN" if card else "CHO_XAC_NHAN"
    now = datetime.now(UTC).replace(tzinfo=None)
    subtotal = sum(i.unit_price * i.quantity for i in current.items)
    order_id = db.execute(insert(orders).values(
        nguoi_dung_id=owner, ma_don_hang=code, khoa_xac_nhan=key,
        ten_nguoi_nhan=name, so_dien_thoai=phone, dia_chi_giao_hang=address,
        email_nhan=email, ghi_chu=body.note or None, ngay_dat=now, ngay_cap_nhat=now,
        nguoi_tao_id=actor, loai_don="QUA_TANG" if gift else "BAN_HANG", ly_do_tang=gift,
        tien_hang=subtotal, tien_giam=subtotal - current.total, phi_van_chuyen=0,
        tong_tien=current.total, trang_thai=status,
    )).lastrowid
    if card:
        prepare_shop_payment(db, order_id, current.total)
    elif not gift or current.total:
        cod.create_cod(db, order_id, actor_id=owner)
    for item in current.items:
        snapshot = {
            "productId": item.slug, "variant": item.label, "image": item.image,
            "giftQuantity": item.gift_quantity,
            "source": body.source, "lineId": item.line_id, "requestHash": request_hash,
        }
        detail_id = db.execute(insert(order_items).values(
            don_hang_id=order_id, bien_the_id=item.variant_id, ten_san_pham=item.name,
            so_luong_duoc_giam=item.gift_quantity, giam_gia_moi_sp=item.unit_price if item.gift_quantity else 0,
            ma_sku=item.sku, mo_ta_bien_the=snapshot, so_luong=item.quantity, don_gia=item.unit_price,
        )).lastrowid
        db.execute(insert(reservations).values(
            chi_tiet_don_hang_id=detail_id, so_luong=item.quantity,
            trang_thai="DANG_GIU", ngay_giu=now, het_han_luc=now + timedelta(days=1),
        ))
        if item.line_id is not None:
            line = lines[item.line_id]
            remaining = line.so_luong - item.quantity
            if remaining:
                cart.set_quantity(db, line.gio_hang_id, line.id, remaining)
            else:
                cart.delete_line(db, line.gio_hang_id, line.id)
    if lines:
        cart.touch(db, next(iter(lines.values())).gio_hang_id)
    db.execute(insert(order_history).values(
        don_hang_id=order_id, nguoi_cap_nhat_id=actor, trang_thai_moi=status, ngay_thay_doi=now,
    ))
    return OrderResult(id=order_id, order_code=code, total=current.total, status=status)
