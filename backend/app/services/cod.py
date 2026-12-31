"""COD payment operations. The caller controls and commits the transaction."""
from datetime import datetime, timezone

from sqlalchemy import insert, select, update
from sqlalchemy.orm import Session

from app.models.shop import orders, payments


class CodError(Exception):
    def __init__(self, message: str, status_code: int = 409):
        super().__init__(message)
        self.status_code = status_code


def _locked_order(session: Session, order_id: int):
    order = session.execute(
        select(orders.c.id, orders.c.nguoi_dung_id, orders.c.tong_tien, orders.c.trang_thai, orders.c.loai_don)
        .where(orders.c.id == order_id).with_for_update()
    ).mappings().first()
    if order is None:
        raise CodError("Order not found", 404)
    return order


def _payments(session: Session, order_id: int):
    return session.execute(
        select(payments.c.id, payments.c.don_hang_id, payments.c.phuong_thuc,
               payments.c.so_tien, payments.c.don_vi, payments.c.trang_thai,
               payments.c.ngay_thanh_toan)
        .where(payments.c.don_hang_id == order_id)
        .order_by(payments.c.id.desc()).with_for_update()
    ).mappings().all()


def create_cod(session: Session, order_id: int, *, actor_id: int | None):
    order = _locked_order(session, order_id)
    # Returning 404 avoids exposing the existence of another customer's order.
    if order["nguoi_dung_id"] != actor_id:
        raise CodError("Order not found", 404)
    if order["loai_don"] == "QUA_TANG" and not order["tong_tien"]:
        raise CodError("Đơn quà tặng miễn thanh toán.")
    existing = _payments(session, order_id)
    active = [p for p in existing if p["trang_thai"] in ("DANG_CHO", "THANH_CONG")]
    if len(active) == 1 and active[0]["phuong_thuc"] == "COD":
        if active[0]["so_tien"] != order["tong_tien"] or active[0]["don_vi"] != "VND":
            raise CodError("Payment amount or currency differs from order")
        return dict(active[0])
    if active:
        raise CodError("Order already has an active payment")
    if order["trang_thai"] != "CHO_XAC_NHAN":
        raise CodError("Order is not eligible for COD")
    result = session.execute(insert(payments).values(
        don_hang_id=order_id, phuong_thuc="COD", so_tien=order["tong_tien"],
        don_vi="VND", trang_thai="DANG_CHO",
    ))
    payment_id = result.inserted_primary_key[0]
    return dict(next(p for p in _payments(session, order_id) if p["id"] == payment_id))


def confirm_cod_collected(session: Session, order_id: int):
    """Record collection after delivery, called only by an authorized administrator."""
    order = _locked_order(session, order_id)
    records = _payments(session, order_id)
    active = [p for p in records if p["trang_thai"] in ("DANG_CHO", "THANH_CONG")]
    if len(active) != 1 or active[0]["phuong_thuc"] != "COD":
        raise CodError("Order does not have a unique active COD payment")
    payment = active[0]
    if payment["so_tien"] != order["tong_tien"] or payment["don_vi"] != "VND":
        raise CodError("Payment amount or currency differs from order")
    if order["trang_thai"] != "DA_GIAO":
        raise CodError("COD collection requires a delivered order")
    if payment["trang_thai"] == "THANH_CONG":
        return dict(payment)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    session.execute(update(payments).where(payments.c.id == payment["id"]).values(
        trang_thai="THANH_CONG", ngay_thanh_toan=now,
    ))
    return dict(next(p for p in _payments(session, order_id) if p["id"] == payment["id"]))
