from app.api.v1.endpoints.account import router as account_router
from fastapi import APIRouter
from app.api.v1.endpoints.team import router as team_router

from app.api.v1.endpoints.cod import router as cod_router
from app.api.v1.endpoints.auth import router as auth_router
from app.api.v1.endpoints.brands import router as brands_router
from app.api.v1.endpoints.catalog import router as catalog_router
from app.api.v1.endpoints.health import router as health_router
from app.api.v1.endpoints.home import router as home_router

router = APIRouter()
router.include_router(team_router,prefix="/auth")
router.include_router(health_router, prefix="/health", tags=["health"])
router.include_router(catalog_router, prefix="/products", tags=["products"])
router.include_router(brands_router, prefix="/brands", tags=["brands"])
router.include_router(home_router, prefix="/home", tags=["home"])

router.include_router(cod_router, prefix="/payments", tags=["payments"])

router.include_router(account_router, prefix="/auth", tags=["auth"])
router.include_router(auth_router, prefix="/auth", tags=["auth"])
