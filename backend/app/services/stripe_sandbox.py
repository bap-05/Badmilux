"""Isolated Stripe test-mode checkout. Does not touch shop orders or Aiven."""
from pathlib import Path
from contextlib import contextmanager
import sqlite3
from uuid import uuid4

import stripe
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
STORE_PATH = BACKEND_DIR / ".stripe-test" / "payments.sqlite3"
TEST_AMOUNT_VND = 100_000
SUPPORTED_EVENTS = {
    "checkout.session.completed",
    "checkout.session.async_payment_succeeded",
    "checkout.session.async_payment_failed",
    "checkout.session.expired",
}


class StripeTestSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )
    stripe_test_enabled: bool = False
    stripe_shop_enabled: bool = False
    stripe_order_test_enabled: bool = False
    stripe_secret_key: SecretStr = SecretStr("")
    stripe_webhook_secret: SecretStr = SecretStr("")


class StripeTestConfigurationError(Exception):
    pass


class StripeTestEventError(Exception):
    pass


def settings_for_checkout(settings: StripeTestSettings) -> str:
    key = settings.stripe_secret_key.get_secret_value().strip()
    if not settings.stripe_test_enabled or not key.startswith("sk_test_"):
        raise StripeTestConfigurationError("Stripe test mode and a test secret key are required")
    return key


def webhook_secret(settings: StripeTestSettings) -> str:
    secret = settings.stripe_webhook_secret.get_secret_value().strip()
    if not settings.stripe_test_enabled or not secret.startswith("whsec_"):
        raise StripeTestConfigurationError("Stripe test mode and webhook signing secret are required")
    return secret


@contextmanager
def _connect(path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=10)
    try:
        db.execute("""CREATE TABLE IF NOT EXISTS test_payments (
            session_id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE,
            amount INTEGER NOT NULL, currency TEXT NOT NULL, status TEXT NOT NULL
        )""")
        db.execute("""CREATE TABLE IF NOT EXISTS test_events (
            event_id TEXT PRIMARY KEY, event_type TEXT NOT NULL, session_id TEXT NOT NULL
        )""")
        with db:
            yield db
    finally:
        db.close()


def create_test_checkout(settings: StripeTestSettings, path: Path = STORE_PATH):
    """Create a fixed-price, fictitious Stripe Checkout in test mode only."""
    api_key = settings_for_checkout(settings)
    reference = uuid4().hex
    checkout = stripe.checkout.Session.create(
        api_key=api_key, mode="payment", payment_method_types=["card"],
        line_items=[{"price_data": {
            "currency": "vnd", "unit_amount": TEST_AMOUNT_VND,
            "product_data": {"name": "Badmilux - don hang kiem thu"},
        }, "quantity": 1}],
        metadata={"badmilux_test_reference": reference},
        success_url="http://localhost:5173/?stripe_test=success",
        cancel_url="http://localhost:5173/?stripe_test=cancel",
        idempotency_key="badmilux-test-" + reference,
    )
    if checkout.get("livemode") is not False or not checkout.get("url") or not checkout.get("id"):
        raise StripeTestEventError("Stripe did not return a valid test Checkout Session")
    with _connect(path) as db:
        db.execute(
            "INSERT INTO test_payments (session_id, reference, amount, currency, status) VALUES (?, ?, ?, ?, ?)",
            (checkout["id"], reference, TEST_AMOUNT_VND, "vnd", "pending"),
        )
    return checkout["url"]


def process_test_event(event, path: Path = STORE_PATH) -> str:
    """Record a verified event once in the isolated test store.

    Paid wins over late failure/expiry notifications; unpaid completion stays pending.
    """
    if event.get("livemode") is not False:
        raise StripeTestEventError("Live events are not accepted")
    event_id, kind = event.get("id"), event.get("type")
    if not isinstance(event_id, str) or not event_id.startswith("evt_") or not isinstance(kind, str):
        raise StripeTestEventError("Invalid event")
    if kind not in SUPPORTED_EVENTS:
        return "ignored"
    obj = event.get("data", {}).get("object", {})
    session_id = obj.get("id")
    if not isinstance(session_id, str) or not session_id.startswith("cs_test_"):
        raise StripeTestEventError("Invalid test session")
    with _connect(path) as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute(
            "SELECT reference, amount, currency, status FROM test_payments WHERE session_id = ?",
            (session_id,),
        ).fetchone()
        if row is None:
            raise StripeTestEventError("Unknown test session")
        reference, amount, currency, current = row
        if (obj.get("livemode") is not False or obj.get("mode") != "payment"
                or obj.get("amount_total") != amount or obj.get("currency") != currency
                or obj.get("metadata", {}).get("badmilux_test_reference") != reference):
            raise StripeTestEventError("Test session details do not match")
        duplicate = db.execute("SELECT 1 FROM test_events WHERE event_id = ?", (event_id,)).fetchone()
        if duplicate:
            return "duplicate"
        status = current
        if kind in ("checkout.session.completed", "checkout.session.async_payment_succeeded"):
            if obj.get("payment_status") == "paid":
                status = "paid"
        elif current != "paid":
            status = "expired" if kind == "checkout.session.expired" else "failed"
        db.execute("UPDATE test_payments SET status = ? WHERE session_id = ?", (status, session_id))
        db.execute("INSERT INTO test_events (event_id, event_type, session_id) VALUES (?, ?, ?)",
                   (event_id, kind, session_id))
    return status
