import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError

from app.db.session import SessionLocal
from app.main import app
from app.models.catalog import Product, ProductImage
from app.services.catalog import get_product

pytestmark = pytest.mark.skipif(
    os.getenv("BADMILUX_TEST_MYSQL") != "1",
    reason="requires a seeded MySQL test database",
)

CDN = "https://res.cloudinary.com/ir29waa7/image/upload/"


def test_seeded_catalog_media_is_served_from_cloudinary():
    with TestClient(app) as client:
        home = client.get("/api/v1/home")
        product = client.get("/api/v1/products/astrox-100")
        assert home.status_code == product.status_code == 200

        slides = home.json()["banner"]["slides"]
        logos = [brand["logoUrl"] for brand in home.json()["brands"]]
        assert len(slides) == len(logos) == 5
        assert all(slide["imageUrl"].startswith(CDN) for slide in slides)
        assert all(logo.startswith(CDN) for logo in logos)
        assert len(product.json()["images"]) == 4
        assert all(image.startswith(CDN) for image in product.json()["images"])


def test_variant_gallery_preserves_shared_images_and_rejects_another_product():
    with SessionLocal() as session:
        product = session.scalar(select(Product).where(Product.slug == "astrox-100"))
        before = get_product(session, product.slug)
        variant = before.variants[0]
        vendor_images = before.images[:2]

        for position, url in enumerate(vendor_images, start=100):
            session.add(ProductImage(product_id=product.id, variant_id=variant.id, url=url, position=position))
        session.flush()
        session.expire_all()

        after = get_product(session, product.slug)
        assert after.variants[0].images == vendor_images
        assert after.variants[1].images == []
        assert after.images == before.images

        another_product = session.scalar(select(Product).where(Product.slug == "thruster-ryuga"))
        with pytest.raises(IntegrityError), session.begin_nested():
            session.add(ProductImage(product_id=another_product.id, variant_id=variant.id, url=vendor_images[0], position=100))
            session.flush()
