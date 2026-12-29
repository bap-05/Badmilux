from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, UUID4
from pydantic.alias_generators import to_camel


class CatalogResponse(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, validate_by_name=True, from_attributes=True)


class BrandResponse(CatalogResponse):
    id: int
    name: str
    description: str | None
    logo_url: str | None
    active: bool


class VariantResponse(CatalogResponse):
    id: int
    sku: str
    label: str
    price: int
    original_price: int
    stock: int
    color: str | None = None
    weight: str | None
    size: str | None
    specifications: dict[str, str] | None
    images: list[str] = Field(default_factory=list)


class ProductResponse(CatalogResponse):
    id: str
    product_id: int
    name: str
    brand: str
    category: str
    description: str
    specifications: dict[str, str]
    color: str
    accent: str
    tag: str | None
    variants: list[VariantResponse]
    images: list[str]
    views: int
    featured: bool
    created_at: datetime


class ViewRequest(BaseModel):
    visit_id: UUID4


class ViewResponse(BaseModel):
    views: int
