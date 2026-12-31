from collections import Counter
from datetime import UTC, datetime
from hashlib import sha256

from fastapi import HTTPException
from sqlalchemy import insert, select, update

from app.models.returns import cases, events, lines, photos
from app.models.shop import inventory_history, order_history, orders
from app.repositories import orders as repo, returns as records
from app.schemas.returns import Action, Decision, Inspection, Submit
from app.services.order_management import order_link, reported_links, return_window
from app.services import delivery_receipts as delivery
from app.services.order_stock import lock_skus
from app.services.return_images import sanitize
from app.services.return_pricing import PriceMismatch, amount, check_cap, net


def now():
    return datetime.now(UTC).replace(tzinfo=None)


def iso(value):
    return value.isoformat() + "Z" if value else None


def require(condition, message, code=409):
    if not condition:
        raise HTTPException(code, message)


def product(row):
    return dict(orderItemId=row.id, sku=row.ma_sku, name=row.ten_san_pham,
                giftQuantity=row.mo_ta_bien_the.get("giftQuantity", 0),
                design=row.mo_ta_bien_the.get("designSummary"), quantity=row.so_luong)


def summary(row):
    return dict(id=row.id, status=row.trang_thai, version=row.phien_ban,
                createdAt=iso(row.ngay_tao), expiresAt=iso(row.han_tra),
                amount=row.tien_de_nghi, refundStatus=row.ket_qua_hoan)


def context(db, order, previous, lock=False):
    history = repo.history(db, [order.id], lock=lock)
    changes = [h for h in history if h.trang_thai_cu != h.trang_thai_moi]
    last = changes[-1] if changes else None
    items = repo.items(db, order.id, lock=lock)
    payment = repo.payment_records(db, [order.id], lock=lock).get(order.id)
    receipts = delivery.by_order(db, [order.id], lock=lock)[order.id]
    reported = bool(receipts) or order_link(order) in reported_links(db, [order], lock=lock)
    unresolved = reported and (not delivery.verified(receipts) or set(receipts) != {i.id for i in items})
    deadline, blocked = return_window(order, payment, changes, unresolved, now())
    if previous and previous[0].trang_thai != "DA_RUT":
        blocked = "Đơn đã có yêu cầu trả hàng. Vui lòng xem kết quả bên dưới."
    products = []
    for item in items:
        limit = 0 if blocked else item.so_luong
        if limit and receipts:
            limit = min(limit, receipts[item.id].da_xac_minh)
        products.append(dict(**product(item), returnableQuantity=limit))
    return dict(orderCode=order.ma_don_hang, version=last.id if last else 0,
                expiresAt=iso(deadline), blocked=blocked, items=products,
                requests=[summary(r) for r in previous]), payment, deadline


def eligibility(db, order_id, owner):
    order = repo.order_by_id(db, order_id, owner)
    return context(db, order, records.by_order(db, order_id))[0]


def index(items):
    result = {item.order_item_id: item for item in items}
    require(len(result) == len(items), "Dòng sản phẩm bị lặp.", 422)
    return result


def submit(db, order_id, owner, body: Submit):
    require(body.received, "Chỉ yêu cầu trả sản phẩm đã nhận.", 422)
    requested = index(body.items)
    repo.order_by_id(db, order_id, owner)
    images = [sanitize(value) for value in body.images]
    fingerprint = sha256(body.model_dump_json().encode()).hexdigest()
    order = repo.order_by_id(db, order_id, owner, lock=True)
    previous = records.by_order(db, order_id, lock=True)
    key = str(body.request_key)
    for row in previous:
        if row.khoa_gui == key:
            require(row.noi_dung_bam == fingerprint, "Khóa gửi đã dùng cho nội dung khác.")
            return dict(id=row.id)
    data, payment, deadline = context(db, order, previous, lock=True)
    if data["blocked"]:
        raise HTTPException(409, data["blocked"])
    require(data["version"] == body.version, "Đơn hàng đã thay đổi.")
    bought = {r["orderItemId"]: r["returnableQuantity"] for r in data["items"]}
    require(all(line.quantity <= bought.get(i, 0) for i, line in requested.items()),
            "Sản phẩm hoặc số lượng không hợp lệ.", 422)
    stamp = now()
    require(stamp < deadline, "Đã hết thời hạn trả hàng.")
    case_id = db.execute(insert(cases).values(
        don_hang_id=order_id, nguoi_gui_id=owner, thanh_toan_id=payment.id, khoa_gui=key,
        noi_dung_bam=fingerprint, trang_thai="CHO_DUYET", phien_ban=1,
        han_tra=deadline, ngay_tao=stamp, ngay_cap_nhat=stamp,
    )).lastrowid
    db.execute(insert(lines), [dict(yeu_cau_id=case_id, dong_don_id=i, yeu_cau=v.quantity,
                                    ly_do=v.reason, ghi_chu=v.note) for i, v in requested.items()])
    for image in images:
        db.execute(insert(photos).values(yeu_cau_id=case_id, nguoi_gui_id=owner, anh_webp=image, ngay_tao=stamp))
    db.execute(insert(events).values(yeu_cau_id=case_id, nguoi_xu_ly_id=owner, den="CHO_DUYET",
                                     ket_qua={}, khoa=key, ngay_tao=stamp))
    db.commit()
    return dict(id=case_id)


