"""Email registration and login. Mailtrap Sandbox captures verification email."""
from datetime import timedelta
import hashlib
import logging
import re

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import insert, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.dependencies.database import get_db
from app.models.shop import roles, sessions, users
from app.services.account import check_password, hash_password, identity_for_token, new_session, now
from app.services.email import EmailDeliveryError, send_otp_email
from app.services.otp import configured_otp_secret, issue_otp, verify_otp

router = APIRouter()
email_router = APIRouter()
COOKIE = "badmilux_session"


class EmailBody(BaseModel):
    email: str = Field(min_length=3, max_length=254)

    @field_validator("email")
    @classmethod
    def valid_email(cls, value: str) -> str:
        value = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Invalid email")
        return value


class Registration(EmailBody):
    name: str = Field(min_length=1, max_length=150)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def valid_registration_password(cls, value: str) -> str:
        import unicodedata

        if not any(unicodedata.category(char) == "Lu" for char in value):
            raise ValueError("Password must contain an uppercase letter")
        if not any(unicodedata.category(char) == "Ll" for char in value):
            raise ValueError("Password must contain a lowercase letter")
        if not any(unicodedata.category(char).startswith(("P", "S")) for char in value):
            raise ValueError("Password must contain a special character")
        return value

    @field_validator("name")
    @classmethod
    def nonempty_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name required")
        return value


class Login(EmailBody):
    password: str = Field(min_length=1, max_length=128)


class Verification(EmailBody):
    otp: str = Field(pattern=r"^[0-9]{6}$")


def _identity(row):
    return {"id": str(row["id"]), "name": row["ho_ten"], "email": row["email"],
            "role": "admin" if row["ten_vai_tro"] == "ADMIN" else "customer"}


@email_router.post("/register", status_code=202)
def register(body: Registration, db: Session = Depends(get_db)):
    role = db.execute(select(roles.c.id).where(roles.c.ten_vai_tro == "KHACH")).scalar_one_or_none()
    if role is None:
        raise HTTPException(503, "Customer role is not configured")
    secret = configured_otp_secret()
    try:
        result = db.execute(insert(users).values(
            vai_tro_id=role, ho_ten=body.name, email=body.email,
            mat_khau_bam=hash_password(body.password), trang_thai="HOAT_DONG",
            email_da_xac_minh=False,
        ))
        user_id = result.inserted_primary_key[0]
        code = issue_otp(db, user_id, "DANG_KY", secret)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email already registered")
    try:
        send_otp_email(body.email, code, 5)
    except EmailDeliveryError:
        raise HTTPException(503, "Unable to send verification email")
    return {"detail": "Verification email sent"}


@email_router.post("/verify-registration")
def verify_registration(body: Verification, db: Session = Depends(get_db)):
    user = db.execute(select(users.c.id, users.c.email_da_xac_minh).where(
        users.c.email == body.email, users.c.trang_thai == "HOAT_DONG"
    )).mappings().first()
    if not user or user["email_da_xac_minh"]:
        raise HTTPException(400, "Invalid or expired code")
    valid = verify_otp(db, user["id"], "DANG_KY", body.otp, configured_otp_secret())
    if not valid:
        db.commit()
        raise HTTPException(400, "Invalid or expired code")
    db.execute(update(users).where(users.c.id == user["id"]).values(email_da_xac_minh=True))
    db.commit()
    return {"detail": "Email verified"}


@router.post("/login")
def login(body: Login, response: Response, db: Session = Depends(get_db)):
    row = db.execute(select(users, roles.c.ten_vai_tro).join(
        roles, users.c.vai_tro_id == roles.c.id).where(users.c.email == body.email
    ).with_for_update()).mappings().first()
    current = now()
    if row is None:
        # Perform comparable work for unknown emails.
        hash_password(body.password)
        raise HTTPException(401, "Invalid email or password")
    if row["khoa_dang_nhap_den"] and row["khoa_dang_nhap_den"] > current:
        raise HTTPException(429, "Please try again later")
    if not check_password(body.password, row["mat_khau_bam"]):
        failures = row["so_lan_dang_nhap_sai"] + 1
        db.execute(update(users).where(users.c.id == row["id"]).values(
            so_lan_dang_nhap_sai=0 if failures >= 5 else failures,
            khoa_dang_nhap_den=current + timedelta(minutes=15) if failures >= 5 else None,
        ))
        db.commit()
        raise HTTPException(401, "Invalid email or password")
    if row["trang_thai"] != "HOAT_DONG" or not row["email_da_xac_minh"]:
        raise HTTPException(403, "Account unavailable or email not verified")
    db.execute(update(users).where(users.c.id == row["id"]).values(
        so_lan_dang_nhap_sai=0, khoa_dang_nhap_den=None))
    token = new_session(db, row["id"])
    db.commit()
    response.set_cookie(COOKIE, token, httponly=True, secure=settings.auth_cookie_secure,
                        samesite="lax", max_age=7 * 24 * 3600, path="/")
    return _identity(row)


