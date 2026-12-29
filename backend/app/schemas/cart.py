from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CartQuantity(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quantity: int = Field(strict=True, gt=0, le=2_147_483_647)


class AddCartItem(CartQuantity):
    variant_id: int = Field(alias="variantId", strict=True, gt=0, le=9_223_372_036_854_775_807)


CartIssue = Literal["NOT_FOR_SALE", "OUT_OF_STOCK", "INSUFFICIENT_STOCK"]


class CartLine(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, validate_by_name=True)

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
