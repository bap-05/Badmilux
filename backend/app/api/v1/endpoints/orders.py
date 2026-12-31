from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import current, database, require, staff
from app.schemas.orders import (
    AdminCheckout, AdminCreateOrder, CancelOrder, ChangeStatus, Checkout, CreateOrder,
    HistoryEntry, OrderDetail, OrderFilters, OrderPage, OrderResult, ConfirmReceipt, VerifyDelivery,
    MissingDelivery, Quote, Reorder, ReorderResult,
)
from app.schemas.addresses import Address
from app.services import addresses, delivery_receipts, order_management as management, orders
from app.repositories.orders import customer_email

router = APIRouter()
Database = Annotated[Session, Depends(database)]
Customer = Annotated[dict, Depends(current)]
Staff = Annotated[dict, Depends(require(*staff))]
DeliveryAdmin = Annotated[dict, Depends(require("ADMIN"))]
OrderId = Annotated[int, Path(gt=0, le=2**63 - 1)]
Filters = Annotated[OrderFilters, Query()]
admin = APIRouter(prefix="/admin/orders", tags=["admin-orders"])


@router.post("/checkout/preview", summary="Xem trước đơn hàng")
def preview(body: Checkout, db: Database, customer: Customer) -> Quote:
    result, _ = orders.quote(db, int(customer["id"]), body)
    return result


@router.post("/orders", status_code=201, summary="Tạo đơn hàng thông thường")
def create_order(body: CreateOrder, db: Database, customer: Customer) -> OrderResult:
    return orders.create(db, int(customer["id"]), body)


@router.get("/orders")
def my_orders(filters: Filters, db: Database, customer: Customer) -> OrderPage:
    return management.search(db, int(customer["id"]), filters)


@router.get("/orders/{order_id}")
def my_order(order_id: OrderId, db: Database, customer: Customer) -> OrderDetail:
    return management.detail(db, order_id, int(customer["id"]))


@router.get("/orders/{order_id}/history")
def my_history(order_id: OrderId, db: Database, customer: Customer) -> list[HistoryEntry]:
    return management.get_history(db, order_id, int(customer["id"]))


@router.post("/orders/{order_id}/cancel")
def cancel_order(order_id: OrderId, body: CancelOrder, db: Database, customer: Customer) -> OrderResult:
    return management.change_status(
        db, order_id, int(customer["id"]), body.version, "DA_HUY", reason=body.reason,
    )


@router.post("/orders/{order_id}/report-missing", status_code=204)
def report_missing(order_id: OrderId, body: MissingDelivery, db: Database, customer: Customer):
    management.report_missing(db, order_id, int(customer["id"]), body)


@router.post("/orders/{order_id}/confirm-receipt")
def confirm_receipt(order_id: OrderId, body: ConfirmReceipt, db: Database, customer: Customer) -> OrderResult:
    return management.change_status(db, order_id, int(customer["id"]), body.version, "HOAN_THANH",
                                    confirmed_items=body.items)


@router.get("/admin/delivery-reports")
def delivery_reports(db: Database, user: DeliveryAdmin, q: str = Query("", max_length=80),
                     page: int = Query(1, ge=1, le=1000000)):
    return delivery_receipts.pending(db, q.strip(), page)


@admin.post("/{order_id}/verify-delivery", status_code=204)
def verify_delivery(order_id: OrderId, body: VerifyDelivery, db: Database, user: DeliveryAdmin):
    delivery_receipts.verify(db, order_id, int(user["id"]), body)


@router.post("/orders/{order_id}/reorder")
def reorder(order_id: OrderId, body: Reorder, db: Database, customer: Customer) -> ReorderResult:
    return management.reorder(db, order_id, int(customer["id"]), body)


@admin.get("/customers/{customer_id}/addresses")
def customer_addresses(customer_id: OrderId, db: Database, user: Staff) -> list[Address]:
    customer_email(db, customer_id, lock=False, customer_only=True)
    return addresses.list_addresses(db, customer_id)


def check_gift_permission(body: AdminCheckout, user: dict):
    if body.gift_reason and user["permission"] not in {"ADMIN", "ADMIN_TAM_THOI"}:
        raise HTTPException(403, "Chỉ Admin chính hoặc Admin tạm thời được tạo đơn quà tặng.")


@admin.post("/preview")
def admin_preview(body: AdminCheckout, db: Database, user: Staff) -> Quote:
    check_gift_permission(body, user)
    result, _ = orders.quote(db, body.customer_id, body)
    return result


@admin.post("", status_code=201)
def admin_create(body: AdminCreateOrder, db: Database, user: Staff) -> OrderResult:
    check_gift_permission(body, user)
    return orders.create(db, int(user["id"]), body)


@admin.get("")
def admin_orders(filters: Filters, db: Database, user: Staff) -> OrderPage:
    return management.search(db, None, filters)


@admin.get("/{order_id}")
def admin_detail(order_id: OrderId, db: Database, user: Staff) -> OrderDetail:
    return management.detail(db, order_id, None)


@admin.get("/{order_id}/history")
def admin_history(order_id: OrderId, db: Database, user: Staff) -> list[HistoryEntry]:
    return management.get_history(db, order_id, None)


@admin.patch("/{order_id}/status")
def admin_status(order_id: OrderId, body: ChangeStatus, db: Database, user: Staff) -> OrderResult:
    return management.change_status(
        db, order_id, int(user["id"]), body.version, body.status, admin=True, reason=body.reason,
        all_received_and_resalable=body.all_received_and_resalable,
    )


router.include_router(admin)
