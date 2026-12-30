from collections import defaultdict
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import insert, update
from sqlalchemy.orm import Session

from app.models.shop import order_history, orders
from app.repositories import cart as carts, orders as repo
from app.schemas.cart import Design
from app.services import cart, studio
from app.schemas.orders import (
    HistoryEntry, ListedOrder, OrderDetail, OrderFilters, OrderPage, OrderResult, OrderSummary, PurchasedItem,
    Reorder, ReorderIssue, ReorderResult,
)
from app.services.order_stock import adjust_stock

CANCELLABLE = {"CHO_THANH_TOAN", "CHO_XAC_NHAN", "DA_THANH_TOAN", "DA_XAC_NHAN", "DANG_DONG_GOI"}
NEXT = {
    "CHO_XAC_NHAN": ["DA_XAC_NHAN"],
    "DA_THANH_TOAN": ["DA_XAC_NHAN"],
    "DA_XAC_NHAN": ["DANG_DONG_GOI"],
    "DANG_DONG_GOI": ["DANG_GIAO"],
    "DANG_GIAO": ["DA_GIAO", "GIAO_THAT_BAI"],
    "GIAO_THAT_BAI": ["DANG_GIAO", "HOAN_HANG"],
}


def actions(order, payment, admin: bool) -> list[str]:
    status = order.trang_thai
    paid = payment and payment.trang_thai == "THANH_CONG" and payment.so_tien == order.tong_tien
    result = list(NEXT.get(status, [])) if admin else []
    if not admin and status == "HOAN_THANH":
        result.append("REORDER")
    if admin and status in {"DA_THANH_TOAN", "CHO_XAC_NHAN"} and not paid and (
        status == "DA_THANH_TOAN" or (payment and payment.phuong_thuc == "STRIPE")
    ):
        result = []
    if status in CANCELLABLE:
        result.append("DA_HUY")
    if not admin and status == "DA_GIAO" and paid:
        result.append("HOAN_THANH")
    return result


def timeline(events, admin: bool):
    return [
        HistoryEntry(
            id=row.id, previous=row.trang_thai_cu, status=row.trang_thai_moi,
            changed_at=row.ngay_thay_doi.replace(tzinfo=UTC),
            actor_id=row.nguoi_cap_nhat_id if admin else None,
            reason=row.ghi_chu if admin else None,
        )
        for row in events if row.trang_thai_cu != row.trang_thai_moi
    ]


def summary(order, payment, events, admin: bool):
    return OrderSummary(
        id=order.id, customer_id=order.nguoi_dung_id, name=order.ten_nguoi_nhan,
        order_code=order.ma_don_hang, status=order.trang_thai, total=order.tong_tien,
        created_at=order.ngay_dat.replace(tzinfo=UTC),
        payment_status=payment.trang_thai if payment else None,
        payment_method=payment.phuong_thuc if payment else None,
        version=events[-1].id if events else 0, allowed_actions=actions(order, payment, admin),
    )


def search(db: Session, owner: int | None, filters: OrderFilters) -> OrderPage:
    rows, total = repo.list_orders(db, owner, filters)
    ids = [order.id for order in rows]
    events = defaultdict(list)
    for row in repo.history(db, ids):
        if row.trang_thai_cu != row.trang_thai_moi:
            events[row.don_hang_id].append(row)
    payments = repo.payment_records(db, ids)
    lines = defaultdict(list)
    for line in repo.page_items(db, ids):
        lines[line.don_hang_id].append(purchased_item(line))
    return OrderPage(
        page=filters.page, page_size=filters.page_size, total=total,
        items=[ListedOrder(
            **summary(row, payments.get(row.id), events[row.id], owner is None).model_dump(),
            items=lines[row.id],
        ) for row in rows],
    )


def purchased_item(row):
    snapshot = row.mo_ta_bien_the
    discount = row.giam_gia_moi_sp * (row.so_luong_duoc_giam or row.so_luong)
    return PurchasedItem(
        id=row.id, variant_id=row.bien_the_id, name=row.ten_san_pham, sku=row.ma_sku,
        quantity=row.so_luong, label=snapshot.get("variant", snapshot.get("label")),
        image=snapshot.get("image"), design_summary=snapshot.get("designSummary"),
        work_status=row.trang_thai_cang_day, unit_price=row.don_gia,
        discount=discount, line_total=row.so_luong * row.don_gia - discount,
    )


def detail(db: Session, order_id: int, owner: int | None) -> OrderDetail:
    row = repo.order_by_id(db, order_id, owner)
    payment = repo.payment_records(db, [order_id]).get(order_id)
    events = timeline(repo.history(db, [order_id]), owner is None)
    return OrderDetail(
        **summary(row, payment, events, owner is None).model_dump(),
        address=row.dia_chi_giao_hang, phone=row.so_dien_thoai, email=row.email_nhan,
        note=row.ghi_chu, subtotal=row.tien_hang, discount=row.tien_giam, shipping=row.phi_van_chuyen,
        items=[purchased_item(line) for line in repo.items(db, order_id)], history=events,
    )