def detail(db, case_id, owner):
    row = records.case(db, case_id, owner)
    order = repo.order_by_id(db, row.don_hang_id, owner)
    items = {r.id: r for r in repo.items(db, order.id)}
    entries = records.case_lines(db, row.id)
    history = db.execute(select(events).where(events.c.yeu_cau_id == row.id).order_by(events.c.id))
    return {
        **summary(row), "orderId": order.id, "orderCode": order.ma_don_hang,
        "orderStatus": order.trang_thai,
        "paymentId": row.thanh_toan_id if owner is None else None,
        "history": [dict(status=h.den, at=iso(h.ngay_tao), actorId=h.nguoi_xu_ly_id if owner is None else None)
                    for h in history],
        "images": list(db.scalars(select(photos.c.id).where(photos.c.yeu_cau_id == row.id))),
        "items": [dict(**product(items[l.dong_don_id]), requested=l.yeu_cau, reason=l.ly_do, note=l.ghi_chu,
                       approved=l.duyet, decisionReason=l.ly_do_duyet, received=l.thuc_nhan,
                       accepted=l.chap_nhan, restock=l.nhap_kho if owner is None else None,
                       inspectionReason=l.ly_do_kiem, amount=l.tien_de_nghi) for l in entries],
    }


def sync_refund_result(db, *, case_id, order_id, payment_id, reference, value, status):
    """Called only by the trusted payment service after reconciliation, in its transaction.

    One stable reference per case across retries. Never starts a transfer or changes stock.
    """
    require(status in {"DANG_CHO", "THAT_BAI", "THANH_CONG"} and isinstance(reference, str)
            and 0 < len(reference.strip()) <= 128, "Kết quả đối soát không hợp lệ.", 422)
    case = records.case(db, case_id, lock=True)
    require(case.don_hang_id == order_id and case.thanh_toan_id == payment_id
            and case.trang_thai == "DA_KIEM_NHAN" and case.tien_de_nghi == value and value > 0,
            "Kết quả thanh toán không khớp hồ sơ.")
    require(case.ma_giao_dich in (None, reference), "Mã đối soát đã thay đổi.")
    if case.ket_qua_hoan == status:
        return
    require(case.ket_qua_hoan != "THANH_CONG", "Giao dịch đã hoàn tất.")
    db.execute(update(cases).where(cases.c.id == case.id).values(
        ket_qua_hoan=status, ma_giao_dich=reference, ngay_cap_nhat=now()))


def review(db, entries, body):
    selection = index(body.items)
    require(selection.keys() == {l.dong_don_id for l in entries}, "Cần xét từng dòng yêu cầu.", 422)
    for line in entries:
        choice = selection[line.dong_don_id]
        require(choice.approved <= line.yeu_cau, "Vượt số lượng yêu cầu.", 422)
        require(choice.approved == line.yeu_cau or choice.reason, "Hãy ghi lý do cho phần bị từ chối.", 422)
        db.execute(update(lines).where(lines.c.id == line.id).values(
            duyet=choice.approved, ly_do_duyet=choice.reason))
    approved = sum(v.approved for v in selection.values())
    if not approved:
        return "TU_CHOI"
    return "DUYET_TOAN_BO" if approved == sum(l.yeu_cau for l in entries) else "DUYET_MOT_PHAN"


