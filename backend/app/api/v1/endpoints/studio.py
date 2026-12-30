from collections import Counter
from datetime import timedelta
from typing import Annotated, Literal
from uuid import UUID, uuid4

from app.api.v1.endpoints.auth import current, database, now, require, staff
from app.models.catalog import Brand, Category, Product, ProductImage, ProductVariant
from app.models.shop import (
    studio_defaults,
    cart_items,
    carts,
    inventory_history,
    order_history,
    order_items,
    orders,
    payments,
    reservations,
)
from app.repositories import cart
from app.services import cod, studio
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, insert, select, update
from sqlalchemy.orm import Session, selectinload, load_only

router = APIRouter()
DB = Annotated[Session, Depends(database)]
Customer = Annotated[dict, Depends(current)]
Staff = Annotated[dict, Depends(require(*staff))]
states = {
    "CHO_XAC_NHAN": "Chờ xác nhận",
    "DA_XAC_NHAN": "Đã xác nhận",
    "DANG_DONG_GOI": "Đang chuẩn bị",
    "DANG_GIAO": "Đang giao",
    "DA_GIAO": "Đã giao",
    "HOAN_THANH": "Hoàn thành",
    "DA_HUY": "Đã hủy",
}


Price = Annotated[int, Field(ge=0, le=10000000, strict=True)]


class Defaults(BaseModel):
    fee: Price
    gripFee: Price


@router.get("/defaults")
def get_defaults(db: DB):
    return studio.defaults(db)


@router.put("/defaults")
def save_defaults(body: Defaults, db: DB, actor: Staff):
    from sqlalchemy.dialects.mysql import insert as mysql_insert

    values = dict(phi_cang_day=body.fee, phi_quan_can=body.gripFee)
    db.execute(mysql_insert(studio_defaults).values(id=1, **values).on_duplicate_key_update(**values))
    db.commit()
    return body


class Settings(BaseModel):
    fee: Price | None = None
    gripFee: Price | None = None
    minimum: float = Field(gt=0, le=99, multiple_of=0.5)
    maximum: float = Field(gt=0, le=99, multiple_of=0.5)


@router.get("/settings")
def list_settings(db: DB, actor: Staff):
    image = (
        select(ProductImage.url)
        .where(ProductImage.product_id == Product.id)
        .order_by(ProductImage.is_cover.desc(), ProductImage.position, ProductImage.id)
        .limit(1).scalar_subquery()
    )
    query = (
        select(Product, Brand.name, image)
        .join(Product.category).join(Product.brand)
        .where(Category.name == "Vợt cầu lông")
        .options(load_only(Product.slug, Product.name, Product.specifications),
                 selectinload(Product.variants).load_only(ProductVariant.sku))
        .order_by(Product.name, Product.id)
    )
    return [
        dict(id=p.slug, name=p.name, brand=brand, image=cover,
             sku=" ".join(v.sku for v in p.variants),
             settings=dict(fee=p.specifications.get("phi_cang_day"), gripFee=p.specifications.get("phi_quan_can"),
                           minimum=p.specifications["muc_cang_min_kg"], maximum=p.specifications["muc_cang_max_kg"])
             if studio.configured(p.specifications) else None)
        for p, brand, cover in db.execute(query)
    ]


@router.delete("/settings/{slug}")
def delete_settings(slug: str, db: DB, actor: Staff):
    product = db.scalar(select(Product).where(Product.slug == slug).with_for_update())
    if not product or product.category.name != "Vợt cầu lông":
        raise HTTPException(404, "Không tìm thấy mẫu vợt.")
    product.specifications = {
        k: v for k, v in product.specifications.items() if k not in studio.SETTING_KEYS
    }
    db.commit()
    return {"deleted": True}


@router.put("/settings/{slug}")
def settings(slug: str, body: Settings, db: DB, actor: Staff):
    product = db.scalar(select(Product).where(Product.slug == slug).with_for_update())
    if (
        not product
        or product.category.name != "Vợt cầu lông"
        or body.minimum > body.maximum
    ):
        raise HTTPException(422, "Kiểm tra mẫu vợt và giới hạn căng.")
    product.specifications = {
        **{k: v for k, v in product.specifications.items() if k not in studio.SETTING_KEYS},
        **({"phi_cang_day": str(body.fee)} if body.fee is not None else {}),
        **({"phi_quan_can": str(body.gripFee)} if body.gripFee is not None else {}),
        "muc_cang_min_kg": str(body.minimum),
        "muc_cang_max_kg": str(body.maximum),
    }
    db.commit()
    return {"saved": True}


