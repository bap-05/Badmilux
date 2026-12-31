from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StrictBool

from app.schemas.orders import Id, OrderModel

Count = Annotated[int, Field(strict=True, ge=0, le=2**31 - 1)]
Note = Annotated[str, Field(max_length=500)]


class Action(OrderModel):
    request_key: UUID
    version: Count


class Requested(OrderModel):
    order_item_id: Id
    quantity: Id
    reason: Literal["HANG_LOI", "GIAO_SAI", "KHONG_HAI_LONG"]
    note: Note = ""


class Submit(Action):
    received: StrictBool
    items: list[Requested] = Field(min_length=1, max_length=100)
    images: list[str] = Field(min_length=1, max_length=4)


class Review(OrderModel):
    order_item_id: Id
    approved: Count
    reason: Note = ""


class Decision(Action):
    items: list[Review] = Field(min_length=1, max_length=100)


class InspectionLine(OrderModel):
    order_item_id: Id
    received: Count
    accepted: Count
    restock: Count
    reason: Note = ""


class Inspection(Action):
    items: list[InspectionLine] = Field(min_length=1, max_length=100)
