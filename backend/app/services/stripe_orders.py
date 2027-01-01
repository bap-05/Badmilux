"""Stripe sandbox payments for shop orders and isolated integration tests."""
from datetime import datetime, timedelta, timezone
import hashlib
from fastapi import HTTPException
from app.core.config import settings

import stripe
from app.services.cancel_refunds import request_review, refund_event
from sqlalchemy import insert, select, update
from sqlalchemy.orm import Session

from app.models.shop import order_history, orders, payment_events, payment_settings, payments
from app.services.stripe_sandbox import StripeTestSettings, StripeTestConfigurationError, settings_for_checkout, webhook_secret

SUPPORTED = {
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "checkout.session.expired",
}


class StripeOrderError(Exception):
    def __init__(self, detail: str, status: int = 409):
        super().__init__(detail)
        self.status = status


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def prepare_shop_payment(db, order_id, amount):
    config = StripeTestSettings()
    try:
        settings_for_checkout(config)
        webhook_secret(config)
    except StripeTestConfigurationError as exc:
        raise HTTPException(503, "Thanh toán thẻ chưa được cấu hình.") from exc
    enabled = db.scalar(select(payment_settings.c.trang_thai).where(
        payment_settings.c.phuong_thuc == "STRIPE").with_for_update())
    if not config.stripe_shop_enabled or not enabled or amount <= 0:
        raise HTTPException(409, "Thanh toán thẻ hiện không khả dụng cho đơn này.")
    db.execute(insert(payments).values(don_hang_id=order_id, phuong_thuc="STRIPE",
        so_tien=amount, don_vi="VND", trang_thai="DANG_CHO", ngay_tao=now()))


def ensure_order_database(db, config):
    if config.stripe_shop_enabled and config.stripe_test_enabled:
        return
    ensure_isolated_database(db, config)


def ensure_isolated_database(db: Session, config: StripeTestSettings):
    """Fail closed: Stripe test results must never change shared/live orders."""
    if not config.stripe_test_enabled or not config.stripe_order_test_enabled:
        raise StripeOrderError("Stripe order testing is disabled", 503)
    url = db.get_bind().url
    local_test_mysql = (
        url.get_backend_name() == "mysql"
        and url.host in ("localhost", "127.0.0.1", "::1")
        and bool(url.database)
        and url.database.endswith("_test")
    )
    sqlite_memory = url.get_backend_name() == "sqlite" and url.database in (None, "", ":memory:")
    if not (local_test_mysql or sqlite_memory):
        raise StripeOrderError("A local isolated test database is required", 503)


def _order(db, order_id):
    row = db.execute(select(
        orders.c.id, orders.c.nguoi_dung_id, orders.c.ma_don_hang,
        orders.c.tong_tien, orders.c.trang_thai,
    ).where(orders.c.id == order_id).with_for_update()).mappings().first()
    if row is None:
        raise StripeOrderError("Order not found", 404)
    return row


def _payment(db, payment_id):
    return db.execute(select(
        payments.c.id, payments.c.don_hang_id, payments.c.phuong_thuc,
        payments.c.so_tien, payments.c.don_vi, payments.c.trang_thai,
        payments.c.stripe_checkout_session_id, payments.c.ngay_tao,
    ).where(payments.c.id == payment_id).with_for_update()).mappings().one()


def _stripe_session_valid(obj, order, payment):
    metadata = obj.get("metadata") or {}
    return (
        obj.get("livemode") is False
        and obj.get("mode") == "payment"
        and obj.get("currency") == "vnd"
        and obj.get("amount_total") == payment["so_tien"] == order["tong_tien"]
        and metadata.get("badmilux_payment_id") == str(payment["id"])
        and metadata.get("badmilux_order_id") == str(order["id"])
    )