class Line(BaseModel):
    id: int = Field(gt=0, le=2**63 - 1)
    quantity: int = Field(gt=0)
    price: int = Field(ge=0)


class Checkout(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    key: UUID
    items: list[Line] = Field(min_length=1, max_length=100)
    name: str = Field(min_length=1, max_length=150)
    phone: str = Field(pattern=r"^[0-9+ ()-]{9,15}$")
    address: str = Field(min_length=3, max_length=500)
    note: str = Field(default="", max_length=255)


def lock_skus(db, ids):
    return {
        v.id: v
        for v in db.scalars(
            select(ProductVariant)
            .where(ProductVariant.id.in_(ids))
            .order_by(ProductVariant.id)
            .with_for_update()
        )
    }


@router.post("/checkout")
def checkout(body: Checkout, db: DB, user: Customer):
    uid = int(user["id"])
    cid = db.scalar(
        select(carts.c.id).where(carts.c.nguoi_dung_id == uid).with_for_update()
    )
    key = "studio-" + str(body.key)
    existing = db.scalar(
        select(orders.c.ma_don_hang)
        .where(orders.c.nguoi_dung_id == uid, orders.c.khoa_xac_nhan == key)
        .with_for_update()
    )
    if existing:
        return {"id": existing}
    wanted = {i.id: i for i in body.items}
    lines = db.execute(
        select(cart_items)
        .where(cart_items.c.gio_hang_id == cid, cart_items.c.id.in_(wanted))
        .with_for_update()
    ).all()
    if len(lines) != len(body.items) or not any(l.bien_the_day_id or l.bien_the_quan_can_id for l in lines):
        raise HTTPException(409, "Chọn lại thiết kế trong giỏ hàng.")
    need = Counter()
    for line in lines:
        for sku in studio.components(line):
            need[sku] += line.so_luong
    lock_skus(db, list(need))
    rows, available = studio.stock(db, list(need), True)
    if any(q > available.get(i, 0) for i, q in need.items()):
        raise HTTPException(409, "Vợt hoặc phụ kiện không còn đủ tồn kho.")
    images = cart.image_urls(db, {v.product_id for v in rows.values()})
    prices = studio.defaults(db, lock=True)
    subtotal = 0
    details = []
    for line in lines:
        v = rows[line.bien_the_id]
        price = v.price
        snapshot = {
            "productId": v.slug,
            "variant": v.label,
            "image": images.get((v.product_id, v.variant_id))
            or images.get((v.product_id, None)),
        }
        options = {}
        if line.bien_the_day_id or line.bien_the_quan_can_id:
            string, grip = (
                rows.get(line.bien_the_day_id),
                rows.get(line.bien_the_quan_can_id),
            )
            studio.validate(v, string, grip, line)
            charges = studio.fees(v, string, grip, prices)
            price += sum(charges.values())
            snapshot.update(
                designSummary=studio.summary(line, string, grip),
                stringSku=string.sku if string else None,
                gripSku=grip.sku if grip else None,
            )
            options = {
                k: line._mapping[k]
                for k in (
                    "bien_the_day_id",
                    "bien_the_quan_can_id",
                    "muc_cang_kg",
                    "mau_day",
                    "mau_quan_can",
                    "ghi_chu",
                )
            }
            options.update(**charges, trang_thai_cang_day="CHO_CANG")
        if (price, line.so_luong) != (wanted[line.id].price, wanted[line.id].quantity):
            raise HTTPException(
                409, "Giá hoặc số lượng đã đổi. Hãy kiểm tra lại giỏ hàng."
            )
        subtotal += price * line.so_luong
        details.append(
            dict(
                bien_the_id=v.variant_id,
                ten_san_pham=v.name,
                ma_sku=v.sku,
                mo_ta_bien_the=snapshot,
                so_luong=line.so_luong,
                don_gia=price,
                **options,
            )
        )
    code = "BL-RS-" + uuid4().hex[:12].upper()
    shipping = 0 if subtotal >= 2000000 else 30000
    oid = db.execute(
        insert(orders).values(
            nguoi_dung_id=uid,
            ma_don_hang=code,
            khoa_xac_nhan=key,
            ten_nguoi_nhan=body.name,
            so_dien_thoai=body.phone,
            dia_chi_giao_hang=body.address,
            email_nhan=user["email"],
            tien_hang=subtotal,
            phi_van_chuyen=shipping,
            tong_tien=subtotal + shipping,
            ghi_chu=body.note,
            trang_thai="CHO_XAC_NHAN",
            ngay_dat=now(),
        )
    ).lastrowid
    for item in details:
        lid = db.execute(insert(order_items).values(don_hang_id=oid, **item)).lastrowid
        db.execute(
            insert(reservations).values(
                chi_tiet_don_hang_id=lid,
                so_luong=item["so_luong"],
                trang_thai="DANG_GIU",
                ngay_giu=now(),
                het_han_luc=now() + timedelta(days=1),
            )
        )
    db.execute(
        insert(order_history).values(
            don_hang_id=oid, nguoi_cap_nhat_id=uid, trang_thai_moi="CHO_XAC_NHAN"
        )
    )
    cod.create_cod(db, oid, actor_id=uid)
    db.execute(
        delete(cart_items).where(
            cart_items.c.gio_hang_id == cid, cart_items.c.id.in_(wanted)
        )
    )
    cart.touch(db, cid)
    db.commit()
    return {"id": code}


def studio_orders():
    return select(orders).where(orders.c.khoa_xac_nhan.like("studio-%"))


def report(db, query):
    result = {}
    query = query.add_columns(
        select(payments.c.trang_thai)
        .where(payments.c.don_hang_id == orders.c.id, payments.c.phuong_thuc == "COD")
        .limit(1)
        .scalar_subquery()
        .label("cod_status")
    )
    for o in db.execute(query.order_by(orders.c.id.desc())):
        result[o.id] = {
            "id": o.ma_don_hang,
            "name": o.ten_nguoi_nhan,
            "phone": o.so_dien_thoai,
            "address": o.dia_chi_giao_hang,
            "note": o.ghi_chu or "",
            "total": o.tong_tien,
            "date": o.ngay_dat.isoformat() + "Z",
            "status": states.get(o.trang_thai, o.trang_thai),
            "payment": "Thanh toán khi nhận hàng",
            "paymentStatus": "Đã thanh toán"
            if o.cod_status == "THANH_CONG"
            else "Chưa thanh toán",
            "items": [],
        }
    if result:
        for l in db.execute(
            select(order_items)
            .where(order_items.c.don_hang_id.in_(result))
            .order_by(order_items.c.id)
        ):
            result[l.don_hang_id]["items"].append(
                dict(
                    **l.mo_ta_bien_the,
                    key=str(l.id),
                    sku=l.ma_sku,
                    name=l.ten_san_pham,
                    quantity=l.so_luong,
                    unitPrice=l.don_gia,
                    extraPrice=0,
                    lineTotal=l.don_gia * l.so_luong,
                    work=l.trang_thai_cang_day,
                    fee=l.phi_cang_day if l.bien_the_day_id else None,
                    gripFee=(l.phi_quan_can or 0) if l.bien_the_quan_can_id else None,
                    stringPrice=l.gia_day,
                    gripPrice=l.gia_quan_can,
                )
            )
    return list(result.values())


@router.get("/orders")
def mine(db: DB, user: Customer):
    return report(db, studio_orders().where(orders.c.nguoi_dung_id == int(user["id"])))


@router.get("/queue")
def queue(db: DB, actor: Staff, page: int = 1, work: str | None = None):
    q = studio_orders()
    if work:
        q = q.where(
            orders.c.trang_thai != "DA_HUY",
            orders.c.id.in_(
                select(order_items.c.don_hang_id).where(
                    order_items.c.trang_thai_cang_day == work
                )
            ),
        )
    return report(db, q.limit(20).offset(max(0, page - 1) * 20))


@router.patch("/queue/{code}/items/{line_id}")
def progress(
    code: str,
    line_id: int,
    stage: Literal["DANG_CANG", "HOAN_THANH"],
    db: DB,
    actor: Staff,
):
    order = db.execute(
        studio_orders().where(orders.c.ma_don_hang == code).with_for_update()
    ).first()
    previous = "CHO_CANG" if stage == "DANG_CANG" else "DANG_CANG"
    if (
        not order
        or order.trang_thai not in ("DA_XAC_NHAN", "DANG_DONG_GOI")
        or not db.execute(
            update(order_items)
            .where(
                order_items.c.id == line_id,
                order_items.c.don_hang_id == order.id,
                order_items.c.trang_thai_cang_day == previous,
            )
            .values(trang_thai_cang_day=stage)
        ).rowcount
    ):
        raise HTTPException(409, "Hãy kiểm tra lại trạng thái đơn và tiến độ dịch vụ.")
    db.commit()
    return {"stage": stage}


@router.patch("/orders/{code}")
def transition(code: str, stage: str, db: DB, user: Customer):
    uid = int(user["id"])
    q = studio_orders().where(orders.c.ma_don_hang == code)
    if stage == "HOAN_THANH" or user["permission"] not in staff:
        if stage not in ("DA_HUY", "HOAN_THANH"):
            raise HTTPException(403, "Không đủ quyền.")
        q = q.where(orders.c.nguoi_dung_id == uid)
    order = db.execute(q.with_for_update()).first()
    if not order:
        raise HTTPException(404, "Không tìm thấy đơn.")
    old = order.trang_thai
    if stage == "THU_COD":
        try:
            cod.confirm_cod_collected(db, order.id)
        except cod.CodError as err:
            raise HTTPException(err.status_code, str(err)) from err
        db.commit()
        return {"stage": stage}
    flow = {
        "CHO_XAC_NHAN": "DA_XAC_NHAN",
        "DA_XAC_NHAN": "DANG_DONG_GOI",
        "DANG_DONG_GOI": "DANG_GIAO",
        "DANG_GIAO": "DA_GIAO",
        "DA_GIAO": "HOAN_THANH",
    }
    cancel = stage == "DA_HUY" and old in (
        "CHO_XAC_NHAN",
        "DA_XAC_NHAN",
        "DANG_DONG_GOI",
    )
    if not cancel and flow.get(old) != stage:
        raise HTTPException(409, "Trạng thái đơn không hợp lệ.")
    lines = db.execute(
        select(order_items)
        .where(order_items.c.don_hang_id == order.id)
        .with_for_update()
    ).all()
    if stage == "DANG_GIAO" and any(
        l.trang_thai_cang_day in ("CHO_CANG", "DANG_CANG") for l in lines
    ):
        raise HTTPException(409, "Cần hoàn tất dịch vụ vợt trước khi giao.")
    if cancel or stage == "DA_XAC_NHAN":
        need = Counter()
        for line in lines:
            for sku in studio.components(line):
                need[sku] += line.so_luong
        variants = lock_skus(db, list(need))
        held = old == "CHO_XAC_NHAN"
        if db.execute(
            update(reservations)
            .where(
                reservations.c.chi_tiet_don_hang_id.in_([l.id for l in lines]),
                reservations.c.trang_thai == ("DANG_GIU" if held else "DA_TRU"),
            )
            .values(trang_thai="DA_NHA" if cancel else "DA_TRU")
        ).rowcount != len(lines):
            raise HTTPException(409, "Kiểm tra lại lượng hàng đã giữ.")
        if not (cancel and held):
            for i, qty in need.items():
                v = variants[i]
                delta = qty if cancel else -qty
                if v.stock + delta < 0:
                    raise HTTPException(409, "Không đủ hàng.")
                db.execute(
                    insert(inventory_history).values(
                        bien_the_id=i,
                        nguoi_thuc_hien_id=uid,
                        loai_giao_dich="HOAN" if cancel else "XUAT",
                        so_luong_truoc=v.stock,
                        so_luong_thay_doi=delta,
                        so_luong_sau=v.stock + delta,
                        ly_do=code,
                    )
                )
                v.stock += delta
        if cancel:
            db.execute(
                update(payments)
                .where(
                    payments.c.don_hang_id == order.id,
                    payments.c.trang_thai == "DANG_CHO",
                )
                .values(trang_thai="HET_HAN")
            )
    if stage == "HOAN_THANH" and not db.scalar(
        select(payments.c.id)
        .where(
            payments.c.don_hang_id == order.id, payments.c.trang_thai == "THANH_CONG"
        )
        .with_for_update()
    ):
        raise HTTPException(409, "Cửa hàng chưa xác nhận thu COD.")
    db.execute(
        update(orders)
        .where(orders.c.id == order.id)
        .values(trang_thai=stage, ngay_cap_nhat=now())
    )
    db.execute(
        insert(order_history).values(
            don_hang_id=order.id,
            nguoi_cap_nhat_id=uid,
            trang_thai_cu=old,
            trang_thai_moi=stage,
        )
    )
    db.commit()
    return {"stage": stage}
