"""Test-only signed webhook. No real order or payment state is modified."""
from pathlib import Path

import stripe
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from app.services.stripe_sandbox import (
    STORE_PATH, StripeTestSettings, StripeTestConfigurationError, StripeTestEventError,
    process_test_event, webhook_secret,
)

router = APIRouter()


def get_settings():
    return StripeTestSettings()


def get_store_path():
    return STORE_PATH


@router.post("/webhook", include_in_schema=False)
async def stripe_test_webhook(
    request: Request, stripe_signature: str | None = Header(default=None, alias="Stripe-Signature"),
    settings: StripeTestSettings = Depends(get_settings), path: Path = Depends(get_store_path),
):
    if not settings.stripe_test_enabled:
        raise HTTPException(status_code=404, detail="Not found")
    try:
        secret = webhook_secret(settings)
    except StripeTestConfigurationError:
        raise HTTPException(status_code=503, detail="Webhook is not configured")
    if not stripe_signature:
        raise HTTPException(status_code=400, detail="Missing Stripe signature")
    raw = bytearray()
    async for chunk in request.stream():
        raw.extend(chunk)
        if len(raw) > 256_000:
            raise HTTPException(status_code=413, detail="Payload too large")
    raw = bytes(raw)
    try:
        event = stripe.Webhook.construct_event(raw, stripe_signature, secret)
    except (ValueError, stripe.error.SignatureVerificationError):
        raise HTTPException(status_code=400, detail="Invalid webhook")
    try:
        await run_in_threadpool(process_test_event, event, path)
    except StripeTestEventError:
        # A non-2xx response allows Stripe to retry when the test session is not yet known.
        raise HTTPException(status_code=409, detail="Test event cannot be applied")
    return {"received": True}
