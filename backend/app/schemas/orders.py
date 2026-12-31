from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StrictBool, model_validator
from pydantic.alias_generators import to_camel

from app.schemas.addresses import AreaCode, Detail, Name, Phone
from app.schemas.cart import CartResponse

Id = Annotated[int, Field(strict=True, gt=0, le=2**63 - 1)]


class OrderModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, extra="forbid", str_strip_whitespace=True)


class Selection(OrderModel):
    line_id: Id | None = None
    variant_id: Id | None = None
    quantity: int = Field(strict=True, gt=0, le=2**31 - 1)


class Checkout(OrderModel):
    source: Literal["CART", "BUY_NOW"]
    items: list[Selection] = Field(min_length=1, max_length=100)

    @model_validator(mode="after")
    def check_source(self):
        if self.source == "BUY_NOW":
            if len(self.items) != 1 or self.items[0].variant_id is None or self.items[0].line_id:
                raise ValueError("Mua ngay cần đúng một biến thể.")
        else:
            ids = {item.line_id for item in self.items}
            if None in ids or len(ids) != len(self.items) or any(i.variant_id for i in self.items):
                raise ValueError("Cần các dòng giỏ hàng riêng biệt.")
        return self


class Delivery(OrderModel):
    name: Name
    phone: Phone
    area_code: AreaCode
    detail: Detail


class Confirmation(OrderModel):
    quote_version: str = Field(pattern=r"^[0-9a-f]{64}$")
    confirmation_key: UUID
    address_id: Id | None = None
    address: Delivery | None = None
    note: str = Field(default="", max_length=255)
    confirmed: StrictBool

    @model_validator(mode="after")
    def check_confirmation(self):
        if not self.confirmed or (self.address_id is None) == (self.address is None):
            raise ValueError("Cần xác nhận đơn và chọn một địa chỉ nhận hàng.")
        return self


class CreateOrder(Checkout, Confirmation):
    payment_method: Literal["COD", "STRIPE"] = "COD"


class AdminSelection(Selection):
    gift_quantity: int = Field(default=0, strict=True, ge=0)


class AdminCheckout(OrderModel):
    customer_id: Id | None
    guest_email: EmailStr | None = Field(default=None, max_length=254)
    gift_reason: str | None = Field(default=None, min_length=1, max_length=255)
    items: list[AdminSelection] = Field(min_length=1, max_length=100)
    source: Literal["ADMIN"] = "ADMIN"

    @model_validator(mode="after")
    def validate_variants(self):
        if self.customer_id and self.guest_email:
            raise ValueError("Không nhập email vãng lai cho tài khoản.")
        if any(i.gift_quantity > i.quantity for i in self.items):
            raise ValueError("Số lượng tặng vượt số lượng đặt.")
        if bool(self.gift_reason) != any(i.gift_quantity for i in self.items):
            raise ValueError("Cần chọn sản phẩm tặng và nhập lý do.")
        ids = {item.variant_id for item in self.items}
        if None in ids or len(ids) != len(self.items) or any(i.line_id for i in self.items):
            raise ValueError("Mỗi biến thể cần một dòng riêng.")
        return self


class AdminCreateOrder(AdminCheckout, Confirmation):
    gift_confirmation: Literal["CONFIRM"] | None = None

    @model_validator(mode="after")
    def check_gift(self):
        if bool(self.gift_reason) != bool(self.gift_confirmation):
            raise ValueError("Cần nhập CONFIRM để xác nhận quà tặng.")
        if self.customer_id is None and self.address_id is not None:
            raise ValueError("Khách vãng lai cần địa chỉ riêng.")
        return self


class QuoteLine(OrderModel):
    model_config = ConfigDict(validate_by_name=True)
    line_id: int | None
    variant_id: int
    sku: str
    slug: str
    name: str
    label: str
    image: str | None
    quantity: int
    unit_price: int
    gift_quantity: int = 0
    line_total: int


class Quote(OrderModel):
    model_config = ConfigDict(validate_by_name=True)
    items: list[QuoteLine]
    total: int
    quote_version: str