def checkout(db: Session, order_id: int, user_id: int, config: StripeTestSettings):
    ensure_order_database(db, config)
    key = settings_for_checkout(config)
    order = _order(db, order_id)
    if order["nguoi_dung_id"] != user_id:
        raise StripeOrderError("Order not found", 404)
    if order["trang_thai"] != "CHO_THANH_TOAN" or order["tong_tien"] <= 0:
        raise StripeOrderError("Order is not awaiting payment")
    enabled = db.scalar(select(payment_settings.c.trang_thai).where(
        payment_settings.c.phuong_thuc == "STRIPE").with_for_update())
    if not enabled:
        raise StripeOrderError("Thanh toán Stripe đang tạm dừng.")
    active = db.execute(select(
        payments.c.id, payments.c.phuong_thuc, payments.c.trang_thai
    ).where(payments.c.don_hang_id == order_id,
            payments.c.trang_thai.in_(("DANG_CHO", "THANH_CONG"))).with_for_update()).mappings().all()
    if len(active) > 1 or (active and active[0]["phuong_thuc"] != "STRIPE"):
        raise StripeOrderError("Order already has an active payment")
    if active and active[0]["trang_thai"] == "THANH_CONG":
        raise StripeOrderError("Order has already been paid")
    if active:
        payment_id = active[0]["id"]
    else:
        result = db.execute(insert(payments).values(
            don_hang_id=order_id, phuong_thuc="STRIPE", so_tien=order["tong_tien"],
            don_vi="VND", trang_thai="DANG_CHO", ngay_tao=now(),
        ))
        payment_id = result.inserted_primary_key[0]
    payment = dict(_payment(db, payment_id))
    if payment["so_tien"] != order["tong_tien"] or payment["don_vi"] != "VND":
        raise StripeOrderError("Payment no longer matches the order")
    snapshot = dict(order)
    db.commit()  # Persist an attempt before calling Stripe.
    if payment["stripe_checkout_session_id"]:
        obj = stripe.checkout.Session.retrieve(payment["stripe_checkout_session_id"], api_key=key)
    else:
        if now() - payment["ngay_tao"] >= timedelta(hours=23):
            raise StripeOrderError("Payment requires manual reconciliation before retrying")
        identity = f"{db.get_bind().url.host}:{db.get_bind().url.database}:{order_id}:{payment_id}:{payment['ngay_tao'].isoformat()}"
        idem = "badmilux-test-" + hashlib.sha256(identity.encode()).hexdigest()
        obj = stripe.checkout.Session.create(
            api_key=key, idempotency_key=idem, mode="payment", payment_method_types=["card"],
            line_items=[{"price_data": {"currency": "vnd", "unit_amount": payment["so_tien"],
                "product_data": {"name": "Badmilux - " + snapshot["ma_don_hang"]}}, "quantity": 1}],
            metadata={"badmilux_payment_id": str(payment_id), "badmilux_order_id": str(order_id)},
            success_url=f"{settings.frontend_url.rstrip('/')}/tai-khoan/don-hang/{order_id}?stripe=return",
            cancel_url=f"{settings.frontend_url.rstrip('/')}/tai-khoan/don-hang/{order_id}?stripe=cancel",
        )
    if (not str(obj.get("id", "")).startswith("cs_test_")
            or not str(obj.get("url", "")).startswith("https://checkout.stripe.com/")
            or obj.get("status") != "open" or not _stripe_session_valid(obj, snapshot, payment)):
        raise StripeOrderError("Stripe session is unavailable or does not match")
    order = _order(db, order_id)
    current = _payment(db, payment_id)
    if (order["trang_thai"] != "CHO_THANH_TOAN"
            or order["tong_tien"] != current["so_tien"]
            or current["trang_thai"] != "DANG_CHO"
            or current["stripe_checkout_session_id"] not in (None, obj["id"])):
        raise StripeOrderError("Order changed; payment requires reconciliation")
    db.execute(update(payments).where(payments.c.id == payment_id).values(
        stripe_checkout_session_id=obj["id"]))
    db.commit()
    return {"payment_id": payment_id, "checkout_url": obj["url"], "test_mode": True}


