from fastapi import APIRouter

from app.api.v1.endpoints.brands import router as brands_router
from app.api.v1.endpoints.catalog import router as catalog_router
from app.api.v1.endpoints.health import router as health_router
from app.api.v1.endpoints.home import router as home_router

router = APIRouter()
router.include_router(health_router, prefix="/health", tags=["health"])
router.include_router(catalog_router, prefix="/products", tags=["products"])
router.include_router(brands_router, prefix="/brands", tags=["brands"])
router.include_router(home_router, prefix="/home", tags=["home"])
