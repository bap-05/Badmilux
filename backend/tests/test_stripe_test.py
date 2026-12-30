import hashlib
import hmac
import json
import sqlite3
import time
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.endpoints.stripe_sandbox import get_settings, get_store_path, router
from app.services.stripe_sandbox import (
    StripeTestSettings, StripeTestConfigurationError, StripeTestEventError,
    _connect, create_test_checkout, process_test_event,
)

SECRET = "whsec_test_secret_for_unit_tests"
SESSION = "cs_test_123"
REFERENCE = "sample-reference"


def settings(**overrides):
    values = {"stripe_test_enabled": True, "stripe_secret_key": "sk_test_fake", "stripe_webhook_secret": SECRET}
    values.update(overrides)
    return StripeTestSettings(_env_file=None, **values)


def sample_event(event_id="evt_1", kind="checkout.session.completed", payment_status="paid"):
    return {
        "id": event_id, "type": kind, "livemode": False,
        "data": {"object": {
            "id": SESSION, "livemode": False, "mode": "payment",
            "amount_total": 100000, "currency": "vnd",
            "payment_status": payment_status,
            "metadata": {"badmilux_test_reference": REFERENCE},
        }},
    }


def signature(payload, secret=SECRET):
    timestamp = int(time.time())
    signed = str(timestamp).encode() + b"." + payload
    digest = hmac.new(secret.encode(), signed, hashlib.sha256).hexdigest()
    return f"t={timestamp},v1={digest}"


def add_payment(path):
    with _connect(path) as db:
        db.execute("INSERT INTO test_payments VALUES (?, ?, ?, ?, ?)", (SESSION, REFERENCE, 100000, "vnd", "pending"))


def read_status(path):
    with sqlite3.connect(path) as db:
        return db.execute("SELECT status FROM test_payments WHERE session_id=?", (SESSION,)).fetchone()[0]


def client_for(path, config):
    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_settings] = lambda: config
    app.dependency_overrides[get_store_path] = lambda: path
    return TestClient(app)


def test_checkout_is_test_only_and_uses_fixed_vnd_amount(tmp_path):
    path = tmp_path / "test.sqlite3"
    fake = {"id": SESSION, "url": "https://checkout.stripe.com/test/session", "livemode": False}
    with patch("app.services.stripe_sandbox.stripe.checkout.Session.create", return_value=fake) as create:
        assert create_test_checkout(settings(), path) == fake["url"]
    args = create.call_args.kwargs
    assert args["mode"] == "payment"
    assert args["line_items"][0]["price_data"]["unit_amount"] == 100000
    assert args["line_items"][0]["price_data"]["currency"] == "vnd"
    assert read_status(path) == "pending"


def test_checkout_rejects_live_and_disabled_keys(tmp_path):
    with patch("app.services.stripe_sandbox.stripe.checkout.Session.create") as create:
        with pytest.raises(StripeTestConfigurationError):
            create_test_checkout(settings(stripe_secret_key="sk_live_fake"), tmp_path / "db")
        with pytest.raises(StripeTestConfigurationError):
            create_test_checkout(settings(stripe_test_enabled=False), tmp_path / "db")
    create.assert_not_called()


def test_signed_webhook_idempotency_and_ordering(tmp_path):
    path = tmp_path / "test.sqlite3"
    add_payment(path)
    with client_for(path, settings()) as client:
        unpaid = json.dumps(sample_event(payment_status="unpaid")).encode()
        assert client.post("/webhook", content=unpaid, headers={"Stripe-Signature": signature(unpaid)}).status_code == 200
        assert read_status(path) == "pending"
        paid = json.dumps(sample_event(event_id="evt_2", kind="checkout.session.async_payment_succeeded")).encode()
        for _ in range(2):
            assert client.post("/webhook", content=paid, headers={"Stripe-Signature": signature(paid)}).status_code == 200
        assert read_status(path) == "paid"
        expired = json.dumps(sample_event(event_id="evt_3", kind="checkout.session.expired")).encode()
        assert client.post("/webhook", content=expired, headers={"Stripe-Signature": signature(expired)}).status_code == 200
        assert read_status(path) == "paid"
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT COUNT(*) FROM test_events").fetchone()[0] == 3


def test_signature_and_payload_validation(tmp_path):
    path = tmp_path / "test.sqlite3"
    add_payment(path)
    event = sample_event()
    payload = json.dumps(event).encode()
    with client_for(path, settings()) as client:
        assert client.post("/webhook", content=payload).status_code == 400
        assert client.post("/webhook", content=payload, headers={"Stripe-Signature": signature(payload, "whsec_wrong")}).status_code == 400
        event["data"]["object"]["amount_total"] = 1
        mismatch = json.dumps(event).encode()
        assert client.post("/webhook", content=mismatch, headers={"Stripe-Signature": signature(mismatch)}).status_code == 409
        assert read_status(path) == "pending"
        event["livemode"] = True
        live = json.dumps(event).encode()
        assert client.post("/webhook", content=live, headers={"Stripe-Signature": signature(live)}).status_code == 409


def test_unknown_session_can_be_retried_and_disabled_by_default(tmp_path):
    path = tmp_path / "test.sqlite3"
    payload = json.dumps(sample_event()).encode()
    with client_for(path, settings()) as client:
        assert client.post("/webhook", content=payload, headers={"Stripe-Signature": signature(payload)}).status_code == 409
        add_payment(path)
        assert client.post("/webhook", content=payload, headers={"Stripe-Signature": signature(payload)}).status_code == 200
    with client_for(path, settings(stripe_test_enabled=False)) as client:
        assert client.post("/webhook", content=payload, headers={"Stripe-Signature": signature(payload)}).status_code == 404


def test_unknown_event_and_unknown_session_are_safe(tmp_path):
    path = tmp_path / "test.sqlite3"
    assert process_test_event({"id": "evt_other", "type": "customer.created", "livemode": False}, path) == "ignored"
    with pytest.raises(StripeTestEventError):
        process_test_event(sample_event(), path)


@pytest.mark.parametrize("kind, expected", [
    ("checkout.session.async_payment_failed", "failed"),
    ("checkout.session.expired", "expired"),
])
def test_failure_and_expiry_status(tmp_path, kind, expected):
    path = tmp_path / "test.sqlite3"
    add_payment(path)
    assert process_test_event(sample_event(kind=kind, payment_status="unpaid"), path) == expected
    assert read_status(path) == expected


def test_previous_usd_session_remains_supported(tmp_path):
    path = tmp_path / "test.sqlite3"
    with _connect(path) as db:
        db.execute("INSERT INTO test_payments VALUES (?, ?, ?, ?, ?)",
                   (SESSION, REFERENCE, 500, "usd", "pending"))
    event = sample_event()
    event["data"]["object"]["amount_total"] = 500
    event["data"]["object"]["currency"] = "usd"
    assert process_test_event(event, path) == "paid"


def test_format_amount_displays_usd_cents():
    from scripts.stripe_test_status import format_amount
    assert format_amount(500, "usd") == "5.00 USD"
    assert format_amount(100000, "vnd") == "100000 VND"
