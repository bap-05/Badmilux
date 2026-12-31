from collections import defaultdict
from datetime import UTC, datetime

from fastapi import HTTPException
from sqlalchemy import insert, inspect, select, update

from app.models.delivery import receipts
from app.models.shop import orders
from app.repositories import orders as repo


def available(db):
    return inspect(db.connection()).has_table(receipts.name)


def by_order(db, ids, *, lock=False):
    result = defaultdict(dict)
    if ids and available(db):
        query = select(receipts).where(receipts.c.don_hang_id.in_(ids))
        for row in db.execute(query.with_for_update() if lock else query):
            result[row.don_hang_id][row.dong_don_id] = row
    return result


def quantities(items, lines):
    values = {i.order_item_id: i.received for i in items}
    if (len(values) != len(items) or len(values) != len(lines)
            or any(line.id not in values or values[line.id] > line.so_luong for line in lines)):
        raise HTTPException(422, "Ghi đúng số lượng nhận của từng dòng trong đơn.")
    return values


def record(db, order, body):
    if not available(db):
        if body.items is not None:
            raise HTTPException(503, "Chưa hỗ trợ báo giao thiếu theo sản phẩm.")
        return ""
    lines = repo.items(db, order.id, lock=True)
    values = (quantities(body.items, lines) if body.items is not None
              else {line.id: 0 for line in lines})
    if all(values[line.id] == line.so_luong for line in lines):
        raise HTTPException(422, "Bạn đã nhận đủ số lượng của đơn.")
    db.execute(insert(receipts), [
        dict(don_hang_id=order.id, dong_don_id=line.id, lan_giao_id=body.version,
             nguoi_bao_id=order.nguoi_dung_id, khach_da_nhan=values[line.id], mo_ta=body.description)
        for line in lines
    ])
    if not any(values.values()):
        return ""
    return "\n" + "\n".join(
        f"#{line.id} · {line.ma_sku} · Đã nhận {values[line.id]}/{line.so_luong}" for line in lines
    )


def pending(db, q, page):
    if not available(db):
        raise HTTPException(503, "Môi trường này chưa hỗ trợ xác minh giao hàng.")
    pending_ids = select(receipts.c.don_hang_id).where(receipts.c.da_xac_minh.is_(None))
    query = select(orders.c.id, orders.c.ma_don_hang).where(
        orders.c.id.in_(pending_ids), orders.c.trang_thai == "DA_GIAO")
    if q:
        query = query.where(orders.c.ma_don_hang.contains(q, autoescape=True))
    rows = db.execute(query.order_by(orders.c.id).limit(11).offset((page - 1) * 10)).all()
    ids = [r.id for r in rows[:10]]
    records = by_order(db, ids)
    grouped = {}
    for row in rows[:10]:
        if not records[row.id]:
            continue
        first = next(iter(records[row.id].values()))
        if first.da_xac_minh is None:
            grouped[row.id] = dict(orderId=row.id, orderCode=row.ma_don_hang, version=first.lan_giao_id,
                                   description=first.mo_ta, createdAt=first.ngay_tao.isoformat() + "Z", items=[])
    for item in repo.page_items(db, ids):
        if item.don_hang_id in grouped:
            record = records[item.don_hang_id][item.id]
            grouped[item.don_hang_id]["items"].append(dict(
                orderItemId=item.id, name=item.ten_san_pham, sku=item.ma_sku, quantity=item.so_luong,
                design=item.mo_ta_bien_the.get("designSummary"), reported=record.khach_da_nhan))
    return dict(items=list(grouped.values()), hasMore=len(rows) > 10)


def verify(db, order_id, actor, body):
    order = repo.order_by_id(db, order_id, None, lock=True)
    records = by_order(db, [order_id], lock=True)[order_id]
    lines = repo.items(db, order_id, lock=True)
    if (order.trang_thai != "DA_GIAO" or not records or set(records) != {line.id for line in lines}
            or any(r.lan_giao_id != body.version for r in records.values())):
        raise HTTPException(409, "Không có báo cáo phù hợp với lần giao này.")
    if order.nguoi_dung_id == actor:
        raise HTTPException(403, "Không được tự xác minh đơn của mình.")
    values = quantities(body.items, lines)
    if not any(values.values()):
        raise HTTPException(422, "Khách chưa nhận được hàng. Giữ báo cáo mở để tiếp tục xử lý giao hàng.")
    if any(r.da_xac_minh is not None for r in records.values()):
        if all(r.nguoi_xac_minh_id == actor and r.da_xac_minh == values[i] and r.ket_luan == body.conclusion
               for i, r in records.items()):
            return
        raise HTTPException(409, "Báo cáo đã được xác minh.")
    now = datetime.now(UTC).replace(tzinfo=None)
    for i, row in records.items():
        db.execute(update(receipts).where(receipts.c.id == row.id).values(
            da_xac_minh=values[i], nguoi_xac_minh_id=actor, ket_luan=body.conclusion, ngay_xac_minh=now))
    db.commit()


def verified(records):
    return bool(records) and all(r.da_xac_minh is not None for r in records.values()) and any(
        r.da_xac_minh for r in records.values())


def check_confirmation(db, order_id, version, items):
    records = by_order(db, [order_id], lock=True)[order_id]
    if not records and items is None:
        return
    if not items or not verified(records):
        raise HTTPException(409, "Vui lòng chờ xác minh và xác nhận lại số lượng từng sản phẩm.")
    values = quantities(items, repo.items(db, order_id, lock=True))
    if (values.keys() != records.keys() or
            any(r.lan_giao_id != version or r.da_xac_minh != values[i] for i, r in records.items())):
        raise HTTPException(409, "Số lượng chưa khớp kết quả xác minh của cửa hàng.")
