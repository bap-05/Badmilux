"""Stripe order endpoints: sandbox checkout and signed webhooks."""
from fastapi import APIRouter, Depends, Header, HTTPException, Path, Request
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool
import stripe

from typing import Literal
from app.api.v1.endpoints.auth import current, database, require
from app.services.cancel_refunds import decide
from app.services.stripe_orders import StripeOrderError, checkout, ensure_order_database, handle_event, payment_status
from app.services.stripe_sandbox import StripeTestConfigurationError, StripeTestSettings, webhook_secret

router = APIRouter()


def stripe_settings():
    return StripeTestSettings()


@router.post("/orders/{order_id}/checkout")
def create_checkout(
    order_id: int = Path(gt=0, le=9_223_372_036_854_775_807),
    user: dict = Depends(current),
    db: Session = Depends(database),
    config: StripeTestSettings = Depends(stripe_settings),
):
    try:
        return checkout(db, order_id, int(user["id"]), config)
    except StripeOrderError as exc:
        db.rollback()
        raise HTTPException(exc.status, str(exc)) from exc
    except (stripe.error.StripeError, StripeTestConfigurationError):
        db.rollback()
        raise HTTPException(503, "Stripe test service unavailable")


def _apply_event(db, event, config):
    try:
        return handle_event(db, event, config)
    except Exception:
        db.rollback()
        raise


@router.post("/webhook")
async def stripe_order_webhook(
    request: Request, stripe_signature: str | None = Header(default=None, alias="Stripe-Signature"),
    db: Session = Depends(database), config: StripeTestSettings = Depends(stripe_settings),
):
    try:
        ensure_order_database(db, config)
        secret = webhook_secret(config)
    except (StripeOrderError, StripeTestConfigurationError):
        raise HTTPException(503, "Stripe order testing unavailable")
    if not stripe_signature:
        raise HTTPException(400, "Missing Stripe signature")
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 256_000:
            raise HTTPException(413, "Payload too large")
    try:
        event = stripe.Webhook.construct_event(bytes(raw), stripe_signature, secret)
    except (ValueError, stripe.error.SignatureVerificationError):
        raise HTTPException(400, "Invalid webhook")
    try:
        result = await run_in_threadpool(_apply_event, db, event, config)
    except StripeOrderError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
    return {"received": True, "result": result, "test_mode": True}


@router.get("/orders/{order_id}")
def get_payment_status(
    order_id: int = Path(gt=0, le=9_223_372_036_854_775_807),
    user: dict = Depends(current),
    db: Session = Depends(database),
    config: StripeTestSettings = Depends(stripe_settings),
):
    try:
        return payment_status(db, order_id, int(user["id"]), config)
    except StripeOrderError as exc:
        db.rollback()
        raise HTTPException(exc.status, str(exc)) from exc


@router.post("/orders/{order_id}/refund/{decision}", status_code=204)
def review_refund(order_id: int, decision: Literal["approve", "deny"],
                  admin=Depends(require("ADMIN", "ADMIN_TAM_THOI")), db=Depends(database),
                  config=Depends(stripe_settings)):
    try:
        decide(db, order_id, int(admin["id"]), decision == "approve", config)
    except (stripe.error.StripeError, StripeTestConfigurationError):
        db.rollback()
        raise HTTPException(503, "Chưa gửi được yêu cầu tới Stripe. Vui lòng thử lại.")
