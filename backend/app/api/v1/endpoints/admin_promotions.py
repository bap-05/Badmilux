from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, Field, StringConstraints
from sqlalchemy import delete, insert, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import require, staff
from app.dependencies.database import get_db
from app.models.catalog import Product, ProductVariant
from app.models.shop import order_items, product_promotions, promotions, variant_promotions

router = APIRouter(dependencies=[Depends(require(*staff))])
Database = Annotated[Session, Depends(get_db)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
Code = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


class Rule(BaseModel):
    slug: str
    variant: str = ""
    rate: int | None = Field(None, ge=0, le=9007199254740991)
    limit: int | None = Field(None, ge=1, le=999999)


class Campaign(BaseModel):
    name: Name
    code: Code
    kind: Literal["PHAN_TRAM", "SO_TIEN"] = "PHAN_TRAM"
    value: int | None = Field(None, ge=1, le=9007199254740991)
    start: AwareDatetime
    end: AwareDatetime
    scope: Literal["all", "list"]
    enabled: bool
    rules: list[Rule]


@router.get("")
def campaigns(db: Database):
    records = {}
    for row in db.execute(select(promotions).order_by(promotions.c.id.desc())).mappings():
        records[row.id] = dict(id=row.id, name=row.ten_khuyen_mai, code=row.ma_khuyen_mai,
            value=row.gia_tri, kind=row.loai_giam, start=row.bat_dau.replace(tzinfo=timezone.utc),
            end=row.ket_thuc.replace(tzinfo=timezone.utc), enabled=row.trang_thai,
            scope="all" if row.pham_vi == "TOAN_CUA_HANG" else "list", rules=[])
    for table in (product_promotions, variant_promotions):
        c = table.c
        query = select(c.khuyen_mai_id, Product.slug, c.gia_tri_giam_rieng, c.so_luong_gioi_han)
        if table is product_promotions:
            query = query.join_from(table, Product, c.san_pham_id == Product.id)
        else:
            query = query.add_columns(ProductVariant.label).join_from(table, ProductVariant,
                c.bien_the_id == ProductVariant.id).join(Product, Product.id == ProductVariant.product_id)
        for pid, slug, rate, limit, *variant in db.execute(query):
            records[pid]["rules"].append(dict(slug=slug, rate=rate, limit=limit, variant=variant[0] if variant else ""))
    return list(records.values())


def save(db, body, pid=None):
    start, end = (d.astimezone(timezone.utc).replace(tzinfo=None) for d in (body.start, body.end))
    if start >= end or (body.scope == "list" and not body.rules):
        raise HTTPException(422, "Kiểm tra thời gian và danh sách sản phẩm.")
    with db.begin():
        existing = db.execute(select(promotions).order_by(promotions.c.id).with_for_update()).mappings().all()
        current = next((r for r in existing if r.id == pid), None)
        if pid and not current:
            raise HTTPException(404, "Không tìm thấy khuyến mãi.")
        if body.kind == "PHAN_TRAM" and (
            (body.value or 0) > 100 or any((r.rate or 0) > 100 for r in body.rules)
        ):
            raise HTTPException(422, "Mức giảm phần trăm tối đa là 100%.")
        for row in existing:
            if row.id == pid:
                continue
            if row.ma_khuyen_mai.casefold() == body.code.casefold():
                raise HTTPException(409, "Mã ưu đãi đã tồn tại.")
            if body.enabled and row.trang_thai and start < row.ket_thuc and row.bat_dau < end:
                raise HTTPException(409, "Trùng lịch với chương trình " + row.ten_khuyen_mai)
        slugs = {r.slug for r in body.rules}
        products = dict(db.execute(select(Product.slug, Product.id).where(Product.slug.in_(slugs))).all())
        variants = {(slug, label): vid for slug, label, vid in db.execute(
            select(Product.slug, ProductVariant.label, ProductVariant.id).join(ProductVariant)
            .where(Product.slug.in_(slugs)))}
        rules = {(r.slug, r.variant): r for r in body.rules}
        if slugs != products.keys() or len(rules) != len(body.rules) or any(
                key not in variants for key in rules if key[1]):
            raise HTTPException(422, "Sản phẩm hoặc biến thể không hợp lệ.")
        if body.value is None:
            if body.scope == "all" or any(
                (slug, "") not in rules or rules[slug, ""].rate is None
                for slug in slugs if not all(k in rules and rules[k].rate is not None for k in variants if k[0] == slug)
            ):
                raise HTTPException(422, "Cần mức giảm chung hoặc mức riêng cho từng sản phẩm.")
        values = dict(ten_khuyen_mai=body.name, ma_khuyen_mai=body.code, loai_giam=body.kind,
            gia_tri=body.value or min((r.rate for r in body.rules if r.rate), default=1), bat_dau=start, ket_thuc=end, trang_thai=body.enabled,
            pham_vi="TOAN_CUA_HANG" if body.scope == "all" else "DANH_SACH")
        if current:
            db.execute(update(promotions).where(promotions.c.id == pid).values(**values))
            for table in (product_promotions, variant_promotions):
                db.execute(delete(table).where(table.c.khuyen_mai_id == pid))
        else:
            pid = db.execute(insert(promotions).values(**values)).inserted_primary_key[0]
        for slug in slugs:
            rule = rules.get((slug, ""))
            rate = rule.rate if rule else None
            db.execute(insert(product_promotions).values(khuyen_mai_id=pid, san_pham_id=products[slug],
                gia_tri_giam_rieng=rate, so_luong_gioi_han=rule.limit if rule else None))
        for key, rule in rules.items():
            if key[1]:
                db.execute(insert(variant_promotions).values(khuyen_mai_id=pid, bien_the_id=variants[key],
                    gia_tri_giam_rieng=rule.rate, so_luong_gioi_han=rule.limit))
    return {"id": pid}


def persist(db, body, pid=None):
    try:
        return save(db, body, pid)
    except IntegrityError:
        raise HTTPException(409, "Mã ưu đãi hoặc quy tắc áp dụng bị trùng.")


@router.post("", status_code=201)
def create(body: Campaign, db: Database):
    return persist(db, body)


@router.put("/{pid}")
def edit(pid: int, body: Campaign, db: Database):
    return persist(db, body, pid)


@router.delete("/{pid}", status_code=204)
def remove(pid: int, db: Database):
    try:
        with db.begin():
            if db.scalar(select(order_items.c.id).where(order_items.c.khuyen_mai_id == pid).limit(1)):
                raise HTTPException(409, "Đơn hàng đã dùng ưu đãi này. Hãy tạm dừng chương trình.")
            if not db.execute(delete(promotions).where(promotions.c.id == pid)).rowcount:
                raise HTTPException(404, "Không tìm thấy khuyến mãi.")
    except IntegrityError:
        raise HTTPException(409, "Khuyến mãi đang được sử dụng.")
