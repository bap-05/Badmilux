from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import require, staff
from app.dependencies.database import get_db
from app.models.catalog import Brand, Category
from app.repositories.catalog import visible_category_ids
from app.schemas.admin_products import ProductInput, StockInput, VariantInput
from app.services import admin_products as service

authorize = require(*staff)
router = APIRouter(dependencies=[Depends(authorize)])
Database = Annotated[Session, Depends(get_db)]
Actor = Annotated[dict, Depends(authorize)]


@router.get("")
def list_products(db: Database):
    return service.read_products(db)


@router.get("/options")
def options(db: Database):
    def choices(model, condition):
        rows = db.execute(select(model.id, model.name).where(condition).order_by(model.name))
        return [dict(id=row.id, name=row.name) for row in rows]

    return {
        "brands": choices(Brand, Brand.active.is_(True)),
        "categories": choices(Category, Category.id.in_(visible_category_ids())),
    }


@router.get("/{product_id}")
def detail(product_id: int, db: Database):
    return service.read_products(db, product_id)[0]


@router.post("", status_code=201)
def create_product(body: ProductInput, db: Database, user: Actor):
    return service.save_product(db, int(user["id"]), body)


@router.put("/{product_id}")
def update_product(product_id: int, body: ProductInput, db: Database, user: Actor):
    return service.save_product(db, int(user["id"]), body, product_id)


@router.delete("/{product_id}", status_code=204)
def delete_product(product_id: int, db: Database):
    service.delete_product(db, product_id)


@router.post("/{product_id}/variants", status_code=201)
def create_variant(product_id: int, body: VariantInput, db: Database):
    return service.save_variant(db, product_id, body)


@router.put("/{product_id}/variants/{variant_id}")
def update_variant(product_id: int, variant_id: int, body: VariantInput, db: Database):
    return service.save_variant(db, product_id, body, variant_id)


@router.post("/{product_id}/variants/{variant_id}/stock")
def adjust_stock(product_id: int, variant_id: int, body: StockInput, db: Database, user: Actor):
    return service.adjust_stock(db, int(user["id"]), product_id, variant_id, body)
