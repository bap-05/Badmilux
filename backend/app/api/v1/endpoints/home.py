from typing import Annotated

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.schemas.home import HomeResponse
from app.services.home import get_home

router = APIRouter()


@router.get("", response_model=HomeResponse)
def home_page(db: Annotated[Session, Depends(get_db)], response: Response) -> HomeResponse:
    response.headers["Cache-Control"] = "no-store"
    return get_home(db)
