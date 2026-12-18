from typing import Annotated

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.schemas.health import HealthResponse
from app.services.health import database_available

router = APIRouter()


@router.get("", response_model=HealthResponse)
def health() -> HealthResponse:
    return HealthResponse(status="ok")


@router.get("/db", response_model=HealthResponse)
def database_health(response: Response, db: Annotated[Session, Depends(get_db)]) -> HealthResponse:
    if not database_available(db):
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return HealthResponse(status="unavailable")
    return HealthResponse(status="ok")