def change_status(
    db: Session, order_id: int, actor: int, version: int, target: str,
    *, admin: bool = False, reason: str | None = None,
    all_received_and_resalable: bool = False,
) -> OrderResult:
    order = repo.order_by_id(db, order_id, None if admin else actor, lock=True)
    events = timeline(repo.history(db, [order_id], lock=True), admin)
    if version != (events[-1].id if events else 0):
        raise HTTPException(409, "Đơn đã thay đổi. Vui lòng tải lại đơn.")
    payment = repo.payment_records(db, [order_id], lock=True).get(order_id)
    if target not in actions(order, payment, admin):
        raise HTTPException(409, "Không thể chuyển trạng thái đơn hàng.")
    if target == "HOAN_HANG" and not (reason and all_received_and_resalable):
        raise HTTPException(422, "Cần lý do và xác nhận đã nhận đủ, kiểm tra toàn bộ hàng đủ điều kiện bán lại.")
    if target in {"DA_HUY", "GIAO_THAT_BAI"} and not reason:
        raise HTTPException(422, "Cần ghi lý do hủy đơn hoặc giao thất bại.")
    now = datetime.now(UTC).replace(tzinfo=None)
    if target in {"DA_HUY", "DA_XAC_NHAN", "DANG_GIAO", "HOAN_HANG"}:
        lines = repo.items(db, order_id, lock=True)
        if target == "DANG_GIAO":
            if any(line.trang_thai_cang_day in {"CHO_CANG", "DANG_CANG"} for line in lines):
                raise HTTPException(409, "Cần hoàn tất dịch vụ vợt trước khi giao.")
        else:
            adjust_stock(db, order, lines, actor, target, now)
            if target in {"DA_HUY", "HOAN_HANG"} and order.khoa_xac_nhan.startswith("studio-"):
                studio.close_pending_cod(db, order.id)
    db.execute(update(orders).where(orders.c.id == order_id).values(
        trang_thai=target, ngay_cap_nhat=now,
    ))
    db.execute(insert(order_history).values(
        don_hang_id=order_id, nguoi_cap_nhat_id=actor, trang_thai_cu=order.trang_thai,
        trang_thai_moi=target, ngay_thay_doi=now, ghi_chu=reason,
    ))
    db.commit()
    return OrderResult(id=order_id, order_code=order.ma_don_hang, status=target, total=order.tong_tien)


def get_history(db: Session, order_id: int, owner: int | None) -> list[HistoryEntry]:
    repo.order_by_id(db, order_id, owner)
    return timeline(repo.history(db, [order_id]), owner is None)


def reorder(db: Session, order_id: int, owner: int, body: Reorder) -> ReorderResult:
    order = repo.order_by_id(db, order_id, owner, lock=True)
    if order.trang_thai != "HOAN_THANH":
        raise HTTPException(409, "Chỉ có thể mua lại đơn đã hoàn thành.")
    marker = f"reorder:{body.request_key}"
    replayed = any(
        row.trang_thai_cu == row.trang_thai_moi and row.nguoi_cap_nhat_id == owner
        and row.ghi_chu == marker for row in repo.history(db, [order_id], lock=True)
    )
    added, issues = [], []
    if not replayed:
        cart_id = carts.get_or_create_cart_for_update(db, owner)
        for line in repo.items(db, order_id, lock=True):
            try:
                design = None
                if line.bien_the_day_id or line.bien_the_quan_can_id:
                    design = Design(
                        stringId=line.bien_the_day_id, gripId=line.bien_the_quan_can_id,
                        tension=line.muc_cang_kg, stringColor=line.mau_day,
                        gripColor=line.mau_quan_can, note=line.ghi_chu or "",
                    )
                cart.add_to_locked_cart(db, cart_id, line.bien_the_id, line.so_luong, design)
                added.append(line.id)
            except HTTPException as exc:
                if exc.status_code not in (404, 409, 422):
                    raise
                message = exc.detail.get("message") if isinstance(exc.detail, dict) else exc.detail
                issues.append(ReorderIssue(
                    order_item_id=line.id,
                    available=exc.detail.get("available") if isinstance(exc.detail, dict) else None,
                    sku=line.ma_sku, name=line.ten_san_pham, message=message or "Không thể mua lại.",
                ))
    if added:
        # Audit retries without advancing the order's status version.
        db.execute(insert(order_history).values(
            don_hang_id=order_id, nguoi_cap_nhat_id=owner, ghi_chu=marker,
            trang_thai_cu=order.trang_thai, trang_thai_moi=order.trang_thai,
            ngay_thay_doi=datetime.now(UTC).replace(tzinfo=None),
        ))
        db.commit()
    else:
        db.rollback()
    return ReorderResult(
        cart=cart.get_cart(db, owner), added=added, issues=issues, replayed=replayed,
    )
