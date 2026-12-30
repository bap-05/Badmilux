from collections import Counter

from fastapi import HTTPException
from sqlalchemy import insert, select, update
from sqlalchemy.orm import Session

from app.models.catalog import ProductVariant
from app.models.shop import inventory_history, reservations
from app.services.studio import components


def lock_skus(db: Session, ids):
    query = (
        select(ProductVariant)
        .where(ProductVariant.id.in_(ids))
        .order_by(ProductVariant.id)
        .with_for_update()
    )
    return {variant.id: variant for variant in db.scalars(query)}


def adjust_stock(db: Session, order, lines, actor: int, target: str, now):
    """Caller locks the order and commits stock and status in the same transaction."""
    deduct = target == "DA_XAC_NHAN"
    held = order.trang_thai in {"CHO_THANH_TOAN", "CHO_XAC_NHAN", "DA_THANH_TOAN"}
    need = Counter()
    for line in lines:
        for sku in components(line):
            need[sku] += line.so_luong
    variants = lock_skus(db, need)
    quantities = {line.id: line.so_luong for line in lines}
    query = select(reservations).where(
        reservations.c.chi_tiet_don_hang_id.in_(quantities)
    ).with_for_update()
    holds = db.execute(query).all()
    if not quantities or len(holds) != len(lines):
        raise HTTPException(409, "Thiếu thông tin giữ hàng.")
    for hold in holds:
        if quantities[hold.chi_tiet_don_hang_id] != hold.so_luong:
            raise HTTPException(409, "Số lượng giữ hàng không khớp.")
        if hold.trang_thai != ("DANG_GIU" if held else "DA_TRU"):
            raise HTTPException(409, "Kiểm tra lại trạng thái giữ hàng.")
    db.execute(update(reservations).where(
        reservations.c.chi_tiet_don_hang_id.in_(quantities)
    ).values(trang_thai="DA_TRU" if deduct else "DA_NHA", ngay_cap_nhat=now))
    if held and not deduct:
        return
    for sku, quantity in need.items():
        variant = variants[sku]
        delta = -quantity if deduct else quantity
        if not 0 <= variant.stock + delta <= 2**31 - 1:
            raise HTTPException(409, "Số lượng tồn kho không hợp lệ.")
        db.execute(insert(inventory_history).values(
            bien_the_id=sku, nguoi_thuc_hien_id=actor,
            loai_giao_dich="XUAT" if deduct else "HOAN",
            so_luong_truoc=variant.stock, so_luong_thay_doi=delta,
            so_luong_sau=variant.stock + delta, ly_do=order.ma_don_hang,
            ngay_thuc_hien=now,
        ))
        variant.stock += delta
