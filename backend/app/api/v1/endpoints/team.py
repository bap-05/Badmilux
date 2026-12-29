import base64
import hashlib
import time
from datetime import datetime, timezone
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from pydantic import BaseModel, Field
from sqlalchemy import insert, select, update, func, or_, case

from app.api.v1.endpoints.auth import (
    cfg,
    database,
    require,
    staff,
    now,
    verify,
    passwords,
    digest,
    throttle,
)
from app.models.shop import users, roles, appointments as jobs, admin_log, sessions

router = APIRouter(prefix="/team", tags=["team"])
member = require(*staff)
ACTIVE = "HOAT_DONG"
TEMP = "ADMIN_TAM_THOI"
MANAGER = "QUAN_LY"


def ensure(ok, message="Thao tác không được phép.", code=403):
    if not ok:
        raise HTTPException(code, message)


def audit(db, actor, target, action, detail):
    db.execute(
        insert(admin_log).values(
            nguoi_thuc_hien_id=actor,
            doi_tuong="nguoi_dung",
            doi_tuong_id=target,
            hanh_dong=action,
            noi_dung=detail,
            ngay_thuc_hien=now(),
        )
    )


def revoke(db, uid, keep=None):
    stmt = update(sessions).where(
        sessions.c.nguoi_dung_id == uid, sessions.c.thu_hoi_luc.is_(None)
    )
    if keep:
        stmt = stmt.where(sessions.c.ma_phien_bam != digest(keep))
    db.execute(stmt.values(thu_hoi_luc=now()))


def millis(dt):
    return int(dt.replace(tzinfo=timezone.utc).timestamp() * 1000)


PAGE_SIZE = 10


def directory():
    return select(
        users.c.id, users.c.ho_ten, users.c.email, users.c.so_dien_thoai,
        users.c.anh_dai_dien, users.c.trang_thai, roles.c.ten_vai_tro,
    ).join(roles).where(users.c.trang_thai != "DA_XOA")


def person(p, user):
    private = user["permission"] == "ADMIN" or int(user["id"]) == p.id or p.ten_vai_tro == "KHACH"
    return dict(
        id=str(p.id), name=p.ho_ten, email=p.email if private else "",
        avatar=p.anh_dai_dien or "", phone=(p.so_dien_thoai or "") if private else "",
        status="Hoạt động" if p.trang_thai == ACTIVE else "Tạm khóa",
    )


