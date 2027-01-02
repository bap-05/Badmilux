from unicodedata import normalize

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.repositories import addresses as repo
from app.schemas.addresses import AREAS, Address, CreateAddress, UpdateAddress


def _identity(name: str, phone: str, area_code: str | None, detail: str):
    def text(value: str) -> str:
        return " ".join(normalize("NFC", value).lower().split())

    # Older rows may still have formatting characters in the phone number.
    return text(name), phone.translate(str.maketrans("", "", " ()-")), area_code, text(detail)


def _check_duplicate(db: Session, owner: int, candidate, exclude_id: int | None = None):
    # Read the latest committed rows after locking the owner, even under REPEATABLE READ.
    for row in repo.list_rows(db, owner, lock=True):
        if row.id == exclude_id:
            continue
        if candidate == _identity(row.ten_nguoi_nhan, row.so_dien_thoai, row.ma_dia_chi, row.dia_chi_chi_tiet):
            raise HTTPException(409, "Tên người nhận, số điện thoại và địa chỉ này đã có trong sổ địa chỉ.")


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
    _check_duplicate(db, owner, _identity(body["name"], body["phone"], body["area_code"], body["detail"]))
    if body.get("is_default"):
        repo.clear_default(db, owner)
    address_id = repo.create(db, owner, body)
    result = _address(repo.find_for_update(db, owner, address_id))
    db.commit()
    return result


def update(db: Session, owner: int, address_id: int, body: UpdateAddress) -> Address:
    if not body:
        raise HTTPException(422, "Cần ít nhất một trường để cập nhật địa chỉ.")
    row = _lock_address(db, owner, address_id)
    candidate = _identity(
        body.get("name", row.ten_nguoi_nhan), body.get("phone", row.so_dien_thoai),
        body.get("area_code", row.ma_dia_chi), body.get("detail", row.dia_chi_chi_tiet),
    )
    _check_duplicate(db, owner, candidate, exclude_id=address_id)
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
