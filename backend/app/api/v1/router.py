from app.api.v1.endpoints.admin_email import router as email_admin_router
from app.api.v1.endpoints.admin_banner import router as banner_router
from app.api.v1.endpoints.payment_methods import router as payment_methods_router
from app.api.v1.endpoints.admin_promotions import router as promotions_router
from app.api.v1.endpoints.admin_notifications import router as notifications_router
from app.api.v1.endpoints.favorites import router as favorites_router
from app.api.v1.endpoints.admin_overview import router as overview_router
from app.api.v1.endpoints.account import email_router as account_router
from app.api.v1.endpoints.addresses import router as address_router
from app.api.v1.endpoints import admin_catalog
from app.api.v1.endpoints.admin_products import router as admin_products_router
from app.api.v1.endpoints.advice import router as advice_router
from app.api.v1.endpoints.auth import guard
from app.api.v1.endpoints.auth import router as auth_router
from app.api.v1.endpoints.brands import router as brands_router
from app.api.v1.endpoints.cart import router as cart_router
from app.api.v1.endpoints.chat import router as chat_router
from app.api.v1.endpoints.catalog import router as catalog_router
from app.api.v1.endpoints.cod import router as cod_router
from app.api.v1.endpoints.stripe_sandbox import router as stripe_test_router
from app.api.v1.endpoints.stripe_orders import router as stripe_order_router
from app.api.v1.endpoints.health import router as health_router
from app.api.v1.endpoints.home import router as home_router
from app.api.v1.endpoints.orders import router as orders_router
from app.api.v1.endpoints.returns import router as returns_router
from app.api.v1.endpoints.studio import router as studio_router
from app.api.v1.endpoints.team import router as team_router
from app.api.v1.endpoints.team_security import router as security_router
from fastapi import APIRouter, Depends

router = APIRouter()
router.include_router(email_admin_router, prefix="/admin/email", tags=["admin email"])
router.include_router(banner_router, prefix="/admin/banner", tags=["admin banner"])
router.include_router(payment_methods_router, tags=["payment methods"])
router.include_router(promotions_router, prefix="/admin/promotions", tags=["admin promotions"])
router.include_router(notifications_router, prefix="/admin/notifications", tags=["admin notifications"])
router.include_router(favorites_router, prefix="/favorites", tags=["favorites"])
router.include_router(overview_router, prefix="/admin", tags=["admin overview"])
router.include_router(studio_router, prefix="/studio", tags=["studio"])
router.include_router(admin_catalog.public, tags=["categories"])
router.include_router(admin_catalog.router, prefix="/admin", tags=["admin catalog"])
router.include_router(admin_products_router, prefix="/admin/products", tags=["admin products"])
router.include_router(security_router, prefix="/auth")
router.include_router(team_router, prefix="/auth")
router.include_router(health_router, prefix="/health", tags=["health"])
router.include_router(catalog_router, prefix="/products", tags=["products"])
router.include_router(brands_router, prefix="/brands", tags=["brands"])
router.include_router(home_router, prefix="/home", tags=["home"])
router.include_router(cart_router, prefix="/cart", tags=["cart"])
router.include_router(orders_router, tags=["orders"])
router.include_router(returns_router, tags=["returns"])
router.include_router(address_router, prefix="/addresses", tags=["addresses"])
router.include_router(advice_router, prefix="/advice", tags=["advice"])
router.include_router(chat_router, prefix="/chat", tags=["chat"])

router.include_router(cod_router, prefix="/payments", tags=["payments"])

router.include_router(
    account_router, dependencies=[Depends(guard)], prefix="/auth", tags=["auth"]
)
router.include_router(auth_router, prefix="/auth", tags=["auth"])

router.include_router(stripe_test_router, prefix="/stripe-test", tags=["stripe-test"])

router.include_router(stripe_order_router, prefix="/payments/stripe", tags=["stripe-orders"])
