from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, StrictBool, StringConstraints
from sqlalchemy import insert, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import require, staff
from app.dependencies.database import get_db
from app.models.shop import payment_settings, payment_drafts

from app.services.stripe_sandbox import (
    StripeTestConfigurationError, StripeTestSettings, settings_for_checkout, webhook_secret,
)

router = APIRouter()
Database = Annotated[Session, Depends(get_db)]
Admin = Annotated[dict, Depends(require("ADMIN", "ADMIN_TAM_THOI"))]


class StripePublication(BaseModel):
    enabled: StrictBool


@router.get("/payments/methods")
def methods(db: Database, response: Response):
    response.headers["Cache-Control"] = "no-store"
    stripe = db.scalar(select(payment_settings.c.trang_thai).where(
        payment_settings.c.phuong_thuc == "STRIPE"))
    config = StripeTestSettings()
    try:
        ready = config.stripe_shop_enabled and bool(settings_for_checkout(config) and webhook_secret(config))
    except StripeTestConfigurationError:
        ready = False
    return {"cod": True, "stripe": bool(stripe), "stripeAvailable": bool(stripe and ready)}


@router.put("/admin/payment-methods/stripe")
def publish(body: StripePublication, db: Database, admin: Admin):
    target = payment_settings.c.phuong_thuc == "STRIPE"
    with db.begin():
        enabled = db.scalar(select(payment_settings.c.trang_thai).where(target).with_for_update())
        if enabled is None:
            raise HTTPException(409, "Chưa có cấu hình Stripe trong cơ sở dữ liệu.")
        if enabled != body.enabled:
            db.execute(update(payment_settings).where(target).values(
                trang_thai=body.enabled, nguoi_cap_nhat_id=int(admin["id"]),
                ngay_cap_nhat=datetime.now(timezone.utc).replace(tzinfo=None)))
    return {"cod": True, "stripe": body.enabled}

class DraftMethod(BaseModel):
    code: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z][A-Za-z0-9_]{1,19}$")]
    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


@router.get("/admin/payment-methods/drafts", dependencies=[Depends(require(*staff))])
def drafts(db: Database):
    cols = payment_drafts.c
    return db.execute(select(cols.ma.label("code"), cols.ten.label("name")).order_by(cols.ten)).mappings().all()


@router.post("/admin/payment-methods/drafts", status_code=201)
def add_draft(body: DraftMethod, db: Database, admin: Admin):
    code = body.code.upper()
    if code in {"COD", "STRIPE"}:
        raise HTTPException(409, "Mã phương thức đã tồn tại.")
    try:
        with db.begin():
            db.execute(insert(payment_drafts).values(ma=code, ten=body.name, nguoi_tao_id=int(admin["id"])))
    except IntegrityError as exc:
        if exc.orig.args[0] == 1062:
            raise HTTPException(409, "Mã phương thức đã tồn tại.") from exc
        raise
    return {"code": code, "name": body.name}
