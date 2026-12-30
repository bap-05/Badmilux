import json
from pathlib import Path
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints, with_config
from pydantic.alias_generators import to_camel
from typing_extensions import NotRequired, TypedDict


def _read_areas() -> dict[str, tuple[str, str]]:
    # Keep leading zeros. Each ward code identifies its province unambiguously.
    path = Path(__file__).resolve().parents[1] / "data" / "wards.json"
    provinces = json.loads(path.read_text(encoding="utf-8"))
    return {
        code: (province, ward)
        for province, wards in provinces.items()
        for code, ward in wards.items()
    }


AREAS = _read_areas()


def _known_code(value: str) -> str:
    if value not in AREAS:
        raise ValueError("Mã phường/xã không hợp lệ.")
    return value


def _phone(value: str) -> str:
    digits = value.translate(str.maketrans("", "", " ()-"))
    if not 9 <= len(digits.lstrip("+")) <= 15:
        raise ValueError("Số điện thoại không hợp lệ.")
    return digits


Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=150)]
Phone = Annotated[
    str,
    StringConstraints(strip_whitespace=True, pattern=r"^\+?[0-9 ()-]+$", max_length=20),
    AfterValidator(_phone),
    Field(examples=["0901234567"]),
]
AreaCode = Annotated[
    str, Field(pattern=r"^[0-9]{5}$", examples=["00004"]), AfterValidator(_known_code)
]
Detail = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]


input_config = ConfigDict(alias_generator=to_camel, extra="forbid", strict=True)


@with_config(input_config)
class CreateAddress(TypedDict):
    name: Name
    phone: Phone
    area_code: AreaCode
    detail: Detail
    is_default: NotRequired[bool]


# Omitted fields are unchanged. Explicit nulls and changes to isDefault are invalid.
@with_config(input_config)
class UpdateAddress(TypedDict, total=False):
    name: Name
    phone: Phone
    area_code: AreaCode
    detail: Detail


class Address(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, validate_by_name=True)

    id: int
    name: str
    phone: str
    area_code: str | None
    detail: str
    is_default: bool
    province: str | None
    ward: str | None
