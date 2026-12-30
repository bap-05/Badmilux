from sqlalchemy import and_, delete, func, insert, select, update
from sqlalchemy.dialects.mysql import insert as mysql_insert
from sqlalchemy.orm import Session

from app.models.catalog import Brand, Category, Product, ProductImage, ProductVariant
from app.models.shop import cart_items, carts
from app.repositories.catalog import visible_category_ids


def get_or_create_cart_for_update(session: Session, owner_id: int) -> int:
    # Serialize first additions on the unique owner key. Return the same ID on either path.
    statement = mysql_insert(carts).values(nguoi_dung_id=owner_id)
    result = session.execute(
        statement.on_duplicate_key_update(id=func.last_insert_id(carts.c.id), ngay_cap_nhat=func.now())
    )
    return result.lastrowid


def line_for_variant(session: Session, cart_id: int, variant_id: int):
    return session.execute(
        select(cart_items)
        .where(
            cart_items.c.gio_hang_id == cart_id, cart_items.c.bien_the_id == variant_id,
            cart_items.c.bien_the_day_id.is_(None), cart_items.c.muc_cang_kg.is_(None),
            cart_items.c.bien_the_quan_can_id.is_(None),
            func.coalesce(cart_items.c.mau_day, "") == "",
            func.coalesce(cart_items.c.mau_quan_can, "") == "",
            func.coalesce(cart_items.c.ghi_chu, "") == "",
        )
        .with_for_update()
    ).first()


def owned_line_for_update(session: Session, owner_id: int, line_id: int):
    # Always lock the cart before its lines, including on update and removal.
    cart_id = session.scalar(
        select(carts.c.id).where(carts.c.nguoi_dung_id == owner_id).with_for_update()
    )
    if cart_id is None:
        return None
    return session.execute(
        select(cart_items)
        .where(cart_items.c.gio_hang_id == cart_id, cart_items.c.id == line_id)
        .with_for_update()
    ).first()


def variant_details():
    # Include inactive items so owners can still see and remove them.
    return (
        select(
            ProductVariant.id.label("variant_id"), ProductVariant.sku, ProductVariant.label,
            ProductVariant.price, ProductVariant.stock, Product.id.label("product_id"),
            Product.slug, Product.name, Category.name.label("category"), Product.specifications,
            ProductVariant.color, ProductVariant.specifications.label("options"),
            and_(ProductVariant.active, Product.active, Brand.active,
                 Category.id.in_(visible_category_ids())).label("on_sale"),
        )
        .select_from(ProductVariant)
        .join(Product, Product.id == ProductVariant.product_id)
        .join(Brand, Brand.id == Product.brand_id)
        .join(Category, Category.id == Product.category_id)
    )


def variant_for_update(session: Session, variant_id: int):
    return session.execute(
        variant_details().where(ProductVariant.id == variant_id).with_for_update(read=True)
    ).first()


def list_lines(session: Session, owner_id: int):
    return session.execute(
        variant_details()
        .add_columns(cart_items.c.id.label("line_id"), cart_items.c.so_luong.label("quantity"),
                     cart_items.c.bien_the_day_id, cart_items.c.bien_the_quan_can_id,
                     cart_items.c.muc_cang_kg, cart_items.c.mau_day, cart_items.c.mau_quan_can,
                     cart_items.c.ghi_chu)
        .join(cart_items, cart_items.c.bien_the_id == ProductVariant.id)
        .join(carts, carts.c.id == cart_items.c.gio_hang_id)
        .where(carts.c.nguoi_dung_id == owner_id)
        .order_by(cart_items.c.id)
    ).all()


def image_urls(session: Session, product_ids: set[int]) -> dict[tuple[int, int | None], str]:
    images = session.scalars(
        select(ProductImage)
        .where(ProductImage.product_id.in_(product_ids))
        .order_by(ProductImage.is_cover.desc(), ProductImage.position, ProductImage.id)
    )
    urls = {}
    for image in images:
        urls.setdefault((image.product_id, image.variant_id), image.url)
        if image.is_cover:
            urls[image.product_id, None] = image.url
    return urls


def add_line(session: Session, cart_id: int, variant_id: int, quantity: int) -> None:
    session.execute(insert(cart_items).values(
        gio_hang_id=cart_id, bien_the_id=variant_id, so_luong=quantity,
    ))


def set_quantity(session: Session, cart_id: int, line_id: int, quantity: int) -> None:
    session.execute(
        update(cart_items)
        .where(cart_items.c.gio_hang_id == cart_id, cart_items.c.id == line_id)
        .values(so_luong=quantity)
    )


def delete_line(session: Session, cart_id: int, line_id: int) -> None:
    session.execute(
        delete(cart_items).where(cart_items.c.gio_hang_id == cart_id, cart_items.c.id == line_id)
    )


def touch(session: Session, cart_id: int) -> None:
    session.execute(update(carts).where(carts.c.id == cart_id).values(ngay_cap_nhat=func.now()))
