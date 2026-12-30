import re
import unicodedata

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.catalog import Brand, Category, Product
from app.schemas.admin_catalog import AdminBrandResponse, BrandInput, CategoryInput, CategoryResponse
from app.services.admin_products import transaction
from app.services.catalog_images import upload_webp


def category_slug(name: str, used: set[str]) -> str:
    normalized = unicodedata.normalize("NFKD", name.lower().replace("đ", "d"))
    ascii_name = normalized.encode("ascii", "ignore").decode()
    base = re.sub("[^a-z0-9]+", "-", ascii_name).strip("-")[:100].rstrip("-") or "danh-muc"
    slug = base
    number = 1
    while slug in used:
        number += 1
        suffix = f"-{number}"
        slug = base[:100 - len(suffix)] + suffix
    return slug


def save_category(db: Session, data: CategoryInput, entry_id: int | None = None):
    with transaction(db, "Mã danh mục đã tồn tại. Vui lòng thử lại."):
        # Serialize edits to the tree so two simultaneous moves cannot form a cycle.
        entries = db.scalars(select(Category).order_by(Category.id).with_for_update()).all()
        by_id = {c.id: c for c in entries}
        if entry_id is not None and entry_id not in by_id:
            raise HTTPException(404, "Không tìm thấy danh mục.")
        duplicate = select(Category.id).where(Category.name == data.name, Category.id != entry_id)
        if db.scalar(duplicate) is not None:
            raise HTTPException(409, "Tên danh mục đã tồn tại.")
        parent_id = data.parent_id
        seen = {entry_id}
        while parent_id is not None:
            if parent_id in seen:
                raise HTTPException(422, "Không thể chọn chính danh mục hoặc danh mục con làm cha.")
            if parent_id not in by_id:
                raise HTTPException(422, "Danh mục cha không tồn tại.")
            seen.add(parent_id)
            parent_id = by_id[parent_id].parent_id
        if entry_id is None:
            entry = Category(slug=category_slug(data.name, {c.slug for c in entries}))
            db.add(entry)
        else:
            entry = by_id[entry_id]
        entry.name = data.name
        entry.parent_id = data.parent_id
        entry.active = data.active
        entry.description = data.description or None
        db.flush()
        saved = CategoryResponse.model_validate(entry)
    return saved


def brands(db: Session, entry_id: int | None = None):
    query = (
        select(Brand, func.count(Product.id))
        .outerjoin(Product, Product.brand_id == Brand.id)
        .group_by(Brand.id)
        .order_by(Brand.name)
    )
    if entry_id is not None:
        query = query.where(Brand.id == entry_id)
    return [
        AdminBrandResponse(
            id=b.id, name=b.name, description=b.description, logo_url=b.logo_url,
            active=b.active, product_count=count,
        )
        for b, count in db.execute(query)
    ]


def save_brand(db: Session, data: BrandInput, entry_id: int | None = None):
    with transaction(db, "Tên thương hiệu đã tồn tại."):
        if entry_id is None:
            brand = Brand()
        else:
            brand = db.get(Brand, entry_id, with_for_update=True)
            if brand is None:
                raise HTTPException(404, "Không tìm thấy thương hiệu.")
        duplicate = select(Brand.id).where(Brand.name == data.name, Brand.id != entry_id)
        if db.scalar(duplicate) is not None:
            raise HTTPException(409, "Tên thương hiệu đã tồn tại.")
        logo = data.logo_url
        if logo and logo.startswith("data:"):
            logo = upload_webp(logo, "badmilux/brands")
        brand.name = data.name
        brand.description = data.description or None
        brand.active = data.active
        brand.logo_url = logo
        db.add(brand)
        db.flush()
        saved = brands(db, brand.id)[0]
    return saved


def delete_entry(db: Session, model: type[Brand] | type[Category], entry_id: int):
    with transaction(db, "Dữ liệu đang được sử dụng. Hãy ẩn thay vì xóa."):
        entry = db.get(model, entry_id, with_for_update=True)
        if entry is None:
            raise HTTPException(404, "Không tìm thấy bản ghi.")
        if model is Category and db.scalar(select(Category.id).where(Category.parent_id == entry_id)):
            raise HTTPException(409, "Danh mục còn danh mục con. Hãy di chuyển chúng trước khi xóa.")
        column = Product.category_id if model is Category else Product.brand_id
        if db.scalar(select(Product.id).where(column == entry_id).limit(1)):
            raise HTTPException(409, "Còn sản phẩm liên kết. Bạn có thể ẩn hoặc chuyển sản phẩm trước.")
        db.delete(entry)