def handle_event(db: Session, event, config: StripeTestSettings):
    ensure_order_database(db, config)
    event_id, kind = event.get("id"), event.get("type")
    if (event.get("livemode") is not False or not isinstance(event_id, str)
            or not event_id.startswith("evt_") or not isinstance(kind, str)):
        raise StripeOrderError("Invalid test event", 400)
    if kind in {"refund.created", "refund.updated", "refund.failed"}:
        return refund_event(db, event["data"]["object"])
    if kind not in SUPPORTED:
        return "ignored"
    obj = event.get("data", {}).get("object", {})
    session_id = obj.get("id")
    if not isinstance(session_id, str) or not session_id.startswith("cs_test_"):
        raise StripeOrderError("Invalid test Checkout Session", 400)
    initial = db.execute(select(payments.c.id, payments.c.don_hang_id).where(
        payments.c.stripe_checkout_session_id == session_id)).mappings().first()
    if not initial:
        raise StripeOrderError("Checkout Session not yet associated", 409)
    order = _order(db, initial["don_hang_id"])
    payment = _payment(db, initial["id"])
    previous = db.execute(select(payment_events.c.thanh_toan_id).where(
        payment_events.c.ma_su_kien_stripe == event_id)).first()
    if previous:
        if previous.thanh_toan_id != payment["id"]:
            raise StripeOrderError("Event does not match the payment")
        db.commit()
        return "duplicate"
    if (payment["phuong_thuc"] != "STRIPE" or payment["don_vi"] != "VND"
            or payment["stripe_checkout_session_id"] != session_id
            or not _stripe_session_valid(obj, order, payment)):
        raise StripeOrderError("Checkout Session does not match the order")
    event_status = "DA_XU_LY"
    paid = kind in ("checkout.session.completed", "checkout.session.async_payment_succeeded") and obj.get("payment_status") == "paid"
    if paid and payment["trang_thai"] != "THANH_CONG":
        if payment["trang_thai"] != "DANG_CHO":
            event_status = "CAN_DOI_SOAT"
        else:
            db.execute(update(payments).where(payments.c.id == payment["id"]).values(
                trang_thai="THANH_CONG", ngay_thanh_toan=now(),
                stripe_payment_intent_id=obj.get("payment_intent"),
            ))
            if order["trang_thai"] == "CHO_THANH_TOAN":
                db.execute(update(orders).where(orders.c.id == order["id"]).values(
                    trang_thai="DA_THANH_TOAN", ngay_cap_nhat=now()))
                db.execute(insert(order_history).values(
                    don_hang_id=order["id"], nguoi_cap_nhat_id=None,
                    trang_thai_cu="CHO_THANH_TOAN", trang_thai_moi="DA_THANH_TOAN",
                    ghi_chu="Stripe test", ngay_thay_doi=now()))
            elif config.stripe_shop_enabled and order["trang_thai"] == "DA_HUY":
                request_review(db, order["id"], order["ma_don_hang"])
            else:
                event_status = "CAN_DOI_SOAT"
    elif payment["trang_thai"] == "DANG_CHO" and kind in (
        "checkout.session.expired", "checkout.session.async_payment_failed"
    ):
        db.execute(update(payments).where(payments.c.id == payment["id"]).values(
            trang_thai="HET_HAN" if kind == "checkout.session.expired" else "THAT_BAI"))
    db.execute(insert(payment_events).values(
        thanh_toan_id=payment["id"], ma_su_kien_stripe=event_id,
        loai_su_kien=kind, du_lieu={"checkout_session_id": session_id},
        trang_thai=event_status, ngay_nhan=now(), da_xu_ly_luc=now(),
    ))
    db.commit()
    return event_status


def payment_status(db: Session, order_id: int, user_id: int, config: StripeTestSettings):
    ensure_order_database(db, config)
    order = db.execute(select(orders.c.id, orders.c.nguoi_dung_id, orders.c.trang_thai).where(
        orders.c.id == order_id)).mappings().first()
    if order is None or order["nguoi_dung_id"] != user_id:
        raise StripeOrderError("Order not found", 404)
    payment = db.execute(select(
        payments.c.id, payments.c.so_tien, payments.c.don_vi, payments.c.trang_thai,
    ).where(payments.c.don_hang_id == order_id, payments.c.phuong_thuc == "STRIPE")
      .order_by(payments.c.id.desc()).limit(1)).mappings().first()
    if payment is None:
        raise StripeOrderError("Payment not found", 404)
    return {
        "order_id": order_id, "payment_id": payment["id"],
        "amount": payment["so_tien"], "currency": payment["don_vi"],
        "payment_status": payment["trang_thai"], "order_status": order["trang_thai"],
        "test_mode": True,
    }
