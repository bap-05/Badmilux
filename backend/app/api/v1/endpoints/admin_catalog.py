from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import require, staff
from app.dependencies.database import get_db
from app.models.catalog import Brand, Category
from app.repositories.catalog import visible_category_ids
from app.schemas.admin_catalog import AdminBrandResponse, BrandInput, CategoryInput, CategoryResponse
from app.services import admin_catalog as service

router = APIRouter(dependencies=[Depends(require(*staff))])
public = APIRouter()
Database = Annotated[Session, Depends(get_db)]


@public.get("/categories", response_model=list[CategoryResponse])
def visible_categories(db: Database, response: Response):
    response.headers["Cache-Control"] = "no-store"
    return db.scalars(select(Category).where(
        Category.id.in_(visible_category_ids())
    ).order_by(Category.id)).all()


@router.get("/categories", response_model=list[CategoryResponse])
def categories(db: Database):
    return db.scalars(select(Category).order_by(Category.id)).all()


@router.post("/categories", response_model=CategoryResponse, status_code=201)
def add_category(body: CategoryInput, db: Database):
    return service.save_category(db, body)


@router.put("/categories/{entry_id}", response_model=CategoryResponse)
def edit_category(entry_id: int, body: CategoryInput, db: Database):
    return service.save_category(db, body, entry_id)


@router.delete("/categories/{entry_id}", status_code=204)
def delete_category(entry_id: int, db: Database):
    service.delete_entry(db, Category, entry_id)


@router.get("/brands", response_model=list[AdminBrandResponse])
def brands(db: Database):
    return service.brands(db)


@router.post("/brands", response_model=AdminBrandResponse, status_code=201)
def add_brand(body: BrandInput, db: Database):
    return service.save_brand(db, body)


@router.put("/brands/{entry_id}", response_model=AdminBrandResponse)
def edit_brand(entry_id: int, body: BrandInput, db: Database):
    return service.save_brand(db, body, entry_id)


@router.delete("/brands/{entry_id}", status_code=204)
def delete_brand(entry_id: int, db: Database):
    service.delete_entry(db, Brand, entry_id)
