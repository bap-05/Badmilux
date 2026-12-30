from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.repositories import addresses as repo
from app.schemas.addresses import AREAS, Address, CreateAddress, UpdateAddress


def _address(row) -> Address:
    # Legacy rows can have no area code. Never infer one from a free-text address.
    province, ward = AREAS.get(row.ma_dia_chi, (None, None))
    return Address(
        id=row.id, name=row.ten_nguoi_nhan, phone=row.so_dien_thoai,
        area_code=row.ma_dia_chi, detail=row.dia_chi_chi_tiet, is_default=row.mac_dinh,
        province=province, ward=ward,
    )


def _lock_address(db: Session, owner: int, address_id: int):
    repo.lock_owner(db, owner)
    row = repo.find_for_update(db, owner, address_id)
    if row is None:
        raise HTTPException(404, "Không tìm thấy địa chỉ.")
    return row


def list_addresses(db: Session, owner: int) -> list[Address]:
    return [_address(row) for row in repo.list_rows(db, owner)]


def create(db: Session, owner: int, body: CreateAddress) -> Address:
    repo.lock_owner(db, owner)
    if body.get("is_default"):
        repo.clear_default(db, owner)
    address_id = repo.create(db, owner, body)
    result = _address(repo.find_for_update(db, owner, address_id))
    db.commit()
    return result


def update(db: Session, owner: int, address_id: int, body: UpdateAddress) -> Address:
    if not body:
        raise HTTPException(422, "Cần ít nhất một trường để cập nhật địa chỉ.")
    _lock_address(db, owner, address_id)
    repo.change(db, owner, address_id, body)
    result = _address(repo.find_for_update(db, owner, address_id))
    db.commit()
    return result


def set_default(db: Session, owner: int, address_id: int) -> list[Address]:
    row = _lock_address(db, owner, address_id)
    if not row.mac_dinh:
        repo.clear_default(db, owner)
        repo.change(db, owner, address_id, {"is_default": True})
    # Authentication may have started an older consistent read under REPEATABLE READ.
    result = [_address(item) for item in repo.list_rows(db, owner, lock=True)]
    db.commit()
    return result


def remove(db: Session, owner: int, address_id: int) -> None:
    row = _lock_address(db, owner, address_id)
    if row.mac_dinh:
        raise HTTPException(409, "Vui lòng đặt địa chỉ khác làm mặc định trước khi xóa địa chỉ này.")
    repo.remove(db, owner, address_id)
    db.commit()
