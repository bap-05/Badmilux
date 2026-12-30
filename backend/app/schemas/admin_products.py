from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, strict=True)


class ProductInput(Input):
    name: str = Field(min_length=1, max_length=255)
    slug: str = Field(max_length=120, pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$")
    category_id: int = Field(gt=0)
    brand_id: int = Field(gt=0)
    description: str = Field(default="", max_length=16000)
    specifications: dict[str, str] = Field(default_factory=dict, max_length=80)
    tag: str | None = Field(default=None, max_length=80)
    featured: bool = False
    status: Literal["hidden", "draft", "active"] = "hidden"
    cover_id: int | None = Field(default=None, gt=0)


ImageUrl = Annotated[str, StringConstraints(max_length=500, pattern=r"^https://[^/\s]+/\S+$")]
Price = Annotated[int, Field(ge=0, le=9007199254740991)]


class VariantInput(Input):
    sku: str = Field(min_length=1, max_length=80)
    label: str = Field(min_length=1, max_length=100)
    price: Price
    original_price: Price
    active: bool = True
    weight: str | None = Field(default=None, max_length=20)
    color: str | None = Field(default=None, max_length=80)
    size: str | None = Field(default=None, max_length=80)
    specifications: dict[str, str] = Field(default_factory=dict, max_length=80)
    images: list[ImageUrl] = Field(default_factory=list, max_length=4)

    @model_validator(mode="after")
    def validate_variant(self):
        if self.original_price < self.price or len(set(self.images)) != len(self.images):
            raise ValueError("Giá gốc hoặc danh sách ảnh không hợp lệ.")
        return self


class StockInput(Input):
    operation: Literal["Nhập hàng", "Xuất thủ công", "Kiểm kê"]
    quantity: int = Field(ge=0, le=2147483647)
    expected_stock: int = Field(ge=0, le=2147483647)
    note: str = Field(default="", max_length=255)
