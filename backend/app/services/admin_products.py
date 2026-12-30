from collections import defaultdict
from contextlib import contextmanager

from fastapi import HTTPException
from sqlalchemy import delete, func, insert, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.models.catalog import Brand, Category, Product, ProductImage, ProductVariant
from app.models.shop import admin_log, inventory_history
from app.repositories.catalog import reserved_quantities, visible_category_ids
from app.services.stock_alerts import notify_stock_drop
from app.schemas.admin_products import ProductInput, StockInput, VariantInput


@contextmanager
def transaction(db: Session, conflict: str):
    try:
        with db.begin():
            yield
    except IntegrityError as exc:
        raise HTTPException(409, conflict) from exc
    db.expire_all()


def find_product(db: Session, product_id: int) -> Product:
    product = db.get(Product, product_id, with_for_update=True)
    if product is None:
        raise HTTPException(404, "Không tìm thấy sản phẩm.")
    return product


def find_variant(db: Session, product_id: int, variant_id: int) -> ProductVariant:
    variant = db.scalar(select(ProductVariant).where(
        ProductVariant.id == variant_id, ProductVariant.product_id == product_id
    ).with_for_update())
    if variant is None:
        raise HTTPException(404, "Không tìm thấy biến thể của sản phẩm.")
    return variant


def draft_ids(db: Session, ids: list[int]) -> set[int]:
    # san_pham.trang_thai controls visibility. The last publication event
    # distinguishes an unpublished draft from a deliberately hidden product.
    log = admin_log.c
    latest = select(func.max(log.id)).where(
        log.doi_tuong == "san_pham", log.doi_tuong_id.in_(ids),
        log.hanh_dong.in_(["draft", "hidden", "active"]),
    ).group_by(log.doi_tuong_id)
    return set(db.scalars(select(log.doi_tuong_id).where(
        log.id.in_(latest), log.hanh_dong == "draft"
    )))


def read_products(db: Session, product_id: int | None = None) -> list[dict]:
    query = select(Product).options(
        selectinload(Product.variants), selectinload(Product.images),
        selectinload(Product.category), selectinload(Product.brand),
    ).order_by(Product.id.desc())
    if product_id is not None:
        query = query.where(Product.id == product_id)
    products = db.scalars(query).all()
    if product_id is not None and not products:
        raise HTTPException(404, "Không tìm thấy sản phẩm.")
    drafts = draft_ids(db, [p.id for p in products if not p.active])
    ids = [v.id for p in products for v in p.variants]
    held = reserved_quantities(db, ids)
    history = defaultdict(list)
    movements = select(inventory_history).where(
        inventory_history.c.bien_the_id.in_(ids)
    ).order_by(inventory_history.c.id.desc())
    for row in db.execute(movements):
        history[row.bien_the_id].append(dict(
            date=row.ngay_thuc_hien, delta=row.so_luong_thay_doi,
            operation=row.loai_giao_dich, before=row.so_luong_truoc,
            after=row.so_luong_sau, note=row.ly_do,
        ))
    result = []
    for p in products:
        result.append(dict(
            id=p.id, slug=p.slug, name=p.name, description=p.description,
            category_id=p.category_id, category=p.category.name,
            brand_id=p.brand_id, brand=p.brand.name, tag=p.tag,
            featured=p.featured, specifications=p.specifications,
            status="active" if p.active else "draft" if p.id in drafts else "hidden",
            images=[dict(id=i.id, url=i.url, variant_id=i.variant_id, cover=i.is_cover)
                    for i in p.images],
            variants=[dict(
                id=v.id, sku=v.sku, label=v.label, price=v.price, original_price=v.original_price,
                stock=v.stock, held=held.get(v.id, 0), active=v.active, color=v.color,
                weight=v.weight, size=v.size, specifications=v.specifications or {},
                history=history[v.id],
            ) for v in p.variants],
        ))
    return result


def set_cover(db: Session, product: Product, cover_id: int):
    cover = next((i for i in product.images if i.id == cover_id), None)
    if cover is None:
        raise HTTPException(422, "Ảnh đại diện không thuộc sản phẩm này.")
    if cover.is_cover:
        return
    # Legacy seed galleries have shared images. Migration 0008 requires a SKU
    # for every cover, so reuse its copy or attach it to a gallery with room.
    if cover.variant_id is None:
        selected = next((i for i in product.images if i.variant_id and i.url == cover.url), None)
        if selected is None:
            for variant in product.variants:
                gallery = [i for i in product.images if i.variant_id == variant.id]
                if len(gallery) < 4:
                    selected = ProductImage(
                        product_id=product.id, variant_id=variant.id, url=cover.url,
                        position=max((i.position for i in gallery), default=-1) + 1,
                    )
                    break
        if selected is None:
            raise HTTPException(422, "Hãy chọn ảnh của biến thể hoặc tạo chỗ trống trong thư viện.")
        cover = selected
    for image in product.images:
        image.is_cover = False
    db.flush()
    cover.is_cover = True
    db.add(cover)


