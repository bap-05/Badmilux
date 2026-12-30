from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, update

from app.api.v1.endpoints.auth import require, staff
from app.dependencies.database import get_db
from app.models.shop import notifications, recipients
from sqlalchemy.orm import Session

router = APIRouter()
Staff = Annotated[dict, Depends(require(*staff))]
Database = Annotated[Session, Depends(get_db)]


@router.get("")
def inbox(user: Staff, db: Database):
    n, r = notifications.c, recipients.c
    rows = db.execute(
        select(n.id, n.tieu_de, n.noi_dung, n.duong_dan, n.muc_do, n.loai_thong_bao, r.ngay_doc)
        .select_from(notifications.join(recipients, n.id == r.thong_bao_id))
        .where(r.nguoi_dung_id == int(user["id"]))
        .order_by(r.ngay_doc.is_not(None), n.ngay_tao.desc(), n.id.desc())
    ).mappings()
    levels = {"CRITICAL": "danger", "ERROR": "danger", "DANGER": "danger", "WARNING": "warning",
              "SUCCESS": "success", "ACCESS": "access"}
    return [
        {"id": str(row["id"]), "text": row["tieu_de"], "body": row["noi_dung"],
         "level": levels.get(row["muc_do"].upper(), "access" if row["loai_thong_bao"] in
                             ("PHAN_QUYEN", "ROLE_CHANGE") else "info"),
         "to": row["duong_dan"] if (row["duong_dan"] or "").startswith("/admin/") else "/admin/thong-bao",
         "read": row["ngay_doc"] is not None}
        for row in rows
    ]


def mark_read(db, user, notification_id=None):
    r = recipients.c
    target = r.nguoi_dung_id == int(user["id"])
    if notification_id is not None:
        target = target & (r.thong_bao_id == notification_id)
        if db.scalar(select(r.thong_bao_id).where(target)) is None:
            raise HTTPException(404, "Không tìm thấy thông báo.")
    db.execute(update(recipients).where(target, r.ngay_doc.is_(None)).values(
        ngay_doc=datetime.now(timezone.utc).replace(tzinfo=None)))
    db.commit()


@router.patch("/read-all", status_code=204)
def read_all(user: Staff, db: Database):
    mark_read(db, user)


@router.patch("/{notification_id}/read", status_code=204)
def read_one(notification_id: int, user: Staff, db: Database):
    mark_read(db, user, notification_id)
