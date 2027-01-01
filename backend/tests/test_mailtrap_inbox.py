from unittest.mock import patch

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.v1.endpoints.admin_email import router, inbox_settings
from app.api.v1.endpoints.auth import current
from app.services.mailtrap_inbox import MailtrapInboxError, MailtrapInboxSettings, list_messages, message_body


def settings():
    return MailtrapInboxSettings(_env_file=None, mailtrap_api_token="secret", mailtrap_account_id="12", mailtrap_inbox_id="34")


def test_message_metadata_and_credentials():
    response = httpx.Response(200, json=[{"id": 5, "subject": "OTP", "to_email": "a@example.test", "created_at": "2026-01-01", "body": "123456"}], request=httpx.Request("GET", "https://mailtrap.io"))
    with patch("app.services.mailtrap_inbox.httpx.get", return_value=response) as get:
        result = list_messages(settings())
    assert result == [{"id": "5", "subject": "OTP", "to": "a@example.test", "date": "2026-01-01"}]
    assert get.call_args.kwargs["headers"] == {"Api-Token": "secret"}


def test_missing_and_failed_configuration():
    with pytest.raises(MailtrapInboxError):
        list_messages(MailtrapInboxSettings(_env_file=None, mailtrap_api_token="", mailtrap_account_id="", mailtrap_inbox_id=""))
    with patch("app.services.mailtrap_inbox.httpx.get", side_effect=httpx.ConnectError("secret")):
        with pytest.raises(MailtrapInboxError) as error:
            list_messages(settings())
    assert "secret" not in str(error.value)


def test_admin_only():
    app = FastAPI()
    app.include_router(router, prefix="/admin/email")
    app.dependency_overrides[inbox_settings] = settings
    with TestClient(app) as client:
        app.dependency_overrides[current] = lambda: {"permission": "KHACH"}
        assert client.get("/admin/email").status_code == 403
        app.dependency_overrides[current] = lambda: {"permission": "ADMIN"}
        with patch("app.api.v1.endpoints.admin_email.list_messages", return_value=[]):
            assert client.get("/admin/email").json() == []
        with patch("app.api.v1.endpoints.admin_email.message_body", return_value="Xin chào"):
            response = client.get("/admin/email/5")
            assert response.json() == {"body": "Xin chào"}
            assert response.headers["cache-control"] == "no-store"
        app.dependency_overrides[current] = lambda: {"permission": "KHACH"}
        assert client.get("/admin/email/5").status_code == 403


def test_message_body_decodes_utf8():
    response = httpx.Response(200, content="Xin chào".encode("utf-8"), request=httpx.Request("GET", "https://mailtrap.io"))
    with patch("app.services.mailtrap_inbox.httpx.get", return_value=response):
        assert message_body(settings(), 5) == "Xin chào"
