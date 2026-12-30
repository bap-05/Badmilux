from datetime import datetime, time, timedelta

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.catalog import ProductVariant
from app.models.shop import cart_items, carts, order_history, order_items, orders, payments, users
from app.schemas.orders import OrderFilters


def customer_email(db: Session, owner: int, *, lock: bool) -> str:
    query = select(users.c.email).where(users.c.id == owner, users.c.trang_thai == "HOAT_DONG")
    email = db.scalar(query.with_for_update() if lock else query)
    if not email:
        raise HTTPException(404, "Tài khoản không khả dụng.")
    return email


def previous_order(db: Session, owner: int, key: str):
    return db.execute(
        select(orders, order_items.c.mo_ta_bien_the)
        .join(order_items, orders.c.id == order_items.c.don_hang_id)
        .where(orders.c.nguoi_dung_id == owner, orders.c.khoa_xac_nhan == key)
        .limit(1)
        .with_for_update(read=True)
    ).first()


def selected_lines(db: Session, owner: int, ids: list[int], lock: bool):
    cart_query = select(carts.c.id).where(carts.c.nguoi_dung_id == owner)
    cart_id = db.scalar(cart_query.with_for_update() if lock else cart_query)
    if cart_id is None:
        raise HTTPException(404, "Không tìm thấy giỏ hàng.")
    query = select(cart_items).where(
        cart_items.c.gio_hang_id == cart_id, cart_items.c.id.in_(ids)
    )
    lines = db.execute(query.with_for_update() if lock else query).all()
    if len(lines) != len(ids):
        raise HTTPException(404, "Không tìm thấy dòng giỏ hàng.")
    return {line.id: line for line in lines}


def lock_variants(db: Session, ids: list[int]) -> None:
    # Serialize competing orders before reading the current reservations.
    db.execute(
        select(ProductVariant.id)
        .where(ProductVariant.id.in_(ids))
        .order_by(ProductVariant.id)
        .with_for_update()
    ).all()


def order_by_id(db: Session, order_id: int, owner: int | None, *, lock=False):
    query = select(orders).where(orders.c.id == order_id)
    if owner is not None:
        query = query.where(orders.c.nguoi_dung_id == owner)
    row = db.execute(query.with_for_update() if lock else query).first()
    if row is None:
        raise HTTPException(404, "Không tìm thấy đơn hàng.")
    return row


def list_orders(db: Session, owner: int | None, filters: OrderFilters):
    query = select(orders)
    if owner is not None:
        query = query.where(orders.c.nguoi_dung_id == owner)
    if filters.status:
        query = query.where(orders.c.trang_thai == filters.status)
    if filters.q:
        fields = [orders.c.ma_don_hang, orders.c.ten_nguoi_nhan, orders.c.so_dien_thoai]
        query = query.where(or_(*(c.contains(filters.q, autoescape=True) for c in fields)))
    if filters.since:
        start = datetime.combine(filters.since, time.min) - timedelta(hours=7)
        query = query.where(orders.c.ngay_dat >= start)
    if filters.until:
        end = datetime.combine(filters.until, time.min) + timedelta(days=1, hours=-7)
        query = query.where(orders.c.ngay_dat < end)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    page = query.order_by(orders.c.ngay_dat.desc(), orders.c.id.desc()).offset(
        (filters.page - 1) * filters.page_size
    ).limit(filters.page_size)
    return db.execute(page).all(), total


def page_items(db: Session, ids: list[int]):
    return db.execute(select(order_items).where(
        order_items.c.don_hang_id.in_(ids)
    ).order_by(order_items.c.id)).all()


def items(db: Session, order_id: int, *, lock=False):
    query = select(order_items).where(order_items.c.don_hang_id == order_id).order_by(order_items.c.id)
    return db.execute(query.with_for_update() if lock else query).all()


def history(db: Session, ids: list[int], *, lock=False):
    query = select(order_history).where(
        order_history.c.don_hang_id.in_(ids)
    ).order_by(order_history.c.id)
    return db.execute(query.with_for_update() if lock else query).all()


def payment_records(db: Session, ids: list[int], *, lock=False):
    # A successful charge takes precedence over a later failed attempt.
    query = select(payments).where(payments.c.don_hang_id.in_(ids)).order_by(
        payments.c.ngay_thanh_toan.is_not(None), payments.c.id
    )
    records = db.execute(query.with_for_update() if lock else query)
    return {row.don_hang_id: row for row in records}
