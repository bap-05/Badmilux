from collections import Counter

from app.models.catalog import ProductVariant
from app.models.shop import cart_items, payments, studio_defaults
from app.repositories import cart, catalog
from fastapi import HTTPException
from sqlalchemy import or_, select, update


def close_pending_cod(db, order_id):
    db.execute(update(payments).where(
        payments.c.don_hang_id == order_id,
        payments.c.phuong_thuc == "COD",
        payments.c.trang_thai == "DANG_CHO",
    ).values(trang_thai="HET_HAN"))


def components(line):
    return [
        v
        for v in (line.bien_the_id, line.bien_the_day_id, line.bien_the_quan_can_id)
        if v
    ]


def configuration(d):
    if not d:
        return {}
    return {
        "bien_the_day_id": d.stringId,
        "bien_the_quan_can_id": d.gripId,
        "mau_day": d.stringColor,
        "mau_quan_can": d.gripColor,
        "muc_cang_kg": d.tension,
        "ghi_chu": d.note or None,
    }


def stock(db, ids, lock=False):
    query = (
        cart.variant_details()
        .where(ProductVariant.id.in_(ids))
        .order_by(ProductVariant.id)
    )
    if lock:
        query = query.with_for_update(read=True)
    rows = {v.variant_id: v for v in db.execute(query)}
    held = catalog.reserved_quantities(db, list(ids), lock=lock)
    return rows, {
        i: max(0, v.stock - held.get(i, 0)) if v.on_sale else 0 for i, v in rows.items()
    }


def is_grip(name, category):
    return category == "Quấn cán" or (
        category == "Phụ kiện"
        and any(word in name.lower() for word in ("grap", "grip", "quấn cán"))
    )


LIMIT_KEYS = ("muc_cang_min_kg", "muc_cang_max_kg")
SETTING_KEYS = ("phi_cang_day", "phi_quan_can", *LIMIT_KEYS)


def defaults(db, lock=False):
    query = select(studio_defaults)
    if lock:
        query = query.with_for_update(read=True)
    row = db.execute(query).first()
    return dict(fee=row.phi_cang_day, gripFee=row.phi_quan_can) if row else dict(fee=80000, gripFee=0)


def rates(specs, prices):
    return (int(specs.get("phi_cang_day", prices["fee"])),
            int(specs.get("phi_quan_can", prices["gripFee"])))


def configured(specs):
    return all(specs.get(key) is not None for key in LIMIT_KEYS)


def validate(racket, string, grip, config):
    if racket.category != "Vợt cầu lông" or not (string or grip) or (string and string.category != "Dây cước"):
        raise HTTPException(422, "Vui lòng chọn đúng vợt và dây cước.")
    if grip and not is_grip(grip.name, grip.category):
        raise HTTPException(422, "Quấn cán không hợp lệ.")
    if bool(grip) != bool(config.mau_quan_can):
        raise HTTPException(422, "Kiểm tra màu quấn cán.")
    for v, color in [(string, config.mau_day), (grip, config.mau_quan_can)]:
        if v and (not color or (v.color and v.color != color)):
            raise HTTPException(409, "Màu đã chọn không khớp với SKU.")
    specs = racket.specifications
    if not configured(specs):
        raise HTTPException(409, "Mẫu vợt không còn hỗ trợ căng dây.")
    if bool(string) != bool(config.muc_cang_kg) or bool(string) != bool(config.mau_day):
        raise HTTPException(422, "Kiểm tra dây và mức căng.")
    if string and (
        not float(specs["muc_cang_min_kg"])
        <= float(config.muc_cang_kg)
        <= float(specs["muc_cang_max_kg"])
    ):
        raise HTTPException(422, "Mức căng ngoài khoảng cho phép của vợt.")


def fees(racket, string, grip, prices):
    fee, grip_fee = rates(racket.specifications, prices)
    return {
        "gia_day": string.price if string else 0,
        "gia_quan_can": grip.price if grip else 0,
        "phi_cang_day": fee if string else 0,
        "phi_quan_can": grip_fee if grip else 0,
    }


def summary(line, string, grip):
    parts = [
        f"Dây {string.name} ({string.label}) · {line.mau_day} · {line.muc_cang_kg} kg"
    ] if string else []
    if grip:
        parts.append(f"Quấn cán {grip.name} ({grip.label}) · {line.mau_quan_can}")
    if line.ghi_chu:
        parts.append(f"Ghi chú: {line.ghi_chu}")
    return " — ".join(parts)


def check_parts(db, cart_id, variant_id, quantity, line_id, config):
    from types import SimpleNamespace

    item = SimpleNamespace(bien_the_id=variant_id, **config)
    ids = components(item)
    c = cart_items.c
    query = select(cart_items).where(
        c.gio_hang_id == cart_id,
        or_(
            c.bien_the_id.in_(ids),
            c.bien_the_day_id.in_(ids),
            c.bien_the_quan_can_id.in_(ids),
        ),
    )
    need = Counter({i: quantity for i in ids})
    for other in db.execute(query.with_for_update()):
        if other.id != line_id:
            for i in components(other):
                need[i] += other.so_luong
    rows, available = stock(db, ids, True)
    if any(i not in rows for i in ids):
        raise HTTPException(404, "Không tìm thấy biến thể phụ kiện.")
    for i in ids:
        if need[i] > available.get(i, 0):
            raise HTTPException(
                409,
                f"{rows[i].name} chỉ còn {available[i]} sản phẩm. Kiểm tra các dòng trong giỏ.",
            )
    if item.bien_the_day_id or item.bien_the_quan_can_id:
        validate(
            rows[variant_id],
            rows.get(item.bien_the_day_id),
            rows.get(item.bien_the_quan_can_id),
            item,
        )