@router.get("/me")
def me(request: Request, db: Session = Depends(get_db)):
    row = identity_for_token(db, request.cookies.get(COOKIE, ""))
    if row is None:
        raise HTTPException(401, "Not signed in")
    return _identity(row)


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    token = request.cookies.get(COOKIE, "")
    if token and len(token) <= 128 and token.isascii():
        digest = hashlib.sha256(token.encode("ascii")).hexdigest()
        db.execute(update(sessions).where(sessions.c.ma_phien_bam == digest,
            sessions.c.thu_hoi_luc.is_(None)).values(thu_hoi_luc=now()))
        db.commit()
    response.delete_cookie(COOKIE, path="/", secure=settings.auth_cookie_secure,
                           httponly=True, samesite="lax")
    return {"detail": "Signed out"}


@email_router.post("/resend-registration", status_code=202)
def resend_registration(body: EmailBody, db: Session = Depends(get_db)):
    from app.services.otp import OtpCooldownError
    row = db.execute(select(users.c.id, users.c.email_da_xac_minh).where(
        users.c.email == body.email, users.c.trang_thai == "HOAT_DONG"
    )).mappings().first()
    if row is None or row["email_da_xac_minh"]:
        return {"detail": "If eligible, a verification email will be sent"}
    try:
        code = issue_otp(db, row["id"], "DANG_KY", configured_otp_secret())
        db.commit()
    except OtpCooldownError:
        db.rollback()
        raise HTTPException(429, "Please wait before requesting another code")
    try:
        send_otp_email(body.email, code, 5)
    except EmailDeliveryError:
        raise HTTPException(503, "Unable to send verification email")
    return {"detail": "If eligible, a verification email will be sent"}


class PasswordReset(Verification):
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def valid_password(cls, value: str) -> str:
        return Registration.valid_registration_password(value)


@email_router.post("/forgot-password", status_code=202)
def forgot_password(body: EmailBody, db: Session = Depends(get_db)):
    """Return the same response whether or not the address is eligible."""
    from app.services.otp import OtpCooldownError

    reply = {"detail": "If eligible, a verification email will be sent"}
    user = db.execute(select(users.c.id).where(
        users.c.email == body.email,
        users.c.trang_thai == "HOAT_DONG",
        users.c.email_da_xac_minh.is_(True),
    )).scalar_one_or_none()
    if user is None:
        return reply
    try:
        code = issue_otp(db, user, "QUEN_MAT_KHAU", configured_otp_secret())
        db.commit()
    except OtpCooldownError:
        db.rollback()
        return reply
    try:
        send_otp_email(body.email, code, 5)
    except EmailDeliveryError:
        # Log no recipient, OTP or SMTP error details.
        logging.getLogger(__name__).warning("Password reset email delivery failed")
    return reply


@email_router.post("/reset-password")
def reset_password(body: PasswordReset, db: Session = Depends(get_db)):
    user = db.execute(select(users.c.id).where(
        users.c.email == body.email,
        users.c.trang_thai == "HOAT_DONG",
        users.c.email_da_xac_minh.is_(True),
    ).with_for_update()).scalar_one_or_none()
    if user is None:
        raise HTTPException(400, "Invalid or expired code")
    valid = verify_otp(db, user, "QUEN_MAT_KHAU", body.otp, configured_otp_secret())
    if not valid:
        db.commit()  # Persist failed-attempt count.
        raise HTTPException(400, "Invalid or expired code")
    timestamp = now()
    db.execute(update(users).where(users.c.id == user).values(
        mat_khau_bam=hash_password(body.password),
        so_lan_dang_nhap_sai=0,
        khoa_dang_nhap_den=None,
        ngay_cap_nhat=timestamp,
    ))
    db.execute(update(sessions).where(
        sessions.c.nguoi_dung_id == user, sessions.c.thu_hoi_luc.is_(None),
    ).values(thu_hoi_luc=timestamp))
    db.commit()
    return {"detail": "Password updated"}

# Standalone compatibility for the email service tests. Production mounts email_router only.
router.include_router(email_router)