def save_product(db: Session, actor: int, body: ProductInput, product_id: int | None = None):
    with transaction(db, "Đường dẫn sản phẩm đã tồn tại."):
        p = find_product(db, product_id) if product_id is not None else Product(active=False)
        category = db.get(Category, body.category_id)
        brand = db.get(Brand, body.brand_id)
        if not category or not brand:
            raise HTTPException(422, "Danh mục hoặc thương hiệu không tồn tại.")
        visible = db.scalar(select(Category.id).where(
            Category.id == category.id, Category.id.in_(visible_category_ids())
        ))
        if (not visible and category.id != p.category_id) or (
            not brand.active and brand.id != p.brand_id
        ):
            raise HTTPException(422, "Danh mục hoặc thương hiệu đã bị ẩn.")
        if body.status == "active":
            if not visible or not brand.active:
                raise HTTPException(422, "Chỉ mở bán với danh mục và thương hiệu đang hoạt động.")
            if not p.active:
                active = [v for v in p.variants if v.active]
                held = reserved_quantities(db, [v.id for v in active], lock=True)
                if sum(max(v.stock - held.get(v.id, 0), 0) for v in active) < 2:
                    raise HTTPException(422, "Cần ít nhất 2 sản phẩm khả dụng để mở bán.")
        if body.cover_id is not None:
            set_cover(db, p, body.cover_id)
        for key, value in body.model_dump(exclude={"status", "cover_id"}).items():
            if key == "specifications":
                from app.services.studio import SETTING_KEYS
                value = {k: v for k, v in value.items() if k not in SETTING_KEYS}
                value.update({k: v for k, v in (p.specifications or {}).items() if k in SETTING_KEYS})
            setattr(p, key, value)
        p.active = body.status == "active"
        db.add(p)
        db.flush()
        saved_id = p.id
        db.execute(insert(admin_log).values(
            nguoi_thuc_hien_id=actor, doi_tuong="san_pham", doi_tuong_id=saved_id,
            hanh_dong=body.status, noi_dung=p.name,
        ))
    return read_products(db, saved_id)[0]


def delete_product(db: Session, product_id: int):
    with transaction(db, "Sản phẩm có dữ liệu liên quan. Hãy tạm ẩn để giữ lịch sử."):
        product = find_product(db, product_id)
        if any(v.stock for v in product.variants):
            raise HTTPException(409, "Sản phẩm còn tồn kho. Hãy tạm ẩn thay vì xóa.")
        db.execute(delete(ProductVariant).where(ProductVariant.product_id == product_id))
        db.execute(delete(Product).where(Product.id == product_id))


def save_variant(db: Session, product_id: int, body: VariantInput, variant_id: int | None = None):
    with transaction(db, "SKU hoặc tên biến thể đã tồn tại."):
        p = find_product(db, product_id)
        variant = (find_variant(db, product_id, variant_id) if variant_id is not None
                   else ProductVariant(product_id=product_id, stock=0))
        for key, value in body.model_dump(exclude={"images"}).items():
            setattr(variant, key, value)
        db.add(variant)
        db.flush()
        current = [i for i in p.images if i.variant_id == variant.id]
        if body.images != [i.url for i in current]:
            cover = next((i.url for i in current if i.is_cover), None)
            others = [i for i in p.images if i.variant_id != variant.id]
            if p.active and current and not others and not body.images:
                raise HTTPException(422, "Hãy thêm ảnh thay thế trước khi xóa ảnh cuối cùng.")
            for image in current:
                db.delete(image)
            db.flush()
            if cover not in body.images:
                cover = None
                if not any(i.is_cover for i in others):
                    if body.images:
                        cover = body.images[0]
                    else:
                        fallback = next((i for i in others if i.variant_id is not None), None)
                        if fallback:
                            fallback.is_cover = True
            for index, url in enumerate(body.images):
                db.add(ProductImage(product_id=product_id, variant_id=variant.id,
                                    url=url, position=index, is_cover=url == cover))
        if p.active and not any(v.active for v in p.variants):
            p.active = False
    return read_products(db, product_id)[0]


def adjust_stock(db: Session, actor: int, product_id: int, variant_id: int, body: StockInput):
    with transaction(db, "Không thể ghi nhận giao dịch kho."):
        product = find_product(db, product_id)
        v = find_variant(db, product_id, variant_id)
        if body.expected_stock != v.stock:
            raise HTTPException(409, "Tồn kho đã thay đổi. Hãy tải lại trước khi cập nhật.")
        after = {
            "Nhập hàng": v.stock + body.quantity,
            "Xuất thủ công": v.stock - body.quantity,
            "Kiểm kê": body.quantity,
        }[body.operation]
        held = reserved_quantities(db, [v.id], lock=True).get(v.id, 0)
        if after == v.stock or not held <= after <= 2147483647:
            raise HTTPException(422, "Kiểm tra số lượng và tồn kho đang giữ cho đơn hàng.")
        db.execute(insert(inventory_history).values(
            bien_the_id=v.id, nguoi_thuc_hien_id=actor, loai_giao_dich=body.operation,
            so_luong_truoc=v.stock, so_luong_thay_doi=after - v.stock,
            so_luong_sau=after, ly_do=body.note or None,
        ))
        notify_stock_drop(db, product, v, after)
        v.stock = after
    return read_products(db, product_id)[0]
