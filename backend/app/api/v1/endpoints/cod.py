"""Cash on delivery for authenticated customers and staff."""
from app.api.v1.endpoints.auth import current, staff
from dataclasses import dataclass
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.services.cod import CodError, confirm_cod_collected, create_cod

router = APIRouter()


@dataclass(frozen=True)
class AuthenticatedActor:
    id: int
    is_admin: bool


def require_actor(user: dict = Depends(current)) -> AuthenticatedActor:
    return AuthenticatedActor(int(user["id"]), user["permission"] in staff)


class PaymentResponse(BaseModel):
    id: int
    don_hang_id: int
    phuong_thuc: str
    so_tien: int
    don_vi: str
    trang_thai: str
    ngay_thanh_toan: datetime | None


@router.post("/orders/{order_id}/cod", response_model=PaymentResponse)
def create_payment(order_id: int, actor: AuthenticatedActor = Depends(require_actor),
                   session: Session = Depends(get_db)):
    try:
        result = create_cod(session, order_id, actor_id=actor.id)
        session.commit()
        return result
    except CodError as exc:
        session.rollback()
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc


@router.post("/orders/{order_id}/cod/confirm", response_model=PaymentResponse)
def confirm_payment(order_id: int, actor: AuthenticatedActor = Depends(require_actor),
                    session: Session = Depends(get_db)):
    if not actor.is_admin:
        raise HTTPException(status_code=403, detail="Administrator permission required")
    try:
        result = confirm_cod_collected(session, order_id)
        session.commit()
        return result
    except CodError as exc:
        session.rollback()
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
