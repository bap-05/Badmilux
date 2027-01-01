"""Read message metadata from one configured Mailtrap Email Sandbox."""
import httpx
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from app.services.email import BACKEND_DIR


class MailtrapInboxSettings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_file_encoding="utf-8", extra="ignore")
    mailtrap_api_token: SecretStr = SecretStr("")
    mailtrap_account_id: str = ""
    mailtrap_inbox_id: str = ""


class MailtrapInboxError(Exception):
    pass


def list_messages(settings: MailtrapInboxSettings):
    token = settings.mailtrap_api_token.get_secret_value().strip()
    if not token or not settings.mailtrap_account_id.isdigit() or not settings.mailtrap_inbox_id.isdigit():
        raise MailtrapInboxError("Chưa cấu hình API token, account ID và sandbox ID của Mailtrap.")
    url = f"https://mailtrap.io/api/accounts/{settings.mailtrap_account_id}/inboxes/{settings.mailtrap_inbox_id}/messages"
    try:
        response = httpx.get(url, headers={"Api-Token": token}, timeout=10, follow_redirects=False)
        response.raise_for_status()
        records = response.json()
        if not isinstance(records, list):
            raise ValueError("Unexpected response")
        return [{"id": str(row["id"]), "subject": row.get("subject") or "(Không có tiêu đề)",
                 "to": row.get("to_email") or "", "date": row.get("created_at") or ""}
                for row in records]
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        raise MailtrapInboxError("Không thể tải email từ Mailtrap. Kiểm tra cấu hình và thử lại.") from exc


def message_body(settings: MailtrapInboxSettings, message_id: int):
    token = settings.mailtrap_api_token.get_secret_value().strip()
    if not token or not settings.mailtrap_account_id.isdigit() or not settings.mailtrap_inbox_id.isdigit():
        raise MailtrapInboxError("Chưa cấu hình Mailtrap Sandbox.")
    url = f"https://mailtrap.io/api/accounts/{settings.mailtrap_account_id}/inboxes/{settings.mailtrap_inbox_id}/messages/{message_id}/body.txt"
    try:
        response = httpx.get(url, headers={"Api-Token": token}, timeout=10, follow_redirects=False)
        response.raise_for_status()
        return response.content.decode("utf-8", errors="replace")
    except httpx.HTTPError as exc:
        raise MailtrapInboxError("Không thể tải nội dung email từ Mailtrap.") from exc
