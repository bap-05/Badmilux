from typing import Annotated

from fastapi import APIRouter, Depends, Path
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import current, database
from app.schemas.addresses import AREAS, Address, CreateAddress, UpdateAddress
from app.services import addresses

router = APIRouter()
Database = Annotated[Session, Depends(database)]
AddressId = Annotated[int, Path(gt=0, le=9_223_372_036_854_775_807)]


def owner_id(user: Annotated[dict, Depends(current)]) -> int:
    return int(user["id"])


Owner = Annotated[int, Depends(owner_id)]
duplicate = {409: {"description": "Người nhận, số điện thoại và địa chỉ đã tồn tại trong sổ địa chỉ."}}


@router.get("/areas", summary="Danh mục phường/xã theo tỉnh, thành phố")
def address_areas(owner: Owner) -> dict[str, dict[str, str]]:
    provinces = {}
    for code, (province, ward) in AREAS.items():
        provinces.setdefault(province, {})[ward] = code
    return provinces


@router.get("", summary="Lấy sổ địa chỉ của tài khoản đang đăng nhập")
def list_addresses(db: Database, owner: Owner) -> list[Address]:
    return addresses.list_addresses(db, owner)


@router.post("", status_code=201, summary="Thêm địa chỉ giao hàng", responses=duplicate)
def create_address(body: CreateAddress, db: Database, owner: Owner) -> Address:
    return addresses.create(db, owner, body)


@router.patch("/{address_id}", summary="Sửa thông tin địa chỉ", responses=duplicate)
def update_address(address_id: AddressId, body: UpdateAddress, db: Database, owner: Owner) -> Address:
    return addresses.update(db, owner, address_id, body)


@router.delete(
    "/{address_id}", status_code=204, summary="Xóa địa chỉ",
    responses={409: {"description": "Cần đặt địa chỉ khác làm mặc định trước khi xóa."}},
)
def delete_address(address_id: AddressId, db: Database, owner: Owner) -> None:
    addresses.remove(db, owner, address_id)


@router.put("/{address_id}/default", summary="Đặt địa chỉ mặc định")
def set_default(address_id: AddressId, db: Database, owner: Owner) -> list[Address]:
    return addresses.set_default(db, owner, address_id)
