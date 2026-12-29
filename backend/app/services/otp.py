"""One-time code primitives for account flows.

The caller owns the database transaction and sends the returned code privately.
Do not expose the code in API responses or logs.
"""

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import insert, select, update
from sqlalchemy.orm import Session

from app.models.shop import otps, users

PURPOSES = frozenset(
    {"DANG_KY", "QUEN_MAT_KHAU", "EMAIL_CU", "EMAIL_MOI", "CHUYEN_ADMIN"}
)
EXPIRY_MINUTES = 5
MAX_ATTEMPTS = 5
RESEND_SECONDS = 60


class OtpSettings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[2] / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )
    otp_secret: SecretStr = SecretStr("")


def configured_otp_secret(settings: OtpSettings | None = None) -> bytes:
    """Load the server-only key; never use an implicit or hard-coded default."""
    value = (settings or OtpSettings()).otp_secret.get_secret_value()
    try:
        secret = bytes.fromhex(value)
    except ValueError as exc:
        raise ValueError("OTP_SECRET must be a hexadecimal random key") from exc
    if len(secret) < 32:
        raise ValueError("OTP_SECRET must be at least 32 random bytes")
    return secret


class OtpCooldownError(Exception):
    pass


def _now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _digest(secret: bytes, user_id: int, purpose: str, otp: str) -> str:
    if len(secret) < 32:
        raise ValueError("OTP secret must contain at least 32 bytes")
    payload = f"{user_id}:{purpose}:{otp}".encode("ascii")
    return hmac.new(secret, payload, hashlib.sha256).hexdigest()


def issue_otp(session: Session, user_id: int, purpose: str, secret: bytes) -> str:
    """Create a code inside the caller's transaction, superseding earlier codes.

    The transaction must be committed before delivering the code. The caller must
    handle failed delivery and implement request-level abuse controls.
    """
    if purpose not in PURPOSES:
        raise ValueError("Unsupported OTP purpose")
    # Validate configuration before modifying records.
    _digest(secret, user_id, purpose, "000000")
    now = _now()
    # Lock the parent row to serialize concurrent issuance for the same account.
    user = session.execute(
        select(users.c.id).where(users.c.id == user_id).with_for_update()
    ).first()
    if user is None:
        raise ValueError("Unknown user")
    latest = session.execute(
        select(otps.c.ngay_tao)
        .where(otps.c.nguoi_dung_id == user_id, otps.c.muc_dich == purpose)
        .order_by(otps.c.ngay_tao.desc(), otps.c.id.desc())
        .limit(1)
        .with_for_update()
    ).scalar_one_or_none()
    if latest is not None and (now - latest).total_seconds() < RESEND_SECONDS:
        raise OtpCooldownError("Please wait before requesting another code")
    session.execute(
        update(otps)
        .where(
            otps.c.nguoi_dung_id == user_id,
            otps.c.muc_dich == purpose,
            otps.c.da_su_dung_luc.is_(None),
        )
        .values(da_su_dung_luc=now)
    )
    code = f"{secrets.randbelow(1_000_000):06d}"
    session.execute(
        insert(otps).values(
            nguoi_dung_id=user_id,
            muc_dich=purpose,
            ma_otp_bam=_digest(secret, user_id, purpose, code),
            ngay_tao=now,
            het_han_luc=now + timedelta(minutes=EXPIRY_MINUTES),
            so_lan_thu=0,
        )
    )
    return code


def verify_otp(
    session: Session, user_id: int, purpose: str, code: str, secret: bytes
) -> bool:
    return verify_batch(session, user_id, {purpose: code}, secret)


def verify_batch(
    session: Session, user_id: int, codes: dict[str, str], secret: bytes
) -> bool:
    if not codes:
        return False
    passed = [
        _check(session, user_id, purpose, code, secret)
        for purpose, code in codes.items()
    ]
    if not all(passed):
        return False
    session.execute(
        update(otps).where(otps.c.id.in_(passed)).values(da_su_dung_luc=_now())
    )
    return True


def _check(session, user_id, purpose, code, secret):
    """Return a matching row ID or increment failed attempts.

    Commit the caller's transaction even on a False result to retain attempts.
    A successful result is not itself a login or a password-reset authorization.
    """
    if purpose not in PURPOSES:
        raise ValueError("Unsupported OTP purpose")
    _digest(secret, user_id, purpose, "000000")
    now = _now()
    session.execute(
        select(users.c.id).where(users.c.id == user_id).with_for_update()
    ).first()
    row = (
        session.execute(
            select(otps)
            .where(
                otps.c.nguoi_dung_id == user_id,
                otps.c.muc_dich == purpose,
                otps.c.da_su_dung_luc.is_(None),
            )
            .order_by(otps.c.ngay_tao.desc(), otps.c.id.desc())
            .limit(1)
            .with_for_update()
        )
        .mappings()
        .first()
    )
    if row is None or row["het_han_luc"] <= now or row["so_lan_thu"] >= MAX_ATTEMPTS:
        return False
    valid_format = len(code) == 6 and code.isascii() and code.isdigit()
    valid = valid_format and hmac.compare_digest(
        row["ma_otp_bam"], _digest(secret, user_id, purpose, code)
    )
    if valid:
        return row["id"]
    session.execute(
        update(otps)
        .where(otps.c.id == row["id"])
        .values(so_lan_thu=row["so_lan_thu"] + 1)
    )
    return False
