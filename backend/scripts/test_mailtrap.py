"""Send one test message to Mailtrap Email Sandbox, never to a real mailbox."""
import smtplib
import ssl
from email.message import EmailMessage
from pathlib import Path

from pydantic import SecretStr, ValidationError
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
SANDBOX_HOST = "sandbox.smtp.mailtrap.io"


class MailSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore"
    )
    mail_host: str = SANDBOX_HOST
    mail_port: int = 2525
    mail_username: str
    mail_password: SecretStr
    mail_from: str = "no-reply@badmilux.example"


def send_test_email(settings: MailSettings) -> None:
    if settings.mail_host.strip().lower() != SANDBOX_HOST:
        raise ValueError("Chi duoc gui thu toi Mailtrap Email Sandbox.")
    if not settings.mail_username.strip() or not settings.mail_password.get_secret_value().strip():
        raise ValueError("Thieu tai khoan hoac mat khau SMTP.")
    message = EmailMessage()
    message["Subject"] = "Badmilux - Kiem tra gui email"
    message["From"] = settings.mail_from
    message["To"] = "khachhang@example.com"
    message.set_content(
        "Xin chao,\n\nDay la email kiem tra Mailtrap cua Badmilux.\n"
        "Ban chi nhan duoc thu nay trong Email Sandbox.\n\nBadmilux - Elevate Your Game\n"
    )
    with smtplib.SMTP(settings.mail_host, settings.mail_port, timeout=15) as smtp:
        smtp.ehlo()
        smtp.starttls(context=ssl.create_default_context())
        smtp.ehlo()
        smtp.login(settings.mail_username, settings.mail_password.get_secret_value())
        smtp.send_message(message)


def main() -> int:
    try:
        send_test_email(MailSettings())
    except ValidationError:
        print("Thieu cau hinh MAIL_USERNAME hoac MAIL_PASSWORD trong backend/.env.")
        return 1
    except ValueError as exc:
        print(str(exc))
        return 1
    except smtplib.SMTPAuthenticationError:
        print("Dang nhap SMTP that bai. Kiem tra thong tin SMTP cua Mailtrap Sandbox.")
        return 1
    except (OSError, smtplib.SMTPException):
        print("Khong gui duoc thu. Kiem tra ket noi va cau hinh Mailtrap Sandbox.")
        return 1
    print("Da gui thu kiem tra. Mo Mailtrap Email Sandbox de xem thu.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
