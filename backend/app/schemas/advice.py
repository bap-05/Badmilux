from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints


class AdviceRequest(BaseModel):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    image: Annotated[str, StringConstraints(max_length=1_400_000)] | None = None
    previous_skus: list[Annotated[str, StringConstraints(min_length=1, max_length=80)]] = Field(
        default_factory=list, max_length=3,
    )


class RacketProfile(BaseModel):
    level: Literal["beginner", "regular", "competitive"]
    style: Literal["attack", "defense", "all_round"]
    wrist: Literal["assisted", "average", "strong"]
    game: Literal["singles", "doubles", "both"]
    price: Literal["under_1500", "1500_to_3000", "3000_to_4500", "over_4500"]


class RacketSuggestion(BaseModel):
    slug: str
    name: str
    sku: str
    variant: str
    price: int
    stock: int
    evidence: dict[str, str]
    image: str | None = None
    category: str | None = None


class AdviceLink(BaseModel):
    label: str
    href: Literal["/lien-he", "/san-pham", "/tu-van", "/ca-nhan-hoa", "/tai-khoan/don-hang", "/dang-nhap"] | Annotated[
        str, StringConstraints(pattern=r"^/san-pham/(?:[A-Za-z0-9_~.-]|%[0-9A-F]{2})+$"),
    ]


class AdviceResponse(BaseModel):
    answer: str
    products: list[RacketSuggestion]
    links: list[AdviceLink] = Field(default_factory=list)
    mode: Literal["catalog", "rag"] = "catalog"
    offer_handoff: bool = False
    offered_detail_sku: str | None = None
