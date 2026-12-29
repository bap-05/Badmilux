from unittest.mock import MagicMock, patch

import pytest

from scripts.test_mailtrap import MailSettings, send_test_email


def settings(**changes):
    values = {"mail_username": "test-user", "mail_password": "test-password"}
    values.update(changes)
    return MailSettings(_env_file=None, **values)


def test_sends_via_authenticated_sandbox():
    client = MagicMock()
    smtp = MagicMock()
    smtp.return_value.__enter__.return_value = client
    with patch("scripts.test_mailtrap.smtplib.SMTP", smtp):
        send_test_email(settings())
    smtp.assert_called_once_with("sandbox.smtp.mailtrap.io", 2525, timeout=15)
    client.starttls.assert_called_once()
    client.login.assert_called_once_with("test-user", "test-password")
    message = client.send_message.call_args.args[0]
    assert message["To"] == "khachhang@example.com"


def test_rejects_non_sandbox_host_before_connecting():
    with patch("scripts.test_mailtrap.smtplib.SMTP") as smtp:
        with pytest.raises(ValueError):
            send_test_email(settings(mail_host="smtp.example.com"))
    smtp.assert_not_called()
