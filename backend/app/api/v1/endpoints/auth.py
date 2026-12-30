from collections import deque
from threading import Lock
from time import monotonic
import base64
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError
from fastapi import APIRouter, Depends, HTTPException, Request, Response, Query
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, EmailStr, Field, TypeAdapter
from sqlalchemy import select, update, insert, text
from sqlalchemy.exc import IntegrityError

from app.core.config import settings as cfg
from app.db.session import SessionLocal
from app.models.shop import users, roles, identities, sessions

passwords = PasswordHasher()
dummy = passwords.hash(secrets.token_hex(32))
staff = {
    "ADMIN": "Admin chính",
    "QUAN_LY": "Quản lý",
    "ADMIN_TAM_THOI": "Admin tạm thời",
}


attempts = {}
attempt_lock = Lock()


def throttle(key, limit):
    with attempt_lock:
        current_time = monotonic()
        if len(attempts) > 4096:
            for item in list(attempts):
                if attempts[item][-1] < current_time - 60:
                    del attempts[item]
        queue = attempts.setdefault(key, deque())
        while queue and queue[0] < current_time - 60:
            queue.popleft()
        if len(queue) >= limit:
            raise HTTPException(429, "Quá nhiều lần thử. Hãy chờ một phút.")
        queue.append(current_time)


