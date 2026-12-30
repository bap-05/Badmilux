from datetime import datetime, timezone
from urllib.parse import quote

from sqlalchemy import insert, select
from sqlalchemy.orm import Session

from app.models.shop import appointments, notifications, recipients, roles, users

LOW_STOCK_THRESHOLD = 15


def notify_stock_drop(db: Session, product, variant, after: int):
    before = variant.stock
    depleted = before > 0 and after == 0
    if not variant.active or not (depleted or before >= LOW_STOCK_THRESHOLD > after):
        return

    staff_ids = active_staff_ids(db)
    if not staff_ids:
        return

    label = "Hết hàng" if depleted else "Sắp hết hàng"
    result = db.execute(insert(notifications).values(
        tieu_de=f"{label} · {product.name}"[:255],
        noi_dung=f"{product.name} · {variant.label} ({variant.sku}): tồn kho giảm từ {before} xuống {after}.",
        loai_thong_bao="STOCK_ALERT", muc_do="DANGER" if depleted else "WARNING",
        duong_dan="/admin/kho?q=" + quote(variant.sku, safe=""),
    ))
    note_id = result.inserted_primary_key[0]
    db.execute(insert(recipients), [
        {"thong_bao_id": note_id, "nguoi_dung_id": uid} for uid in staff_ids
    ])


def active_staff_ids(db: Session):
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    a = appointments.c
    current_appointment = select(a.id).where(
        a.nguoi_duoc_bo_nhiem_id == users.c.id, a.trang_thai == "HOAT_DONG",
        a.thoi_gian_bat_dau <= now, a.thoi_gian_ket_thuc > now,
    )
    role = roles.c.ten_vai_tro
    return db.scalars(select(users.c.id).join(roles).where(
        users.c.trang_thai == "HOAT_DONG",
        role.in_(["ADMIN", "QUAN_LY"])
        | ((role == "ADMIN_TAM_THOI") & current_appointment.where(a.vai_tro_id == users.c.vai_tro_id).exists())
        | (role.in_(["KHACH", "ADMIN_TAM_THOI"]) & current_appointment.where(a.loai_bo_nhiem == "ADMIN_TAM_THOI").exists()),
    )).all()
