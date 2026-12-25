from pydantic import BaseModel, ConfigDict, UUID4
from pydantic.alias_generators import to_camel


class CatalogResponse(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, validate_by_name=True, from_attributes=True)


class VariantResponse(CatalogResponse):
    id: int
    sku: str
    label: str
    price: int
    original_price: int
    stock: int
    weight: str | None
    size: str | None
    specifications: dict[str, str] | None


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


class ViewRequest(BaseModel):
    visit_id: UUID4


class ViewResponse(BaseModel):
    views: int
