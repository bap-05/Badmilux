from datetime import datetime, timezone
from urllib.parse import quote

import stripe
from fastapi import HTTPException
from sqlalchemy import insert, select, update

from app.models.shop import notifications, orders, payments, recipients
from app.repositories.orders import payment_records
from app.services.stock_alerts import active_staff_ids
from app.services.stripe_sandbox import settings_for_checkout, webhook_secret


def request_review(db, order_id, code):
    p = payment_records(db, [order_id], lock=True).get(order_id)
    if not p or p.phuong_thuc != "STRIPE" or p.trang_thai != "THANH_CONG" or p.refund_review:
        return
    db.execute(update(payments).where(payments.c.id == p.id).values(refund_review="REFUND_REVIEW"))
    note = db.execute(insert(notifications).values(
        tieu_de=f"Duyệt hoàn tiền · {code}", noi_dung=f"Đơn đã hủy. Cần duyệt hoàn {p.so_tien:,} VND.",
        loai_thong_bao="REFUND_REVIEW", muc_do="WARNING", duong_dan="/admin/don-hang?q=" + quote(code),
    )).inserted_primary_key[0]
    staff = active_staff_ids(db)
    if staff:
        db.execute(insert(recipients), [dict(thong_bao_id=note, nguoi_dung_id=i) for i in staff])


def decide(db, order_id, actor, approve, cfg):
    order = db.execute(select(orders.c.trang_thai, orders.c.tong_tien).where(
        orders.c.id == order_id).with_for_update()).first()
    p = payment_records(db, [order_id], lock=True).get(order_id)
    if not order or order.trang_thai != "DA_HUY" or not p or p.phuong_thuc != "STRIPE":
        raise HTTPException(409, "Đơn chưa đủ điều kiện hoàn.")
    if p.trang_thai == "DA_HOAN_TIEN":
        return
    if p.trang_thai != "THANH_CONG" or p.so_tien != order.tong_tien or p.don_vi != "VND":
        raise HTTPException(409, "Cần đối soát khoản thanh toán.")
    change = update(payments).where(payments.c.id == p.id)
    if not approve:
        if p.refund_review not in (None, "REFUND_REVIEW"):
            raise HTTPException(409, "Yêu cầu đã được xử lý.")
        db.execute(change.values(refund_review="REFUND_DENIED", refund_admin_id=actor))
        db.commit()
        return
    if p.refund_review not in (None, "REFUND_REVIEW", "REFUND_FAILED", "REFUND_PENDING"):
        raise HTTPException(409, "Yêu cầu đã được xử lý.")
    if not cfg.stripe_shop_enabled or not p.stripe_payment_intent_id:
        raise HTTPException(409, "Thiếu cấu hình hoặc mã giao dịch Stripe.")
    key = settings_for_checkout(cfg)
    webhook_secret(cfg)
    retry = p.refund_review == "REFUND_PENDING"
    attempt = p.refund_attempt if retry else (p.refund_attempt or 0) + 1
    if not retry:
        db.execute(change.values(refund_review="REFUND_PENDING", refund_attempt=attempt,
                                 refund_admin_id=actor, ma_hoan_tien_stripe=None))
    db.commit()
    # All retries of an uncertain submission use the same payment, amount and key.
    if retry and p.ma_hoan_tien_stripe:
        obj = stripe.Refund.retrieve(p.ma_hoan_tien_stripe, api_key=key)
        refund_event(db, obj)
        return
    obj = stripe.Refund.create(api_key=key, payment_intent=p.stripe_payment_intent_id,
        amount=p.so_tien, metadata={"payment": str(p.id), "attempt": str(attempt)},
        idempotency_key=f"badmilux-refund-{p.stripe_payment_intent_id}-{attempt}")
    db.execute(change.where(payments.c.refund_attempt == attempt).values(ma_hoan_tien_stripe=obj.id))
    db.commit()


def refund_event(db, obj):
    meta = obj.get("metadata") or {}
    intent = obj.get("payment_intent")
    if not intent or not meta.get("attempt"):
        return "ignored"
    p = db.execute(select(payments).where(payments.c.stripe_payment_intent_id == intent)
                   .with_for_update()).first()
    if not p or p.refund_review != "REFUND_PENDING" or str(p.refund_attempt) != meta.get("attempt"):
        return "ignored"
    if (str(p.id) != meta.get("payment") or obj.get("amount") != p.so_tien
        or obj.get("currency") != "vnd" or p.ma_hoan_tien_stripe not in (None, obj["id"])):
        raise HTTPException(409, "Khoản hoàn chưa khớp giao dịch.")
    values = dict(ma_hoan_tien_stripe=obj["id"])
    if obj.get("status") == "succeeded":
        values.update(refund_review="REFUND_DONE", trang_thai="DA_HOAN_TIEN", so_tien_hoan=p.so_tien,
                      ngay_hoan_tien=datetime.now(timezone.utc).replace(tzinfo=None),
                      ly_do_hoan="Hoàn tiền đơn đã hủy")
    elif obj.get("status") in ("failed", "canceled"):
        values.update(refund_review="REFUND_FAILED")
    db.execute(update(payments).where(payments.c.id == p.id).values(**values))
    db.commit()
    return "processed"
