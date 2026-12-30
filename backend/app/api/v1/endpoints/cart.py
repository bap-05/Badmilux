from typing import Annotated

from fastapi import APIRouter, Depends, Path
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import current, database
from app.schemas.cart import AddCartItem, Bundle, CartQuantity, CartResponse
from app.services import cart

router = APIRouter()
Database = Annotated[Session, Depends(database)]
LineId = Annotated[int, Path(gt=0, le=9_223_372_036_854_775_807)]


def owner_id(user: Annotated[dict, Depends(current)]) -> int:
    return int(user["id"])


Owner = Annotated[int, Depends(owner_id)]


@router.get("")
def get_cart(db: Database, owner: Owner) -> CartResponse:
    return cart.get_cart(db, owner)


@router.post("/items")
def add_item(body: AddCartItem, db: Database, owner: Owner) -> CartResponse:
    return cart.add_item(db, owner, body.variant_id, body.quantity, body.design)


@router.post("/items/{line_id}/service")
def bundle(line_id: LineId, body: Bundle, db: Database, owner: Owner) -> CartResponse:
    return cart.bundle(db, owner, line_id, body)


@router.patch("/items/{line_id}")
def update_item(line_id: LineId, body: CartQuantity, db: Database, owner: Owner) -> CartResponse:
    return cart.change_item(db, owner, line_id, body.quantity)


@router.delete("/items/{line_id}")
def delete_item(line_id: LineId, db: Database, owner: Owner) -> CartResponse:
    return cart.change_item(db, owner, line_id, None)
