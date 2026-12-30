from collections.abc import Mapping

from sqlalchemy import delete, insert, select, update
from sqlalchemy.orm import Session

from app.models.shop import addresses, users

fields = {
    "name": addresses.c.ten_nguoi_nhan,
    "phone": addresses.c.so_dien_thoai,
    "area_code": addresses.c.ma_dia_chi,
    "detail": addresses.c.dia_chi_chi_tiet,
    "is_default": addresses.c.mac_dinh,
}


def lock_owner(db: Session, owner: int) -> None:
    # Serialize all address writes, including simultaneous inserts into an empty book.
    db.execute(select(users.c.id).where(users.c.id == owner).with_for_update()).scalar_one()


def _owned(owner: int, address_id: int):
    return (addresses.c.nguoi_dung_id == owner) & (addresses.c.id == address_id)


def list_rows(db: Session, owner: int, *, lock: bool = False):
    stmt = (
        select(addresses)
        .where(addresses.c.nguoi_dung_id == owner)
        .order_by(addresses.c.mac_dinh.desc(), addresses.c.id.desc())
    )
    return db.execute(stmt.with_for_update() if lock else stmt).all()


def find_for_update(db: Session, owner: int, address_id: int):
    stmt = select(addresses).where(_owned(owner, address_id)).with_for_update()
    return db.execute(stmt).one_or_none()


def clear_default(db: Session, owner: int) -> None:
    db.execute(
        update(addresses)
        .where(addresses.c.nguoi_dung_id == owner, addresses.c.mac_dinh.is_(True))
        .values(mac_dinh=False)
    )


def create(db: Session, owner: int, data: Mapping[str, object]) -> int:
    values = {fields[k]: v for k, v in data.items()}
    values[addresses.c.nguoi_dung_id] = owner
    return db.execute(insert(addresses).values(values)).inserted_primary_key[0]


def change(db: Session, owner: int, address_id: int, data: Mapping[str, object]) -> None:
    values = {fields[k]: v for k, v in data.items()}
    db.execute(update(addresses).where(_owned(owner, address_id)).values(values))


def remove(db: Session, owner: int, address_id: int) -> None:
    db.execute(delete(addresses).where(_owned(owner, address_id)))
