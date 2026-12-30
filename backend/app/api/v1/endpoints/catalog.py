from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.schemas.catalog import ProductResponse, ViewRequest, ViewResponse
from app.services import catalog


router = APIRouter()
ProductSlug = Annotated[str, Path(min_length=1, max_length=120)]
Database = Annotated[Session, Depends(get_db)]


@router.get("", response_model=list[ProductResponse])
def product_list(
    db: Database, response: Response,
    category: Annotated[str | None, Query(min_length=1, max_length=150)] = None,
) -> list[ProductResponse]:
    response.headers["Cache-Control"] = "no-store"
    return catalog.list_products(db, category)


@router.get("/{slug}", response_model=ProductResponse)
def product_detail(slug: ProductSlug, db: Database, response: Response) -> ProductResponse:
    product = catalog.get_product(db, slug)
    if product is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm.")
    response.headers["Cache-Control"] = "no-store"
    return product


@router.post("/{slug}/views", response_model=ViewResponse)
def product_view(slug: ProductSlug, body: ViewRequest, db: Database) -> ViewResponse:
    views = catalog.record_view(db, slug, body.visit_id)
    if views is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy sản phẩm.")
    return ViewResponse(views=views)
