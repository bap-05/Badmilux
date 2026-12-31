from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import ValidationError
from sqlalchemy import inspect, select
from starlette.concurrency import run_in_threadpool

from app.api.v1.endpoints.auth import require
from app.api.v1.endpoints.orders import Customer, Database, OrderId
from app.models.returns import cases, events, lines, photos
from app.repositories import returns as records
from app.schemas.returns import Action, Decision, Inspection, Submit
from app.services import returns


def available(db: Database):
    # Deploying the code must not migrate or break an older shared database.
    inspector = inspect(db.connection())
    if not all(inspector.has_table(t.name) for t in (cases, lines, events, photos)):
        raise HTTPException(503, "Chức năng trả hàng chưa được bật trên môi trường này.")


router = APIRouter(dependencies=[Depends(available)])
Admin = Annotated[dict, Depends(require("ADMIN"))]


@router.get("/orders/{order_id}/return-eligibility")
def eligibility(order_id: OrderId, db: Database, user: Customer):
    return returns.eligibility(db, order_id, int(user["id"]))


@router.post("/orders/{order_id}/returns", status_code=201)
async def submit(order_id: OrderId, request: Request, db: Database, user: Customer):
    # Bound JSON + base64 before decoding or passing data to Pillow.
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > 28 * 1024 * 1024:
            raise HTTPException(413, "Tối đa 4 ảnh, mỗi ảnh 5 MB.")
        raw.extend(chunk)
    try:
        body = Submit.model_validate_json(raw)
    except ValidationError:
        raise HTTPException(422, "Kiểm tra sản phẩm, lý do và 1–4 ảnh minh chứng.") from None
    return await run_in_threadpool(returns.submit, db, order_id, int(user["id"]), body)


@router.get("/returns/{case_id}")
def detail(case_id: OrderId, db: Database, user: Customer):
    return returns.detail(db, case_id, int(user["id"]))


@router.post("/returns/{case_id}/withdraw")
def withdraw(case_id: OrderId, body: Action, db: Database, user: Customer):
    return returns.change(db, case_id, int(user["id"]), body)


@router.get("/returns/{case_id}/evidence/{image_id}")
def evidence(case_id: OrderId, image_id: OrderId, db: Database, user: Customer):
    records.case(db, case_id, None if user["permission"] == "ADMIN" else int(user["id"]))
    data = db.scalar(select(photos.c.anh_webp).where(
        photos.c.id == image_id, photos.c.yeu_cau_id == case_id))
    if not data:
        raise HTTPException(404, "Không tìm thấy ảnh.")
    return Response(data, media_type="image/webp", headers={
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    })


@router.get("/admin/returns")
def search(db: Database, user: Admin, q: str = Query("", max_length=80),
           status: str = Query("", max_length=30), page: int = Query(1, ge=1, le=1000000)):
    return records.search(db, q.strip(), status, page)


@router.get("/admin/returns/{case_id}")
def admin_detail(case_id: OrderId, db: Database, user: Admin):
    return returns.detail(db, case_id, None)


@router.post("/admin/returns/{case_id}/decision")
def decide(case_id: OrderId, body: Decision, db: Database, user: Admin):
    return returns.change(db, case_id, int(user["id"]), body)


@router.post("/admin/returns/{case_id}/inspection")
def inspect_return(case_id: OrderId, body: Inspection, db: Database, user: Admin):
    return returns.change(db, case_id, int(user["id"]), body)
