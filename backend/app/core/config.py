from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    auth_cookie_secure: bool = False
    app_name: str = "SmashMate API"
    database_url: str
    cloudinary_cloud_name: str = ""
    cloudinary_api_key: str = ""
    cloudinary_api_secret: str = ""
    gemini_api_key: str = ""
    rag_gemini_model: str = "gemini-3.5-flash-lite"
    jwt_secret: str = ""
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = ""
    facebook_app_id: str = ""
    facebook_app_secret: str = ""
    facebook_redirect_uri: str = ""
    frontend_url: str = "http://localhost:5173"
    cors_origins: list[str] = ["http://localhost:5173"]

    @field_validator("database_url")
    @classmethod
    def resolve_aiven_ca(cls, value: str) -> str:
        # The same .env is used with Docker's bind mount and native development.
        mounted = "/run/certs/aiven-ca.pem"
        if "ssl_ca" not in value or Path(mounted).is_file():
            return value
        url = make_url(value)
        if url.query.get("ssl_ca") != mounted:
            return value
        local = Path(__file__).resolve().parents[2] / "certs" / "aiven-ca.pem"
        return url.update_query_dict({"ssl_ca": local.as_posix()}).render_as_string(hide_password=False)


settings = Settings()
