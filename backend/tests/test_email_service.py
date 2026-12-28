from decimal import Decimal
from unittest.mock import MagicMock, patch
import smtplib

import pytest

from app.services.email import EmailDeliveryError, EmailSettings, OrderEmailDetails, send_order_notification, send_otp_email


def settings(**overrides):
    return EmailSettings(_env_file=None, mail_username="user", mail_password="password", **overrides)


def test_otp_is_sent_with_tls_and_expected_content():
    client = MagicMock()
    with patch("app.services.email.smtplib.SMTP") as smtp:
        smtp.return_value.__enter__.return_value = client
        send_otp_email("test@example.com", "123456", 5, settings=settings())
    client.starttls.assert_called_once()
    client.login.assert_called_once_with("user", "password")
    message = client.send_message.call_args.args[0]
    assert message["To"] == "test@example.com"
    assert "123456" in message.get_content()
    assert "5 phút" in message.get_content()


def test_order_notification_contains_order_details():
    client = MagicMock()
    with patch("app.services.email.smtplib.SMTP") as smtp:
        smtp.return_value.__enter__.return_value = client
        send_order_notification("test@example.com", OrderEmailDetails("DH001", "An", "Đã xác nhận", Decimal("1250000")), settings=settings())
    body = client.send_message.call_args.args[0].get_content()
    assert "DH001" in body and "Đã xác nhận" in body and "1.250.000 VND" in body


def test_non_sandbox_host_is_rejected():
    with patch("app.services.email.smtplib.SMTP") as smtp:
        with pytest.raises(EmailDeliveryError):
            send_otp_email("test@example.com", "123456", 5, settings=settings(mail_host="smtp.example.com"))
    smtp.assert_not_called()


def test_smtp_failure_is_reported_without_credentials():
    with patch("app.services.email.smtplib.SMTP", side_effect=smtplib.SMTPException("sensitive server response")):
        with pytest.raises(EmailDeliveryError) as error:
            send_otp_email("test@example.com", "123456", 5, settings=settings())
    assert "sensitive" not in str(error.value)


def test_invalid_otp_does_not_connect():
    with patch("app.services.email.smtplib.SMTP") as smtp:
        with pytest.raises(ValueError):
            send_otp_email("test@example.com", "", 5, settings=settings())
    smtp.assert_not_called()
