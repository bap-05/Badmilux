"""Sandbox account invitations, verified email changes and ownership transitions."""

import hmac
import secrets
from datetime import timedelta
from urllib.parse import urlencode

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, insert, select, update
from sqlalchemy.exc import IntegrityError

from app.api.v1.endpoints.account import Registration
from app.api.v1.endpoints.auth import (
    cfg,
    create_customer,
    current,
    database,
    digest,
    guard,
    now,
    passwords,
    require,
    throttle,
)
from app.api.v1.endpoints.team import ACTIVE, MANAGER, audit, ensure, member, revoke
from app.models.shop import appointments as jobs
from app.models.shop import otps, roles, users
from app.services.email import EmailDeliveryError, send_sandbox_message
from app.services.otp import (
    OtpCooldownError,
    configured_otp_secret,
    issue_otp,
    verify_batch,
)

router = APIRouter(prefix="/team", dependencies=[Depends(guard)])
owner = require("ADMIN")


def locked(db, uid):
    return db.execute(select(users).where(users.c.id == uid).with_for_update()).first()


def role_ids(db):
    return {
        r.ten_vai_tro: r.id
        for r in db.execute(select(roles).order_by(roles.c.id).with_for_update())
    }


def available(db, email):
    ensure(
        not db.scalar(select(users.c.id).where(users.c.email == email)),
        "Email đã được sử dụng.",
        409,
    )


def deliver(address, subject, body):
    try:
        send_sandbox_message(address, subject, body)
    except EmailDeliveryError:
        raise HTTPException(
            503, "Không gửi được thư đến Mailtrap Sandbox. Hãy thử lại sau."
        )


class Address(BaseModel):
    email: EmailStr


@router.post("/invite")
def invite(data: Address, user=Depends(owner), db=Depends(database)):
    uid = int(user["id"])
    throttle(("invite", uid), 5)
    email = str(data.email).lower()
    available(db, email)
    token = secrets.token_urlsafe(32)
    stamp = now()
    db.execute(
        insert(otps).values(
            nguoi_dung_id=uid,
            muc_dich="MOI_TAI_KHOAN",
            ma_otp_bam=digest(token + ":" + email),
            ngay_tao=stamp,
            het_han_luc=stamp + timedelta(hours=24),
            so_lan_thu=0,
        )
    )
    audit(db, uid, uid, "Tạo lời mời", email)
    db.commit()
    url = (
        cfg.frontend_url.rstrip("/")
        + "/dang-ky#"
        + urlencode(dict(invite=token, email=email))
    )
    deliver(
        email,
        "Badmilux · Lời mời tạo tài khoản",
        f"Tạo tài khoản khách hàng tại liên kết bên dưới. Liên kết dùng một lần trong 24 giờ.\n\n{url}",
    )
    return {"ok": True}


class Acceptance(Registration):
    invite: str = Field(min_length=40, max_length=64)


@router.post("/accept")
def accept(data: Acceptance, request: Request, db=Depends(database)):
    throttle(("accept", request.client.host), 10)
    email = data.email.lower()
    invitation = db.execute(
        select(otps)
        .where(
            otps.c.muc_dich == "MOI_TAI_KHOAN",
            otps.c.ma_otp_bam == digest(data.invite + ":" + email),
            otps.c.da_su_dung_luc.is_(None),
            otps.c.het_han_luc > now(),
        )
        .with_for_update()
    ).first()
    ensure(invitation, "Lời mời không còn hiệu lực.", 400)
    uid = invitation.nguoi_dung_id
    inviter = locked(db, uid)
    ensure(
        inviter.trang_thai == ACTIVE
        and inviter.vai_tro_id
        == db.scalar(select(roles.c.id).where(roles.c.ten_vai_tro == "ADMIN")),
        "Lời mời đã bị thu hồi.",
        400,
    )
    try:
        target = create_customer(db, email, data.name, passwords.hash(data.password))
        db.execute(
            update(otps).where(otps.c.id == invitation.id).values(da_su_dung_luc=now())
        )
        audit(db, uid, target, "Đã nhận lời mời", email)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email đã được sử dụng.")
    return {"ok": True}


