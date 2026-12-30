from uuid import UUID

from app.models.catalog import Brand, Category, Product, ProductVariant, ProductView
from app.models.shop import order_items, reservations
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload


def visible_category_ids():
    # Starting at visible roots preserves a child's own state when its parent is hidden.
    tree = select(Category.id).where(
        Category.parent_id.is_(None), Category.active.is_(True)
    ).cte("visible_categories", recursive=True)
    tree = tree.union_all(
        select(Category.id).join(tree, Category.parent_id == tree.c.id)
        .where(Category.active.is_(True))
    )
    return select(tree.c.id)


def public_products():
    return select(Product).where(
        Product.active.is_(True),
        Product.brand.has(Brand.active.is_(True)),
        Product.category_id.in_(visible_category_ids()),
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


def list_products(session: Session, category: str | None = None) -> list[Product]:
    query = public_details()
    if category:
        branch = select(Category.id).where(
            Category.name == category, Category.active.is_(True)
        ).cte("selected_category_branch", recursive=True)
        branch = branch.union_all(
            select(Category.id).join(branch, Category.parent_id == branch.c.id)
            .where(Category.active.is_(True))
        )
        query = query.where(Product.category_id.in_(select(branch.c.id)))
    return list(session.scalars(query.order_by(Product.featured.desc(), Product.id)))


def reserved_quantities(
    session: Session, variant_ids: list[int], *, lock: bool = False
) -> dict[int, int]:
    ids = set(variant_ids)
    parts = (
        order_items.c.bien_the_id,
        order_items.c.bien_the_day_id,
        order_items.c.bien_the_quan_can_id,
    )
    statement = (
        select(*parts, reservations.c.so_luong)
        .join_from(
            reservations,
            order_items,
            reservations.c.chi_tiet_don_hang_id == order_items.c.id,
        )
        .where(
            reservations.c.trang_thai == "DANG_GIU", or_(*(c.in_(ids) for c in parts))
        )
    )
    if lock:
        statement = statement.with_for_update(read=True)
    totals = {}
    for *components, qty in session.execute(statement):
        for sku in components:
            if sku in ids:
                totals[sku] = totals.get(sku, 0) + qty
    return totals


def get_product_for_update(session: Session, slug: str) -> Product | None:
    return session.scalar(
        public_products().where(Product.slug == slug).with_for_update()
    )


def find_view_for_update(
    session: Session, product_id: int, visit_id: UUID
) -> ProductView | None:
    return session.get(ProductView, (product_id, visit_id), with_for_update=True)