class OrderResult(OrderModel):
    model_config = ConfigDict(validate_by_name=True)
    id: int
    order_code: str
    total: int
    status: str


OrderStatus = Literal[
    "CHO_THANH_TOAN", "CHO_XAC_NHAN", "DA_THANH_TOAN", "DA_XAC_NHAN",
    "DANG_DONG_GOI", "DANG_GIAO", "DA_GIAO", "GIAO_THAT_BAI", "HOAN_THANH",
    "DA_HUY", "HET_HAN", "HOAN_HANG",
]


class OrderFilters(OrderModel):
    model_config = ConfigDict(validate_by_name=True)
    page: int = Field(default=1, ge=1, le=1_000_000)
    page_size: int = Field(default=20, ge=1, le=100)
    sort: Literal["date", "code", "name", "total", "status"] = "date"
    direction: Literal["asc", "desc"] = "desc"
    status: OrderStatus | None = None
    q: str = Field(default="", max_length=150)
    since: date | None = Field(default=None, ge=date(1000, 1, 2))
    until: date | None = Field(default=None, ge=date(1000, 1, 2))

    @model_validator(mode="after")
    def check_dates(self):
        if self.since and self.until and self.since > self.until:
            raise ValueError("Khoảng ngày không hợp lệ.")
        return self


class OrderVersion(OrderModel):
    version: int = Field(strict=True, ge=0)


class DeliveryLine(OrderModel):
    order_item_id: Id
    received: int = Field(strict=True, ge=0, le=2**31 - 1)


class MissingDelivery(OrderVersion):
    description: str = Field(min_length=1, max_length=1000)
    items: list[DeliveryLine] | None = Field(default=None, min_length=1, max_length=100)


class VerifyDelivery(OrderVersion):
    items: list[DeliveryLine] = Field(min_length=1, max_length=100)
    conclusion: str = Field(min_length=1, max_length=500)


class ConfirmReceipt(OrderVersion):
    items: list[DeliveryLine] | None = Field(default=None, min_length=1, max_length=100)


class CancelOrder(OrderVersion):
    reason: str = Field(min_length=1, max_length=255)


class ChangeStatus(OrderVersion):
    status: OrderStatus
    all_received_and_resalable: StrictBool = False
    reason: str | None = Field(default=None, min_length=1, max_length=255)


class Reorder(OrderModel):
    request_key: UUID


class Output(OrderModel):
    model_config = ConfigDict(validate_by_name=True)


class ReorderIssue(Output):
    order_item_id: int
    available: int | None = None
    sku: str
    name: str
    message: str


class ReorderResult(Output):
    cart: CartResponse
    added: list[int]
    issues: list[ReorderIssue]
    replayed: bool


class HistoryEntry(Output):
    id: int
    previous: str | None
    status: str
    changed_at: datetime
    actor_id: int | None = None
    reason: str | None = None


class OrderSummary(OrderResult):
    version: int
    created_at: datetime
    name: str
    customer_id: int | None
    payment_method: str | None
    refund_status: str | None = None
    payment_status: str | None
    allowed_actions: list[str]
    order_type: str = "BAN_HANG"
    delivery_reported: bool = False
    delivery_conclusion: str | None = None


class PurchasedItem(Output):
    reported_received: int | None = None
    verified_received: int | None = None
    id: int
    variant_id: int
    name: str
    sku: str
    label: str | None
    image: str | None
    design_summary: str | None
    work_status: str | None
    quantity: int
    unit_price: int
    discount: int
    gift_quantity: int = 0
    line_total: int


class ListedOrder(OrderSummary):
    items: list[PurchasedItem]


class OrderStats(Output):
    waiting: int
    shipping: int
    revenue: int


class OrderPage(Output):
    stats: OrderStats | None = None
    items: list[ListedOrder]
    page: int
    page_size: int
    total: int


class OrderDetail(ListedOrder):
    phone: str
    address: str
    email: str | None
    gift_reason: str | None = None
    creator_id: int | None = None
    note: str | None
    subtotal: int
    discount: int
    shipping: int
    history: list[HistoryEntry]