def challenge(db, uid, purposes, context, codes):
    # Bind codes to this destination and action, even if a request is edited.
    key = hmac.digest(configured_otp_secret(), context.encode(), "sha256")
    if not codes:
        try:
            values = [issue_otp(db, uid, purpose, key) for purpose in purposes]
        except OtpCooldownError:
            raise HTTPException(429, "Vui lòng chờ 60 giây trước khi gửi lại.")
        db.commit()
        return values
    # Both codes must succeed together. Keep failed attempts, not partial consumption.
    if not verify_batch(db, uid, dict(zip(purposes, codes, strict=True)), key):
        db.commit()
        raise HTTPException(
            400, "Mã sai, đã dùng hoặc hết hạn. Kiểm tra lại trong Mailtrap."
        )


class EmailChange(Address):
    old: str = Field(default="", pattern=r"^([0-9]{6})?$")
    new: str = Field(default="", pattern=r"^([0-9]{6})?$")


@router.post("/email")
def change_email(data: EmailChange, user=Depends(member), db=Depends(database)):
    uid = int(user["id"])
    account = locked(db, uid)
    email = str(data.email).lower()
    ensure(bool(data.old) == bool(data.new), "Cần nhập cả hai mã.", 400)
    available(db, email)
    codes = challenge(
        db,
        uid,
        ["EMAIL_CU", "EMAIL_MOI"],
        account.email + ":" + email,
        [data.old, data.new] if data.old else [],
    )
    if codes:
        for addr, label, code in zip(
            [account.email, email], ["hiện tại", "mới"], codes
        ):
            deliver(
                addr,
                "Badmilux · Xác nhận email " + label,
                f"Đổi email sang {email}. Mã xác nhận email {label}: {code}. Hết hạn sau 5 phút.",
            )
        return {"sent": True}
    try:
        db.execute(
            update(users)
            .where(users.c.id == uid)
            .values(email=email, email_da_xac_minh=True)
        )
        # A password reset code issued to the old inbox must never work on the new one.
        db.execute(
            update(otps)
            .where(
                otps.c.nguoi_dung_id == uid,
                otps.c.muc_dich.in_(["QUEN_MAT_KHAU", "CHUYEN_ADMIN"]),
                otps.c.da_su_dung_luc.is_(None),
            )
            .values(da_su_dung_luc=now())
        )
        revoke(db, uid)
        audit(db, uid, uid, "Đổi email", account.ho_ten)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Email đã được sử dụng.")
    return {"ok": True}


class Transfer(BaseModel):
    otp: str = Field(default="", pattern=r"^([0-9]{6})?$")