def guard(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    if len(cfg.jwt_secret) < 32:
        raise HTTPException(503, "Thiếu khóa JWT trên máy chủ.")
    if (
        request.method in {"POST", "PATCH", "PUT", "DELETE"}
        and request.headers.get("origin") not in cfg.cors_origins
    ):
        raise HTTPException(403, "Nguồn yêu cầu không hợp lệ.")


router = APIRouter(dependencies=[Depends(guard)])


def database():
    with SessionLocal() as db:
        yield db


def now():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def cookie(response, name, value, seconds):
    response.headers["Cache-Control"] = "no-store"
    response.set_cookie(
        name,
        value,
        max_age=seconds,
        httponly=True,
        secure=cfg.frontend_url.startswith("https://"),
        samesite="lax",
        path="/api/v1",
    )


def verify(encoded, password):
    try:
        if encoded.startswith("pbkdf2_sha256$"):
            _, rounds, salt, expected = encoded.split("$")
            for raw in (
                base64.urlsafe_b64decode(salt),
                salt.encode(),
            ):
                result = hashlib.pbkdf2_hmac(
                    "sha256", password.encode(), raw, int(rounds)
                )
                if hmac.compare_digest(result, base64.urlsafe_b64decode(expected)):
                    return True
            return False
        return passwords.verify(encoded, password)
    except (ValueError, VerificationError, InvalidHashError):
        return False


def identity(db, uid):
    row = db.execute(
        select(users, roles.c.ten_vai_tro).join(roles).where(users.c.id == uid)
    ).first()
    if not row or row.trang_thai != "HOAT_DONG":
        raise HTTPException(401, "Tài khoản không khả dụng.")
    role = row.ten_vai_tro
    if role == "ADMIN_TAM_THOI" and not db.scalar(
        text("""
        SELECT 1 FROM bo_nhiem WHERE nguoi_duoc_bo_nhiem_id=:uid AND vai_tro_id=:rid
        AND trang_thai='HOAT_DONG' AND thoi_gian_bat_dau<=UTC_TIMESTAMP()
        AND thoi_gian_ket_thuc>UTC_TIMESTAMP() LIMIT 1"""),
        {"uid": uid, "rid": row.vai_tro_id},
    ):
        role = "KHACH"
    if role in ("KHACH", "QUAN_LY") and db.scalar(
        text("""
        SELECT 1 FROM bo_nhiem WHERE nguoi_duoc_bo_nhiem_id=:uid
        AND loai_bo_nhiem='ADMIN_TAM_THOI' AND trang_thai='HOAT_DONG'
        AND thoi_gian_bat_dau<=UTC_TIMESTAMP() AND thoi_gian_ket_thuc>UTC_TIMESTAMP() LIMIT 1"""),
        {"uid": uid},
    ):
        role = "ADMIN_TAM_THOI"
    return dict(
        id=str(uid),
        email=row.email,
        name=row.ho_ten,
        avatar=row.anh_dai_dien,
        role="admin" if role in staff else "customer",
        permission=role,
        label=staff.get(role, "Khách hàng"),
    )


def issue(db, response, uid, sid=None, expires=None):
    user = identity(db, uid)
    token = secrets.token_urlsafe(48)
    start = now()
    if sid is None:
        expires = start + timedelta(days=7)
        sid = db.execute(
            insert(sessions).values(
                nguoi_dung_id=uid,
                ma_phien_bam=digest(token),
                ngay_tao=start,
                het_han_luc=expires,
            )
        ).lastrowid
    else:
        db.execute(
            update(sessions)
            .where(sessions.c.id == sid)
            .values(ma_phien_bam=digest(token))
        )
    access = jwt.encode(
        dict(
            sub=str(uid),
            sid=sid,
            exp=datetime.now(timezone.utc) + timedelta(minutes=15),
            iss="badmilux",
            aud="web",
            jti=secrets.token_hex(16),
        ),
        cfg.jwt_secret,
        algorithm="HS256",
    )
    db.commit()
    cookie(response, "access", access, 900)
    cookie(response, "refresh", token, int((expires - start).total_seconds()))
    return {"identity": user}


def active():
    return select(sessions).where(
        sessions.c.thu_hoi_luc.is_(None), sessions.c.het_han_luc > now()
    )


def current(request: Request, db=Depends(database), _=Depends(guard)):
    return session_identity(db, request.cookies.get("access", ""))


def session_identity(db, access):
    try:
        claims = jwt.decode(
            access,
            cfg.jwt_secret,
            algorithms=["HS256"],
            issuer="badmilux",
            audience="web",
            options={"require": ["exp", "sub", "sid"]},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Phiên đã hết hạn.")
    row = db.execute(
        active().where(
            sessions.c.id == claims["sid"], sessions.c.nguoi_dung_id == claims["sub"]
        )
    ).first()
    if not row:
        raise HTTPException(401, "Phiên không còn hiệu lực.")
    return identity(db, row.nguoi_dung_id)


def require(*allowed):
    def check(user=Depends(current)):
        if user["permission"] not in allowed:
            raise HTTPException(403, "Không đủ quyền.")
        return user

    return check


@router.get("/session")
def session_info(request: Request, db=Depends(database)):
    if not request.cookies.get("access") and not request.cookies.get("refresh"):
        return {"identity": None}
    return {"identity": current(request, db)}


@router.get("/me")
def me(user=Depends(current)):
    return {"identity": user}


@router.get("/staff")
def workspace(user=Depends(require(*staff))):
    return {"identity": user}


@router.get("/accounts")
def accounts(page: int = Query(1, ge=1), db=Depends(database), user=Depends(require("ADMIN"))):
    rows = db.execute(
        select(
            users.c.id,
            users.c.ho_ten,
            users.c.email,
            users.c.trang_thai,
            roles.c.ten_vai_tro,
        ).join(roles).order_by(users.c.id).limit(10).offset((page - 1) * 10)
    )
    return [
        dict(
            id=str(r.id),
            name=r.ho_ten,
            email=r.email,
            status=r.trang_thai,
            role=staff.get(r.ten_vai_tro, "Khách hàng"),
        )
        for r in rows
    ]


class Login(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=256)


def create_customer(db, email, name, encoded=None, avatar=None):
    if len(email) > 254:
        raise HTTPException(400, "Email quá dài.")
    rid = db.scalar(select(roles.c.id).where(roles.c.ten_vai_tro == "KHACH"))
    if not rid or not name.strip():
        raise HTTPException(400, "Không thể tạo tài khoản. Kiểm tra họ tên và vai trò.")
    return db.execute(
        insert(users).values(
            ho_ten=name.strip()[:150],
            email=email.lower(),
            email_da_xac_minh=True,
            vai_tro_id=rid,
            mat_khau_bam=encoded,
            anh_dai_dien=avatar,
        )
    ).lastrowid


@router.post("/login")
def login(data: Login, request: Request, response: Response, db=Depends(database)):
    throttle(("ip", request.client.host), 60)
    throttle(("email", digest(data.email.lower())), 8)
    row = db.execute(select(users).where(users.c.email == data.email.lower()).with_for_update()).first()
    if row and row.khoa_dang_nhap_den and row.khoa_dang_nhap_den > now():
        raise HTTPException(429, "Tài khoản tạm khóa đăng nhập 15 phút do nhập sai mật khẩu.")
    ok = verify(row.mat_khau_bam if row and row.mat_khau_bam else dummy, data.password)
    if not ok or not row:
        if row and row.mat_khau_bam:
            count = row.so_lan_dang_nhap_sai + 1
            db.execute(update(users).where(users.c.id == row.id).values(
                so_lan_dang_nhap_sai=count if count < 5 else 0,
                khoa_dang_nhap_den=now()+timedelta(minutes=15) if count >= 5 else None))
            db.commit()
        raise HTTPException(401, "Email hoặc mật khẩu không đúng.")
    if not row.email_da_xac_minh:
        raise HTTPException(403, "Hãy xác minh email trước khi đăng nhập.")
    db.execute(update(users).where(users.c.id == row.id).values(so_lan_dang_nhap_sai=0, khoa_dang_nhap_den=None))
    return issue(db, response, row.id)


@router.post("/refresh")
def refresh(request: Request, response: Response, db=Depends(database)):
    row = db.execute(
        active()
        .where(sessions.c.ma_phien_bam == digest(request.cookies.get("refresh", "")))
        .with_for_update()
    ).first()
    if not row:
        raise HTTPException(401, "Vui lòng đăng nhập lại.")
    return issue(db, response, row.nguoi_dung_id, row.id, row.het_han_luc)


@router.post("/logout")
def logout(request: Request, response: Response, db=Depends(database)):
    db.execute(
        update(sessions)
        .where(
            sessions.c.ma_phien_bam == digest(request.cookies.get("refresh", "")),
            sessions.c.thu_hoi_luc.is_(None),
        )
        .values(thu_hoi_luc=now())
    )
    db.commit()
    for key in ("access", "refresh", "oauth"):
        cookie(response, key, "", 0)
    return {"ok": True}


@router.post("/logout-all")
def logout_all(
    request: Request, response: Response, user=Depends(current), db=Depends(database)
):
    db.execute(
        update(sessions)
        .where(sessions.c.nguoi_dung_id == user["id"], sessions.c.thu_hoi_luc.is_(None))
        .values(thu_hoi_luc=now())
    )
    return logout(request, response, db)


def provider_config(provider):
    if provider == "google":
        return (
            cfg.google_client_id,
            cfg.google_client_secret,
            cfg.google_redirect_uri,
            "https://accounts.google.com/o/oauth2/v2/auth",
            "openid email profile",
        )
    if provider == "facebook":
        return (
            cfg.facebook_app_id,
            cfg.facebook_app_secret,
            cfg.facebook_redirect_uri,
            "https://www.facebook.com/v23.0/dialog/oauth",
            "public_profile,email",
        )
    raise HTTPException(404)


@router.get("/{provider}/start")
def start(provider: str):
    cid, secret, uri, url, scope = provider_config(provider)
    if not cid or not secret or not uri:
        raise HTTPException(503, "Chưa cấu hình đăng nhập.")
    state = secrets.token_urlsafe(32)
    response = RedirectResponse(
        url
        + "?"
        + urlencode(
            dict(
                client_id=cid,
                redirect_uri=uri,
                response_type="code",
                scope=scope,
                state=state,
            )
        )
    )
    cookie(response, "oauth", provider + "." + state, 600)
    return response


def exchange(provider, code):
    cid, secret, uri, _, _ = provider_config(provider)
    google = provider == "google"
    graph = "https://graph.facebook.com/v23.0"
    with httpx.Client(timeout=10) as client:
        token = (
            client.post(
                "https://oauth2.googleapis.com/token"
                if google
                else graph + "/oauth/access_token",
                data=dict(
                    code=code,
                    client_id=cid,
                    client_secret=secret,
                    redirect_uri=uri,
                    grant_type="authorization_code",
                ),
            )
            .raise_for_status()
            .json()["access_token"]
        )
        info = (
            client.get(
                "https://openidconnect.googleapis.com/v1/userinfo"
                if google
                else graph + "/me?fields=id,name,email,picture",
                headers={"Authorization": "Bearer " + token},
            )
            .raise_for_status()
            .json()
        )
    if google and info.get("email_verified") is not True:
        raise ValueError()
    return str(info["sub" if google else "id"]), info


@router.get("/{provider}/callback")
def callback(
    provider: str,
    request: Request,
    code: str = "",
    state: str = "",
    db=Depends(database),
):
    def redirect(result):
        response = RedirectResponse(
            cfg.frontend_url.rstrip("/") + "/dang-nhap?oauth=" + result, 303
        )
        response.headers["Referrer-Policy"] = "no-referrer"
        cookie(response, "oauth", "", 0)
        return response

    if (
        not code
        or not state
        or not hmac.compare_digest(
            (provider + "." + state).encode(), request.cookies.get("oauth", "").encode()
        )
    ):
        return redirect("failed")
    try:
        subject, info = exchange(provider, code)
        uid = db.scalar(
            select(identities.c.nguoi_dung_id).where(
                identities.c.nha_cung_cap == provider.upper(),
                identities.c.ma_tai_khoan == subject,
            )
        )
        if uid is None:
            if not info.get("email"):
                return redirect("email")
            email = TypeAdapter(EmailStr).validate_python(info["email"])
            if db.scalar(select(users.c.id).where(users.c.email == email)):
                return redirect("exists")
            photo = info.get("picture")
            if isinstance(photo, dict):
                photo = photo.get("data", {}).get("url")
            uid = create_customer(
                db,
                email,
                info.get("name") or email,
                avatar=photo if photo and len(photo) <= 500 else None,
            )
            db.execute(
                insert(identities).values(
                    nguoi_dung_id=uid,
                    nha_cung_cap=provider.upper(),
                    ma_tai_khoan=subject,
                )
            )
        response = redirect("ok")
        issue(db, response, uid)
        return response
    except (httpx.HTTPError, KeyError, ValueError, IntegrityError, HTTPException):
        return redirect("failed")
