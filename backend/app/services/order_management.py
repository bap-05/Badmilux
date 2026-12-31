from collections import defaultdict
from datetime import UTC, datetime, timedelta
from urllib.parse import quote

from fastapi import HTTPException
from app.services.cancel_refunds import request_review
from sqlalchemy import insert, select, update
from sqlalchemy.orm import Session

from app.models.shop import notifications, order_history, orders, recipients
from app.services.stock_alerts import active_staff_ids
from app.repositories import cart as carts, orders as repo, returns as return_repo
from app.schemas.cart import Design
from app.services import cart, delivery_receipts as delivery, studio
from app.schemas.orders import (
    HistoryEntry, ListedOrder, OrderDetail, OrderFilters, OrderPage, OrderResult, OrderSummary, PurchasedItem,
    MissingDelivery, Reorder, ReorderIssue, ReorderResult,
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
    free_gift = order.loai_don == "QUA_TANG" and order.tong_tien == 0
    if status == "DA_GIAO" and (paid or free_gift) and admin == (order.nguoi_dung_id is None):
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


def order_link(order):
    return "/admin/don-hang?q=" + quote(order.ma_don_hang, safe="")


def reported_links(db, rows, *, lock=False):
    links = [order_link(row) for row in rows if row.trang_thai in {"DA_GIAO", "HOAN_THANH"}]
    if not links:
        return set()
    query = select(notifications.c.duong_dan).where(
        notifications.c.loai_thong_bao == "DELIVERY_MISSING",
        notifications.c.duong_dan.in_(links),
    )
    return set(db.scalars(query.with_for_update(read=True) if lock else query))


def report_missing(db: Session, order_id: int, owner: int, body: MissingDelivery):
    order = repo.order_by_id(db, order_id, owner, lock=True)
    events = timeline(repo.history(db, [order_id], lock=True), False)
    if order.trang_thai != "DA_GIAO" or body.version != (events[-1].id if events else 0):
        raise HTTPException(409, "Đơn hàng đã thay đổi. Vui lòng tải lại đơn.")
    existing = delivery.by_order(db, [order_id], lock=True)[order_id]
    if existing:
        values = ({i.order_item_id: i.received for i in body.items} if body.items is not None
                  else dict.fromkeys(existing, 0))
        if (len(body.items or existing) != len(existing) or values.keys() != existing.keys()
                or any(r.mo_ta != body.description or r.khach_da_nhan != values[i] for i, r in existing.items())):
            raise HTTPException(409, "Đơn đã có báo cáo khác. Vui lòng kiểm tra lại.")
        return
    if reported_links(db, [order], lock=True):
        return
    staff = active_staff_ids(db)
    if not staff:
        raise HTTPException(503, "Chưa có người tiếp nhận. Vui lòng thử lại sau.")
    details = delivery.record(db, order, body)
    title = "Khách báo giao thiếu" if details else "Khách báo chưa nhận hàng"
    note_id = db.execute(insert(notifications).values(
        tieu_de=f"{title} · {order.ma_don_hang}",
        noi_dung=body.description + details, loai_thong_bao="DELIVERY_MISSING",
        muc_do="WARNING", duong_dan=order_link(order),
    )).inserted_primary_key[0]
    db.execute(insert(recipients), [
        {"thong_bao_id": note_id, "nguoi_dung_id": uid} for uid in staff
    ])
    db.commit()


def return_window(order, payment, changes, reported, stamp):
    delivered = max((e.ngay_thay_doi for e in changes if e.trang_thai_moi == "DA_GIAO"), default=None)
    deadline = delivered + timedelta(hours=168) if delivered else None
    if order.trang_thai != "HOAN_THANH":
        return deadline, "Chỉ đơn hoàn thành mới được trả hàng."
    if order.loai_don == "QUA_TANG" and order.tong_tien == 0:
        return deadline, "Đơn quà tặng miễn phí không có khoản thanh toán để hoàn."
    if not deadline or stamp >= deadline:
        return deadline, "Đơn không còn trong thời hạn trả hàng 168 giờ."
    if (reported or changes[-1].trang_thai_moi != "HOAN_THANH"
            or changes[-1].nguoi_cap_nhat_id != order.nguoi_dung_id):
        return deadline, "Cần đối chiếu việc nhận hàng với cửa hàng trước khi trả."
    if not payment or payment.trang_thai != "THANH_CONG" or payment.so_tien != order.tong_tien:
        return deadline, "Cần đối soát thanh toán với cửa hàng."
    return deadline, None


def summary(order, payment, events, admin: bool, reports, returns, receipts):
    reported = bool(receipts) or order_link(order) in reports
    unresolved = reported and not delivery.verified(receipts)
    allowed = actions(order, payment, admin)
    if receipts and unresolved and "HOAN_THANH" in allowed:
        allowed.remove("HOAN_THANH")
    if not admin and order.trang_thai == "DA_GIAO" and not reported:
        allowed.append("REPORT_MISSING")
    if not admin and order.id in returns:
        previous = returns[order.id]
        _, blocked = return_window(order, payment, events, unresolved, datetime.now(UTC).replace(tzinfo=None))
        if not blocked and previous in (None, "DA_RUT"):
            allowed.append("RESUBMIT_RETURN" if previous else "REQUEST_RETURN")
        elif previous:
            allowed.append("TRACK_RETURN")
    return OrderSummary(
        order_type=order.loai_don, id=order.id, customer_id=order.nguoi_dung_id, name=order.ten_nguoi_nhan,
        order_code=order.ma_don_hang, status=order.trang_thai, total=order.tong_tien,
        created_at=order.ngay_dat.replace(tzinfo=UTC),
        refund_status=(payment.refund_review or "REFUND_REVIEW") if payment and order.trang_thai == "DA_HUY" and payment.phuong_thuc == "STRIPE" and payment.trang_thai == "THANH_CONG" else None,
        payment_status=payment.trang_thai if payment else None,
        payment_method=payment.phuong_thuc if payment else None,
        version=events[-1].id if events else 0, allowed_actions=allowed, delivery_reported=reported,
        delivery_conclusion=next(iter(receipts.values())).ket_luan if receipts else None,
    )


def search(db: Session, owner: int | None, filters: OrderFilters) -> OrderPage:
    rows, total, stats = repo.list_orders(db, owner, filters)
    ids = [order.id for order in rows]
    events = defaultdict(list)
    for row in repo.history(db, ids):
        if row.trang_thai_cu != row.trang_thai_moi:
            events[row.don_hang_id].append(row)
    payments = repo.payment_records(db, ids)
    reports = reported_links(db, rows)
    receipts = delivery.by_order(db, [r.id for r in rows if r.trang_thai in {"DA_GIAO", "HOAN_THANH", "HOAN_HANG"}])
    returns = return_repo.latest_statuses(db, rows) if owner is not None else {}
    lines = defaultdict(list)
    for line in repo.page_items(db, ids):
        lines[line.don_hang_id].append(purchased_item(line, receipts[line.don_hang_id].get(line.id)))
    return OrderPage(
        page=filters.page, page_size=filters.page_size, total=total, stats=stats,
        items=[ListedOrder(
            **summary(row, payments.get(row.id), events[row.id], owner is None, reports, returns, receipts[row.id]).model_dump(),
            items=lines[row.id],
        ) for row in rows],
    )


def purchased_item(row, receipt=None):
    snapshot = row.mo_ta_bien_the
    discount = row.giam_gia_moi_sp * (row.so_luong_duoc_giam or row.so_luong)
    return PurchasedItem(
        reported_received=receipt.khach_da_nhan if receipt else None,
        verified_received=receipt.da_xac_minh if receipt else None,
        id=row.id, variant_id=row.bien_the_id, name=row.ten_san_pham, sku=row.ma_sku,
        gift_quantity=snapshot.get("giftQuantity", 0), quantity=row.so_luong, label=snapshot.get("variant", snapshot.get("label")),
        image=snapshot.get("image"), design_summary=snapshot.get("designSummary"),
        work_status=row.trang_thai_cang_day, unit_price=row.don_gia,
        discount=discount, line_total=row.so_luong * row.don_gia - discount,
    )


def detail(db: Session, order_id: int, owner: int | None) -> OrderDetail:
    row = repo.order_by_id(db, order_id, owner)
    payment = repo.payment_records(db, [order_id]).get(order_id)
    events = [e for e in repo.history(db, [order_id]) if e.trang_thai_cu != e.trang_thai_moi]
    returns = return_repo.latest_statuses(db, [row]) if owner is not None else {}
    receipts = delivery.by_order(db, [order_id])[order_id]
    return OrderDetail(
        **summary(row, payment, events, owner is None, reported_links(db, [row]), returns, receipts).model_dump(),
        gift_reason=row.ly_do_tang if owner is None else None, creator_id=row.nguoi_tao_id if owner is None else None,
        address=row.dia_chi_giao_hang, phone=row.so_dien_thoai, email=row.email_nhan,
        note=row.ghi_chu, subtotal=row.tien_hang, discount=row.tien_giam, shipping=row.phi_van_chuyen,
        items=[purchased_item(line, receipts.get(line.id)) for line in repo.items(db, order_id)],
        history=timeline(events, owner is None),
    )


def change_status(
    db: Session, order_id: int, actor: int, version: int, target: str,
    *, admin: bool = False, reason: str | None = None,
    all_received_and_resalable: bool = False, confirmed_items=None,
) -> OrderResult:
    order = repo.order_by_id(db, order_id, None if admin else actor, lock=True)
    events = timeline(repo.history(db, [order_id], lock=True), admin)
    if version != (events[-1].id if events else 0):
        raise HTTPException(409, "Đơn đã thay đổi. Vui lòng tải lại đơn.")
    payment = repo.payment_records(db, [order_id], lock=True).get(order_id)
    if target not in actions(order, payment, admin):
        raise HTTPException(409, "Không thể chuyển trạng thái đơn hàng.")
    if target == "HOAN_THANH" and not admin:
        delivery.check_confirmation(db, order.id, version, confirmed_items)
    if target == "HOAN_HANG" and not (reason and all_received_and_resalable):
        raise HTTPException(422, "Cần lý do và xác nhận đã nhận đủ, kiểm tra toàn bộ hàng đủ điều kiện bán lại.")
    if target in {"DA_HUY", "GIAO_THAT_BAI"} and not reason:
        raise HTTPException(422, "Cần ghi lý do hủy đơn hoặc giao thất bại.")
    now = datetime.now(UTC).replace(tzinfo=None)
    if target == "DA_HUY":
        request_review(db, order_id, order.ma_don_hang)
    if target in {"DA_HUY", "DA_XAC_NHAN", "DANG_GIAO", "HOAN_HANG"}:
        lines = repo.items(db, order_id, lock=True)
        if target == "DANG_GIAO":
            if any(line.trang_thai_cang_day in {"CHO_CANG", "DANG_CANG"} for line in lines):
                raise HTTPException(409, "Cần hoàn tất dịch vụ vợt trước khi giao.")
        else:
            adjust_stock(db, order, lines, actor, target, now)
            if target in {"DA_HUY", "HOAN_HANG"}:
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
