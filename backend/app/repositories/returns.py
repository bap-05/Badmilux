from fastapi import HTTPException
from sqlalchemy import func, inspect, or_, select

from app.models.returns import cases, lines
from app.models.shop import orders


def latest_statuses(db, rows):
    ids = [r.id for r in rows if r.trang_thai in ("HOAN_THANH", "HOAN_HANG")]
    if not ids or not inspect(db.connection()).has_table(cases.name):
        return {}
    result = dict.fromkeys(ids)
    query = select(cases.c.don_hang_id, cases.c.trang_thai).where(
        cases.c.don_hang_id.in_(ids)).order_by(cases.c.id)
    result.update(db.execute(query).all())
    return result


def case(db, case_id, owner=None, lock=False):
    query = select(cases).where(cases.c.id == case_id)
    if owner is not None:
        query = query.where(cases.c.nguoi_gui_id == owner)
    row = db.execute(query.with_for_update() if lock else query).first()
    if row is None:
        raise HTTPException(404, "Không tìm thấy yêu cầu trả hàng.")
    return row


def by_order(db, order_id, lock=False):
    query = select(cases).where(cases.c.don_hang_id == order_id).order_by(cases.c.id.desc())
    return db.execute(query.with_for_update() if lock else query).all()


def case_lines(db, case_id, lock=False):
    query = select(lines).where(lines.c.yeu_cau_id == case_id).order_by(lines.c.dong_don_id)
    return db.execute(query.with_for_update() if lock else query).all()


def search(db, q, status, page):
    query = select(cases, orders.c.ma_don_hang).join(orders, cases.c.don_hang_id == orders.c.id)
    if q:
        query = query.where(or_(orders.c.ma_don_hang.contains(q, autoescape=True),
                                cases.c.id == (int(q) if q.isascii() and q.isdigit() and len(q) < 19 else -1)))
    if status:
        query = query.where(cases.c.trang_thai == status)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.execute(query.order_by(cases.c.id.desc()).limit(20).offset((page - 1) * 20))
    return dict(total=total, items=[dict(id=r.id, orderCode=r.ma_don_hang, status=r.trang_thai,
                                        createdAt=r.ngay_tao.isoformat() + "Z") for r in rows])
