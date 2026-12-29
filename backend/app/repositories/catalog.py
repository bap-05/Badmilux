from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.catalog import Brand, Category, Product, ProductVariant, ProductView
from app.models.shop import order_items, reservations


def public_products():
    return select(Product).where(
        Product.active.is_(True),
        Product.brand.has(Brand.active.is_(True)),
        Product.category.has(Category.active.is_(True)),
        Product.variants.any(ProductVariant.active.is_(True)),
    )


def public_details():
    return public_products().options(
        selectinload(Product.brand),
        selectinload(Product.category),
        selectinload(Product.variants.and_(ProductVariant.active.is_(True))),
        selectinload(Product.images),
    )


def get_product(session: Session, slug: str) -> Product | None:
    return session.scalar(public_details().where(Product.slug == slug))


def list_products(session: Session) -> list[Product]:
    return list(session.scalars(public_details().order_by(Product.featured.desc(), Product.id)))


def reserved_quantities(
    session: Session, variant_ids: list[int], *, lock: bool = False
) -> dict[int, int]:
    statement = (
        select(order_items.c.bien_the_id, func.sum(reservations.c.so_luong))
        .join_from(reservations, order_items, reservations.c.chi_tiet_don_hang_id == order_items.c.id)
        .where(reservations.c.trang_thai == "DANG_GIU", order_items.c.bien_the_id.in_(variant_ids))
        .group_by(order_items.c.bien_the_id)
    )
    if lock:
        # A cart mutation needs the latest reservations even after waiting on another writer.
        statement = statement.with_for_update(read=True)
    return {variant_id: int(quantity) for variant_id, quantity in session.execute(statement)}


def get_product_for_update(session: Session, slug: str) -> Product | None:
    return session.scalar(public_products().where(Product.slug == slug).with_for_update())


def find_view_for_update(session: Session, product_id: int, visit_id: UUID) -> ProductView | None:
    return session.get(ProductView, (product_id, visit_id), with_for_update=True)