def receive(db, case, order, entries, actor, body, stamp):
    inspected = index(body.items)
    required = {l.dong_don_id for l in entries if l.duyet}
    require(inspected.keys() == required, "Cần kiểm nhận đúng các dòng đã duyệt.", 422)
    originals = {r.id: r for r in repo.items(db, order.id, lock=True)}
    payment = repo.payment_records(db, [order.id], lock=True).get(order.id)
    require(payment and payment.id == case.thanh_toan_id and payment.trang_thai == "THANH_CONG"
            and payment.so_tien == order.tong_tien
            and sum(net(r) for r in originals.values()) == order.tong_tien - order.phi_van_chuyen,
            "Dữ liệu giá chưa khớp. Cần đối soát trước khi kiểm nhận.")
    stock = Counter()
    total = 0
    for line in entries:
        if not line.duyet:
            continue
        v = inspected[line.dong_don_id]
        original = originals[line.dong_don_id]
        require(v.restock <= v.accepted <= min(v.received, line.duyet),
                "Kiểm tra số lượng nhận, chấp nhận và nhập kho.", 422)
        require((v.accepted == line.duyet == v.received) or v.reason,
                "Cần ghi lý do khi nhận lệch hoặc có phần không được chấp nhận.", 422)
        value = amount(original, v.accepted)
        total += value
        if v.restock:
            stock[original.bien_the_id] += v.restock
        db.execute(update(lines).where(lines.c.id == line.id).values(
            thuc_nhan=v.received, chap_nhan=v.accepted, nhap_kho=v.restock,
            ly_do_kiem=v.reason, tien_de_nghi=value))
    # The order lock serializes inspection. Count every existing unsettled proposal conservatively.
    reserved = sum(c.tien_de_nghi or 0 for c in records.by_order(db, order.id, lock=True) if c.id != case.id)
    check_cap(payment.so_tien, reserved, total)
    variants = lock_skus(db, sorted(stock)) if stock else {}
    require(len(variants) == len(stock), "Thiếu biến thể để nhập kho.")
    for sku, variant in variants.items():
        require(variant.stock + stock[sku] < 2**31, "Tồn kho vượt giới hạn.")
        db.execute(insert(inventory_history).values(
            bien_the_id=sku, nguoi_thuc_hien_id=actor, loai_giao_dich="HOAN",
            so_luong_truoc=variant.stock, so_luong_thay_doi=stock[sku],
            so_luong_sau=variant.stock + stock[sku], ly_do=f"Trả hàng #{case.id} · {order.ma_don_hang}",
            ngay_thuc_hien=stamp))
        variant.stock += stock[sku]
    if all(i in inspected and inspected[i].accepted == r.so_luong for i, r in originals.items()):
        db.execute(update(orders).where(orders.c.id == order.id).values(trang_thai="HOAN_HANG", ngay_cap_nhat=stamp))
        db.execute(insert(order_history).values(
            don_hang_id=order.id, nguoi_cap_nhat_id=actor, trang_thai_cu="HOAN_THANH",
            trang_thai_moi="HOAN_HANG", ghi_chu=f"Trả hàng #{case.id}", ngay_thay_doi=stamp))
    return total


def change(db, case_id, actor, body: Action):
    admin = isinstance(body, (Decision, Inspection))
    owner = None if admin else actor
    initial = records.case(db, case_id, owner)
    order = repo.order_by_id(db, initial.don_hang_id, owner, lock=True)
    case = records.case(db, case_id, owner, lock=True)
    key = str(body.request_key)
    payload = dict(action=type(body).__name__, data=body.model_dump(mode="json"))
    old = db.execute(select(events).where(events.c.yeu_cau_id == case_id, events.c.khoa == key)
                     .with_for_update()).first()
    if old:
        require(old.nguoi_xu_ly_id == actor and old.ket_qua == payload, "Khóa thao tác đã được sử dụng.")
        return dict(id=case.id)
    require(case.phien_ban == body.version and order.trang_thai == "HOAN_THANH",
            "Hồ sơ hoặc đơn hàng đã thay đổi.")
    stamp = now()
    entries = records.case_lines(db, case.id, lock=True)
    values = {}
    if isinstance(body, Inspection):
        require(case.trang_thai in ("DUYET_TOAN_BO", "DUYET_MOT_PHAN"), "Hồ sơ chưa sẵn sàng kiểm nhận.")
        try:
            values["tien_de_nghi"] = receive(db, case, order, entries, actor, body, stamp)
        except PriceMismatch as exc:
            raise HTTPException(409, str(exc)) from exc
        target = "DA_KIEM_NHAN"
    else:
        require(case.trang_thai == "CHO_DUYET", "Yêu cầu không còn chờ duyệt.")
        target = review(db, entries, body) if admin else "DA_RUT"
    db.execute(update(cases).where(cases.c.id == case.id).values(
        trang_thai=target, phien_ban=case.phien_ban + 1, ngay_cap_nhat=stamp, **values))
    db.execute(insert(events).values(yeu_cau_id=case.id, nguoi_xu_ly_id=actor, tu=case.trang_thai,
                                     den=target, ket_qua=payload, khoa=key, ngay_tao=stamp))
    db.commit()
    return dict(id=case.id)
