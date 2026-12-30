from collections import defaultdict
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.catalog import Product, ProductView
from app.repositories import catalog
from app.schemas.catalog import ProductResponse, VariantResponse


def get_product(session: Session, slug: str) -> ProductResponse | None:
    product = catalog.get_product(session, slug)
    if product is None:
        return None
    reserved = catalog.reserved_quantities(session, [variant.id for variant in product.variants])
    return product_response(product, reserved)


def list_products(session: Session, category: str | None = None) -> list[ProductResponse]:
    products = catalog.list_products(session, category)
    reserved = catalog.reserved_quantities(session, [variant.id for product in products for variant in product.variants])
    return [product_response(product, reserved) for product in products]


def product_response(product: Product, reserved: dict[int, int]) -> ProductResponse:
    images_by_variant: dict[int | None, list[str]] = defaultdict(list)
    for image in product.images:
        images_by_variant[image.variant_id].append(image.url)

    gallery = images_by_variant[None] or next(
        (images_by_variant[v.id] for v in product.variants if images_by_variant[v.id]), []
    )
    cover = next((image.url for image in product.images if image.is_cover), None)
    if cover:
        gallery = [cover, *(url for url in gallery if url != cover)]
    return ProductResponse(
        id=product.slug,
        product_id=product.id,
        name=product.name,
        brand=product.brand.name,
        category=product.category.name,
        description=product.description,
        specifications=product.specifications,
        color=product.color,
        accent=product.accent,
        tag=product.tag,
        variants=[
            VariantResponse.model_validate(variant).model_copy(
                update={
                    "stock": max(variant.stock - reserved.get(variant.id, 0), 0),
                    "images": images_by_variant[variant.id],
                },
            ) for variant in product.variants
        ],
        images=gallery,
        views=product.views,
        featured=product.featured,
        created_at=product.created_at,
    )


def record_view(session: Session, slug: str, visit_id: UUID) -> int | None:
    with session.begin():
        product = catalog.get_product_for_update(session, slug)
        if product is None:
            return None
        # Lock the product first so parallel calls for this product serialize.
        if catalog.find_view_for_update(session, product.id, visit_id) is None:
            session.add(ProductView(product_id=product.id, visit_id=visit_id))
            product.views += 1
        return product.views
