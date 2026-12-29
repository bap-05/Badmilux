"""Transactional email delivery through Mailtrap Email Sandbox.

These functions send messages only. OTP creation, expiry and verification belong
in the authentication service; order state changes belong in the order service.
Calls are synchronous: run them in a worker or thread from asynchronous handlers.
"""
from dataclasses import dataclass
from decimal import Decimal
from email.message import EmailMessage
from pathlib import Path
import smtplib
import ssl

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

SANDBOX_HOST = "sandbox.smtp.mailtrap.io"
BACKEND_DIR = Path(__file__).resolve().parents[2]


class EmailSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )
    mail_host: str = SANDBOX_HOST
    mail_port: int = 2525
    mail_username: str = ""
    mail_password: SecretStr = SecretStr("")
    mail_from: str = "no-reply@badmilux.example"


class EmailDeliveryError(Exception):
    """Mail configuration or delivery failed; no SMTP credentials are exposed."""


@dataclass(frozen=True)
class OrderEmailDetails:
    order_code: str
    customer_name: str
    status: str
    total_vnd: Decimal


def _send(recipient: str, subject: str, body: str, settings: EmailSettings) -> None:
    if settings.mail_host.strip().lower() != SANDBOX_HOST:
        raise EmailDeliveryError("Only Mailtrap Email Sandbox is supported.")
    if not settings.mail_username.strip() or not settings.mail_password.get_secret_value().strip():
        raise EmailDeliveryError("Mailtrap SMTP credentials are missing.")
    if not recipient.strip() or "\n" in recipient or "\r" in recipient:
        raise ValueError("A valid recipient is required.")
    message = EmailMessage()
    message["From"] = settings.mail_from
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body)
    try:
        with smtplib.SMTP(settings.mail_host, settings.mail_port, timeout=15) as smtp:
            smtp.ehlo()
            smtp.starttls(context=ssl.create_default_context())
            smtp.ehlo()
            smtp.login(settings.mail_username, settings.mail_password.get_secret_value())
            smtp.send_message(message)
    except (OSError, smtplib.SMTPException) as exc:
        raise EmailDeliveryError("Unable to send email through Mailtrap Sandbox.") from exc


def send_otp_email(recipient: str, otp: str, expiry_minutes: int, *, settings: EmailSettings | None = None) -> None:
    """Send an OTP supplied by the authentication service, without storing it."""
    if not otp or "\n" in otp or "\r" in otp or expiry_minutes <= 0:
        raise ValueError("OTP and positive expiry time are required.")
    body = (
        f"Xin chào,\n\nMã xác thực Badmilux của bạn là: {otp}\n"
        f"Mã có hiệu lực trong {expiry_minutes} phút. Vui lòng không chia sẻ mã này.\n\n"
        "Nếu bạn không yêu cầu mã, hãy bỏ qua email này.\n\nBadmilux"
    )
    _send(recipient, "Badmilux - Mã xác thực của bạn", body, settings or EmailSettings())


def send_order_notification(recipient: str, order: OrderEmailDetails, *, settings: EmailSettings | None = None) -> None:
    """Send the order status supplied by the order service."""
    if not order.order_code.strip() or not order.customer_name.strip() or not order.status.strip() or order.total_vnd < 0:
        raise ValueError("Valid order details are required.")
    total = f"{order.total_vnd:,.0f}".replace(",", ".")
    body = (
        f"Xin chào {order.customer_name},\n\n"
        f"Đơn hàng: {order.order_code}\nTrạng thái: {order.status}\n"
        f"Tổng tiền: {total} VND\n\nCảm ơn bạn đã lựa chọn Badmilux.\n\nBadmilux"
    )
    _send(recipient, "Badmilux - Thông báo đơn hàng", body, settings or EmailSettings())


def send_sandbox_message(address: str, subject: str, body: str) -> None:
    _send(address, subject, body, EmailSettings())