@router.post("/transfer/{target}")
def transfer(
    target: int,
    data: Transfer,
    request: Request,
    user=Depends(owner),
    db=Depends(database),
):
    uid = int(user["id"])
    ids = role_ids(db)
    actor, recipient = locked(db, uid), locked(db, target)
    ensure(actor.vai_tro_id == ids["ADMIN"] and actor.trang_thai == ACTIVE)
    successor = db.execute(
        select(jobs)
        .where(
            jobs.c.loai_bo_nhiem == "KE_NHIEM",
            jobs.c.trang_thai == ACTIVE,
            jobs.c.nguoi_bo_nhiem_id == uid,
            jobs.c.nguoi_duoc_bo_nhiem_id == target,
        )
        .with_for_update()
    ).first()
    ensure(
        successor
        and recipient
        and recipient.trang_thai == ACTIVE
        and recipient.email_da_xac_minh
        and recipient.vai_tro_id in [ids["KHACH"], ids[MANAGER]],
        "Hãy chọn người kế nhiệm đã xác minh email.",
        409,
    )
    codes = challenge(
        db,
        uid,
        ["CHUYEN_ADMIN"],
        f"{actor.email}:{successor.id}:{target}",
        [data.otp] if data.otp else [],
    )
    if codes:
        deliver(
            actor.email,
            "Badmilux · Chuyển quyền Admin chính",
            f"Chuyển quyền cho {recipient.ho_ten} ({recipient.email}). Mã OTP: {codes[0]}. Hiệu lực 5 phút.",
        )
        return {"sent": True}
    db.execute(update(users).where(users.c.id == uid).values(vai_tro_id=ids["KHACH"]))
    db.execute(
        update(users).where(users.c.id == target).values(vai_tro_id=ids["ADMIN"])
    )
    db.execute(
        update(jobs).where(jobs.c.id == successor.id).values(trang_thai="DA_CHUYEN")
    )
    db.execute(
        update(jobs)
        .where(
            jobs.c.nguoi_duoc_bo_nhiem_id == target,
            jobs.c.loai_bo_nhiem == MANAGER,
            jobs.c.trang_thai == ACTIVE,
        )
        .values(trang_thai="THU_HOI")
    )
    # The outgoing account loses admin immediately. Only this session gets a brief exit choice.
    stamp = now()
    ticket = secrets.token_urlsafe(32)
    db.execute(
        insert(otps).values(
            nguoi_dung_id=uid,
            muc_dich="ROI_ADMIN",
            ma_otp_bam=digest(ticket),
            ngay_tao=stamp,
            het_han_luc=stamp + timedelta(seconds=30),
            so_lan_thu=0,
        )
    )
    db.execute(
        update(otps)
        .where(
            otps.c.nguoi_dung_id.in_([uid, target]),
            otps.c.muc_dich.in_(
                ["MOI_TAI_KHOAN", "EMAIL_CU", "EMAIL_MOI", "QUEN_MAT_KHAU"]
            ),
            otps.c.da_su_dung_luc.is_(None),
        )
        .values(da_su_dung_luc=stamp)
    )
    revoke(db, uid, request.cookies.get("refresh"))
    revoke(db, target)
    audit(db, uid, target, "Chuyển quyền Admin chính", recipient.ho_ten)
    db.commit()
    return {"ticket": ticket}


class Exit(BaseModel):
    ticket: str = Field(max_length=64)
    choice: str = Field(pattern="^(QUAN_LY|DA_XOA|KHACH)$")


@router.post("/exit")
def finish(data: Exit, user=Depends(current), db=Depends(database)):
    uid = int(user["id"])
    ids = role_ids(db)
    actor = locked(db, uid)
    ensure(actor.vai_tro_id == ids["KHACH"] and actor.trang_thai == ACTIVE)
    ticket = db.scalar(
        select(otps.c.id)
        .where(
            otps.c.nguoi_dung_id == uid,
            otps.c.muc_dich == "ROI_ADMIN",
            otps.c.ma_otp_bam == digest(data.ticket),
            otps.c.het_han_luc > now(),
            otps.c.da_su_dung_luc.is_(None),
        )
        .with_for_update()
    )
    ensure(ticket, "Đã hết thời gian lựa chọn.", 409)
    if data.choice == MANAGER:
        ensure(
            db.scalar(
                select(func.count())
                .select_from(users)
                .where(
                    users.c.vai_tro_id == ids[MANAGER], users.c.trang_thai != "DA_XOA"
                )
            )
            < 2,
            "Đã đủ 2 quản lý.",
            409,
        )
        db.execute(
            update(users).where(users.c.id == uid).values(vai_tro_id=ids[MANAGER])
        )
    elif data.choice == "DA_XOA":
        db.execute(update(users).where(users.c.id == uid).values(trang_thai="DA_XOA"))
    db.execute(update(otps).where(otps.c.id == ticket).values(da_su_dung_luc=now()))
    revoke(db, uid)
    audit(db, uid, uid, "Rời quyền Admin", data.choice)
    db.commit()
    return {"ok": True}
