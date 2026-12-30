from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CartQuantity(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quantity: int = Field(strict=True, gt=0, le=2_147_483_647)


class Bundle(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    stringLineId: int | None = Field(default=None, strict=True, gt=0, le=2**63-1)
    gripLineId: int | None = Field(default=None, strict=True, gt=0, le=2**63-1)
    tension: float | None = Field(default=None, gt=0, le=99, multiple_of=0.5)
    note: str = Field(default="", max_length=255)


class Design(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    stringId: int | None = Field(default=None, strict=True, gt=0, le=2**63-1)
    gripId: int | None = Field(default=None, strict=True, gt=0, le=2**63-1)
    tension: float | None = Field(default=None, gt=0, le=99, multiple_of=0.5)
    stringColor: str | None = Field(default=None, min_length=1, max_length=50)
    gripColor: str | None = Field(default=None, min_length=1, max_length=50)
    note: str = Field(default="", max_length=255)


class AddCartItem(CartQuantity):
    design: Design | None = None
    variant_id: int = Field(alias="variantId", strict=True, gt=0, le=9_223_372_036_854_775_807)


CartIssue = Literal["DESIGN_UNAVAILABLE", "NOT_FOR_SALE", "OUT_OF_STOCK", "INSUFFICIENT_STOCK"]


class CartLine(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, validate_by_name=True)

    category: str
    is_grip: bool
    minimum: float | None = None
    maximum: float | None = None
    fee: int | None = None
    grip_fee: int | None = None
    design_summary: str | None = None
    line_id: int
    variant_id: int
    sku: str
    slug: str
    name: str
    label: str
    image: str | None
    quantity: int
    available: int
    unit_price: int
    line_total: int
    issue_code: CartIssue | None
    can_checkout: bool


class CartResponse(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, validate_by_name=True)

    items: list[CartLine]
    total_quantity: int
    subtotal: int
