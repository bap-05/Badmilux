from fastapi import APIRouter, HTTPException
from sqlalchemy import delete, select
from sqlalchemy.dialects.mysql import insert

from app.api.v1.endpoints.cart import Database, LineId, Owner
from app.models.catalog import Product, ProductVariant
from app.models.shop import favorites
from app.repositories.catalog import public_products

router = APIRouter()
owner_column = favorites.c.id_nguoi_dung
variant_column = favorites.c.id_bien_the_san_pham


@router.get("")
def list_favorites(db: Database, owner: Owner) -> list[str]:
    query = (
        select(Product.slug, ProductVariant.id)
        .join_from(Product, ProductVariant, ProductVariant.product_id == Product.id)
        .join(favorites, variant_column == ProductVariant.id)
        .where(owner_column == owner)
        .order_by(favorites.c.ngay_them, ProductVariant.id)
    )
    return [f"{slug}#{variant}" for slug, variant in db.execute(query)]


@router.put("/{variant_id}", status_code=204)
def save_favorite(variant_id: LineId, db: Database, owner: Owner):
    product = public_products().where(Product.variants.any(
        (ProductVariant.id == variant_id) & ProductVariant.active.is_(True)
    ))
    if db.scalar(product) is None:
        raise HTTPException(404, "Phiên bản sản phẩm không khả dụng.")
    statement = insert(favorites).values(id_nguoi_dung=owner, id_bien_the_san_pham=variant_id)
    db.execute(statement.on_duplicate_key_update(id_bien_the_san_pham=variant_id))
    db.commit()


@router.delete("/{variant_id}", status_code=204)
def remove_favorite(variant_id: LineId, db: Database, owner: Owner):
    db.execute(delete(favorites).where(owner_column == owner, variant_column == variant_id))
    db.commit()
