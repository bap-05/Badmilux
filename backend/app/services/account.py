"""Email/password account operations; callers manage transactions."""
import base64
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets

from sqlalchemy import insert, select, update
from sqlalchemy.orm import Session

from app.models.shop import roles, sessions, users

ITERATIONS = 600_000
SESSION_DAYS = 7


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    hashed = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, ITERATIONS)
    return "pbkdf2_sha256$%d$%s$%s" % (
        ITERATIONS, base64.b64encode(salt).decode(), base64.b64encode(hashed).decode())


def check_password(password: str, encoded: str | None) -> bool:
    try:
        scheme, rounds, salt, digest = (encoded or "").split("$")
        rounds_int = int(rounds)
        if scheme != "pbkdf2_sha256" or not 100_000 <= rounds_int <= 2_000_000:
            return False
        expected = base64.b64decode(digest, validate=True)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"),
                                     base64.b64decode(salt, validate=True), rounds_int)
        return hmac.compare_digest(actual, expected)
    except (ValueError, TypeError):
        return False


def new_session(session: Session, user_id: int) -> str:
    token = secrets.token_urlsafe(32)
    session.execute(insert(sessions).values(
        nguoi_dung_id=user_id, ma_phien_bam=hashlib.sha256(token.encode("ascii")).hexdigest(),
        ngay_tao=now(), het_han_luc=now() + timedelta(days=SESSION_DAYS),
    ))
    return token


def identity_for_token(session: Session, token: str):
    if not token or len(token) > 128 or not token.isascii():
        return None
    digest = hashlib.sha256(token.encode("ascii")).hexdigest()
    return session.execute(
        select(users.c.id, users.c.ho_ten, users.c.email, roles.c.ten_vai_tro)
        .join(sessions, sessions.c.nguoi_dung_id == users.c.id)
        .join(roles, users.c.vai_tro_id == roles.c.id)
        .where(sessions.c.ma_phien_bam == digest, sessions.c.thu_hoi_luc.is_(None),
               sessions.c.het_han_luc > now(), users.c.trang_thai == "HOAT_DONG",
               users.c.email_da_xac_minh.is_(True))
    ).mappings().first()
