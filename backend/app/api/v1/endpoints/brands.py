from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.models.catalog import Brand
from app.schemas.catalog import BrandResponse

router = APIRouter()


@router.get("", response_model=list[BrandResponse])
def list_brands(db: Annotated[Session, Depends(get_db)], response: Response) -> list[BrandResponse]:
    response.headers["Cache-Control"] = "no-store"
    return [BrandResponse.model_validate(brand) for brand in db.scalars(
        select(Brand).where(Brand.active.is_(True)).order_by(Brand.name)
    )]
