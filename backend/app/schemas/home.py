from typing import Annotated, Literal

from pydantic import Field

from app.schemas.catalog import BrandResponse, CatalogResponse, ProductResponse


class BannerButton(CatalogResponse):
    label: str
    url: str


class BannerSlide(CatalogResponse):
    name: str
    subtitle: str
    image_url: str
    product_slugs: list[str]


class PublishedSlide(BannerSlide):
    id: int


class BannerFields(CatalogResponse):
    title: str
    description: str
    eyebrow: str
    buttons: list[BannerButton]
    seconds: Literal[0] | Annotated[int, Field(ge=2, le=60)]


class BannerSeed(BannerFields):
    slides: Annotated[list[BannerSlide], Field(min_length=1)]


class PublishedBanner(BannerFields):
    slides: list[PublishedSlide]


class HomeResponse(CatalogResponse):
    banner: PublishedBanner | None
    products: list[ProductResponse]
    categories: list[str]
    brands: list[BrandResponse]
