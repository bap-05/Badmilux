from pydantic import ConfigDict, Field, HttpUrl, TypeAdapter, field_validator
from pydantic.alias_generators import to_camel

from app.schemas.admin_products import Input
from app.schemas.catalog import BrandResponse, CatalogResponse


class CatalogEntry(Input):
    model_config = ConfigDict(alias_generator=to_camel, validate_by_name=True)

    name: str = Field(min_length=1, max_length=150)
    description: str | None = Field(default=None, max_length=16000)
    active: bool = True


class CategoryInput(CatalogEntry):
    parent_id: int | None = Field(default=None, gt=0)


class BrandInput(CatalogEntry):
    logo_url: str | None = Field(default=None, max_length=2_000_000)

    @field_validator("logo_url")
    @classmethod
    def check_logo(cls, value):
        if not value or value.startswith("data:image/webp;base64,"):
            return value or None
        if len(value) > 500 or not value.startswith("https://"):
            raise ValueError("Logo phải là ảnh WebP hoặc liên kết HTTPS.")
        TypeAdapter(HttpUrl).validate_python(value)
        return value


class CategoryResponse(CatalogResponse):
    id: int
    name: str
    slug: str
    description: str | None
    parent_id: int | None
    active: bool


class AdminBrandResponse(BrandResponse):
    product_count: int