@router.get("/people")
def page_people(
    page: int = Query(1, ge=1),
    q: str = Query("", max_length=254),
    role: Literal["", "ADMIN", "ADMIN_TAM_THOI", "QUAN_LY", "KHACH"] = "",
    status: Literal["", "HOAT_DONG", "KHOA"] = "",
    profile: int | None = None,
    user=Depends(member), db=Depends(database),
):
    query = directory()
    if profile is not None:
        query = query.where(users.c.id == profile)
    if status:
        query = query.where(users.c.trang_thai == status)
    if role:
        stamp = now()
        temporary = select(jobs.c.nguoi_duoc_bo_nhiem_id).where(
            jobs.c.trang_thai == ACTIVE, jobs.c.loai_bo_nhiem == TEMP,
            jobs.c.thoi_gian_bat_dau <= stamp, jobs.c.thoi_gian_ket_thuc > stamp,
        )
        query = query.where(case((users.c.id.in_(temporary), TEMP), else_=roles.c.ten_vai_tro) == role)
    term = q.strip()
    if term:
        contact = or_(users.c.email.icontains(term, autoescape=True),
                      users.c.so_dien_thoai.contains(term, autoescape=True))
        if user["permission"] != "ADMIN":
            contact = contact & or_(roles.c.ten_vai_tro == "KHACH", users.c.id == int(user["id"]))
        query = query.where(or_(users.c.ho_ten.icontains(term, autoescape=True), contact))
    total = db.scalar(query.with_only_columns(func.count(users.c.id)))
    pages = max(1, (total + PAGE_SIZE - 1) // PAGE_SIZE)
    page = min(page, pages)
    rows = db.execute(query.order_by(users.c.id).limit(PAGE_SIZE).offset((page - 1) * PAGE_SIZE))
    return dict(people=[person(p, user) for p in rows], total=total, page=page, pages=pages)


@router.get("")
def team(user=Depends(member), db=Depends(database)):
    uid = int(user["id"])
    owner = user["permission"] == "ADMIN"
    people = []
    result = dict(people=people, owner="", managers=[], logs=[], actor=str(uid))
    for job in db.execute(select(jobs).where(jobs.c.trang_thai == ACTIVE)):
        key = str(job.nguoi_duoc_bo_nhiem_id)
        if job.loai_bo_nhiem == "KE_NHIEM":
            result["next"] = key
        if job.loai_bo_nhiem == TEMP and job.thoi_gian_ket_thuc > now():
            result["temp"] = dict(
                id=key,
                start=millis(job.thoi_gian_bat_dau),
                end=millis(job.thoi_gian_ket_thuc),
            )
    # Keep the header independent of the visible page.
    pinned = [uid]
    if "next" in result:
        pinned.append(int(result["next"]))
    if "temp" in result:
        pinned.append(int(result["temp"]["id"]))
    for p in db.execute(directory().where(or_(
        users.c.id.in_(pinned), roles.c.ten_vai_tro.in_(["ADMIN", MANAGER])
    )).order_by(users.c.id)):
        people.append(person(p, user))
        if p.ten_vai_tro == "ADMIN":
            result["owner"] = str(p.id)
        if p.ten_vai_tro == MANAGER:
            result["managers"].append(str(p.id))
    result["hasPassword"] = bool(db.scalar(select(users.c.mat_khau_bam).where(users.c.id == uid)))
    query = (
        select(admin_log, users.c.ho_ten)
        .join(users, users.c.id == admin_log.c.nguoi_thuc_hien_id)
        .where(admin_log.c.doi_tuong == "nguoi_dung")
    )
    if not owner:
        query = query.where(admin_log.c.nguoi_thuc_hien_id == uid)
    for entry in db.execute(query.order_by(admin_log.c.id.desc()).limit(500)):
        result["logs"].append(
            dict(
                time=millis(entry.ngay_thuc_hien),
                actor=str(entry.nguoi_thuc_hien_id),
                target=str(entry.doi_tuong_id),
                text=f"{entry.ho_ten} · {entry.hanh_dong} · {entry.noi_dung}",
            )
        )
    return result


class Change(BaseModel):
    action: Literal[
        "Khóa",
        "Mở khóa",
        "Xóa",
        "Bổ nhiệm quản lý",
        "Thu hồi quản lý",
        "Admin tạm thời",
        "Thu hồi tạm thời",
        "Chọn kế nhiệm",
        "Hủy kế nhiệm",
    ]
    start: datetime | None = None
    end: datetime | None = None


@router.post("/people/{target}")
def change(target: int, data: Change, user=Depends(member), db=Depends(database)):
    uid = int(user["id"])
    action = data.action
    # Lock the shared role rows first so simultaneous appointments respect capacity.
    ids = {
        r.ten_vai_tro: r.id
        for r in db.execute(select(roles).order_by(roles.c.id).with_for_update())
    }
    rows = {
        r.id: r
        for r in db.execute(
            select(users)
            .where(users.c.id.in_([uid, target]))
            .order_by(users.c.id)
            .with_for_update()
        )
    }
    actor = rows[uid]
    ensure(actor.trang_thai == ACTIVE and uid != target)
    owner = actor.vai_tro_id == ids["ADMIN"]
    p = rows.get(target)
    ensure(
        p and p.trang_thai != "DA_XOA" and p.vai_tro_id in [ids["KHACH"], ids[MANAGER]]
    )
    stamp = now()
    active = {}
    for j in db.execute(
        select(jobs).where(jobs.c.trang_thai == ACTIVE).with_for_update()
    ):
        if j.thoi_gian_ket_thuc and j.thoi_gian_ket_thuc <= stamp:
            db.execute(
                update(jobs).where(jobs.c.id == j.id).values(trang_thai="HET_HAN")
            )
        else:
            active[j.loai_bo_nhiem, j.nguoi_duoc_bo_nhiem_id] = j
    temporary = active.get((TEMP, uid))
    ensure(
        owner
        or actor.vai_tro_id == ids[MANAGER]
        or (temporary and temporary.thoi_gian_bat_dau <= stamp)
    )
    pending = (TEMP, target) in active or ("KE_NHIEM", target) in active
    customer = p.vai_tro_id == ids["KHACH"]
    details = p.ho_ten
    if action in ["Khóa", "Mở khóa", "Xóa"]:
        ensure(customer and not pending and (owner or action != "Xóa"))
        ensure(
            action == "Xóa" or (action == "Khóa") == (p.trang_thai == ACTIVE),
            "Trạng thái đã thay đổi.",
            409,
        )
        db.execute(
            update(users)
            .where(users.c.id == target)
            .values(
                trang_thai={"Khóa": "KHOA", "Mở khóa": ACTIVE, "Xóa": "DA_XOA"}[action],
                ngay_cap_nhat=stamp,
            )
        )
        revoke(db, target)
    else:
        ensure(owner and p.trang_thai == ACTIVE)
        kind = {
            "Thu hồi quản lý": MANAGER,
            "Thu hồi tạm thời": TEMP,
            "Hủy kế nhiệm": "KE_NHIEM",
        }.get(action)
        if kind:
            if kind == MANAGER:
                ensure(not customer and not pending)
                db.execute(
                    update(users)
                    .where(users.c.id == target)
                    .values(vai_tro_id=ids["KHACH"], ngay_cap_nhat=stamp)
                )
            else:
                ensure((kind, target) in active)
            db.execute(
                update(jobs)
                .where(
                    jobs.c.nguoi_duoc_bo_nhiem_id == target,
                    jobs.c.loai_bo_nhiem == kind,
                    jobs.c.trang_thai == ACTIVE,
                )
                .values(trang_thai="THU_HOI")
            )
        else:
            ensure(not pending)
            ensure(p.email_da_xac_minh, "Tài khoản chưa xác minh email.", 409)
            kind = {
                "Bổ nhiệm quản lý": MANAGER,
                "Admin tạm thời": TEMP,
                "Chọn kế nhiệm": "KE_NHIEM",
            }[action]
            start, end = stamp, None
            if kind == MANAGER:
                ensure(customer)
                managers = db.execute(
                    select(users.c.id)
                    .where(
                        users.c.vai_tro_id == ids[MANAGER],
                        users.c.trang_thai != "DA_XOA",
                    )
                    .with_for_update()
                ).all()
                ensure(len(managers) < 2, "Đã đủ hai quản lý.", 409)
                db.execute(
                    update(users)
                    .where(users.c.id == target)
                    .values(vai_tro_id=ids[MANAGER], ngay_cap_nhat=stamp)
                )
            else:
                ensure(
                    not any(k == kind for k, _ in active),
                    "Vị trí đã có người được chọn.",
                    409,
                )
                if kind == TEMP:
                    ensure(
                        data.start
                        and data.end
                        and data.start.tzinfo
                        and data.end.tzinfo,
                        "Cần chọn khoảng thời gian.",
                        400,
                    )
                    start = max(stamp, data.start.astimezone(timezone.utc).replace(tzinfo=None)).replace(microsecond=0)
                    end = data.end.astimezone(timezone.utc).replace(tzinfo=None)
                    ensure(
                        end.replace(microsecond=0) > start,
                        "Thời điểm kết thúc không hợp lệ.",
                        400,
                    )
                    details += f" · {start:%d/%m/%Y %H:%M} – {end:%d/%m/%Y %H:%M} UTC"
            db.execute(
                insert(jobs).values(
                    nguoi_bo_nhiem_id=uid,
                    nguoi_duoc_bo_nhiem_id=target,
                    vai_tro_id=ids["ADMIN" if kind == "KE_NHIEM" else kind],
                    loai_bo_nhiem=kind,
                    thoi_gian_bat_dau=start,
                    thoi_gian_ket_thuc=end,
                    trang_thai=ACTIVE,
                )
            )
    audit(db, uid, target, action, details)
    db.commit()
    return {"ok": True}


class Profile(BaseModel):
    name: str = Field(max_length=150)
    phone: str = Field(default="", pattern=r"^(?:\+?[0-9]{9,15})?$")
    avatar: str | None = Field(default=None, max_length=2000000)


def upload(value):
    ensure(value.startswith("data:image/webp;base64,"), "Ảnh không hợp lệ.", 400)
    try:
        raw = base64.b64decode(value.split(",", 1)[1], validate=True)
    except ValueError:
        raise HTTPException(400, "Ảnh không hợp lệ.")
    ensure(raw.startswith(b"RIFF") and raw[8:12] == b"WEBP", "Ảnh không hợp lệ.", 400)
    ensure(
        cfg.cloudinary_cloud_name
        and cfg.cloudinary_api_key
        and cfg.cloudinary_api_secret,
        "Chưa cấu hình Cloudinary.",
        503,
    )
    ts = str(int(time.time()))
    sig = hashlib.sha256(
        ("folder=badmilux/avatars&timestamp=" + ts + cfg.cloudinary_api_secret).encode()
    ).hexdigest()
    try:
        res = httpx.post(
            f"https://api.cloudinary.com/v1_1/{cfg.cloudinary_cloud_name}/image/upload",
            files={"file": ("avatar.webp", raw, "image/webp")},
            data=dict(
                folder="badmilux/avatars",
                timestamp=ts,
                signature=sig,
                api_key=cfg.cloudinary_api_key,
            ),
            timeout=10,
        )
        return res.raise_for_status().json()["secure_url"]
    except (httpx.HTTPError, KeyError, ValueError):
        raise HTTPException(502, "Không thể tải ảnh lên Cloudinary.")


@router.post("/profile")
def profile(data: Profile, user=Depends(member), db=Depends(database)):
    uid = int(user["id"])
    ensure(data.name.strip(), "Vui lòng nhập họ tên.", 400)
    values = dict(
        ho_ten=data.name.strip(), so_dien_thoai=data.phone or None, ngay_cap_nhat=now()
    )
    if data.avatar is not None:
        values["anh_dai_dien"] = upload(data.avatar) if data.avatar else None
    db.execute(update(users).where(users.c.id == uid).values(**values))
    audit(db, uid, uid, "Cập nhật hồ sơ", values["ho_ten"])
    db.commit()
    return {"ok": True}


class Password(BaseModel):
    old: str = Field(min_length=1, max_length=256)
    new: str = Field(min_length=8, max_length=256)


@router.post("/password")
def password(
    data: Password, request: Request, user=Depends(member), db=Depends(database)
):
    uid = int(user["id"])
    throttle(("password", uid), 6)
    current = db.scalar(
        select(users.c.mat_khau_bam).where(users.c.id == uid).with_for_update()
    )
    ensure(current and verify(current, data.old), "Mật khẩu hiện tại không đúng.")
    ensure(data.new != data.old, "Hãy chọn mật khẩu khác.", 400)
    db.execute(
        update(users)
        .where(users.c.id == uid)
        .values(mat_khau_bam=passwords.hash(data.new), ngay_cap_nhat=now())
    )
    revoke(db, uid, request.cookies.get("refresh"))
    audit(db, uid, uid, "Đổi mật khẩu", user["name"])
    db.commit()
    return {"ok": True}


@router.post("/logout-others")
def logout_others(request: Request, user=Depends(member), db=Depends(database)):
    uid = int(user["id"])
    revoke(db, uid, request.cookies.get("refresh"))
    audit(db, uid, uid, "Đăng xuất thiết bị khác", user["name"])
    db.commit()
    return {"ok": True}
