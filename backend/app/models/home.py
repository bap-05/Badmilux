from sqlalchemy import JSON, BigInteger, Boolean, CheckConstraint, Column, ForeignKey, Integer, String, UniqueConstraint, text

from app.models.shop import fk, pk, table


banners = table(
    "banner", pk(),
    Column("ma_banner", String(80), nullable=False, unique=True),
    Column("tieu_de", String(150), nullable=False),
    Column("mo_ta", String(255), nullable=False),
    Column("nhan", String(100), nullable=False),
    Column("nut_dieu_huong", JSON, nullable=False),
    Column("so_giay", Integer, nullable=False, server_default=text("0")),
    Column("da_xuat_ban", Boolean, nullable=False, server_default=text("0")),
    CheckConstraint("so_giay = 0 OR so_giay BETWEEN 2 AND 60", name="ck_banner_so_giay"),
)

banner_slides = table(
    "banner_slide", pk(), fk("banner_id", "banner", ondelete="CASCADE"),
    Column("ten_look", String(150), nullable=False),
    Column("mo_ta_phu", String(150), nullable=False),
    Column("duong_dan_anh", String(500), nullable=False),
    Column("thu_tu", Integer, nullable=False),
    UniqueConstraint("banner_id", "thu_tu", name="uq_banner_slide_thu_tu"),
    CheckConstraint("thu_tu >= 0", name="ck_banner_slide_thu_tu"),
)

slide_products = table(
    "banner_slide_san_pham",
    Column("banner_slide_id", BigInteger, ForeignKey("banner_slide.id", ondelete="CASCADE"), primary_key=True),
    Column("san_pham_id", BigInteger, ForeignKey("san_pham.id", ondelete="CASCADE"), primary_key=True),
    Column("thu_tu", Integer, nullable=False),
    UniqueConstraint("banner_slide_id", "thu_tu", name="uq_banner_slide_san_pham_thu_tu"),
    CheckConstraint("thu_tu >= 0", name="ck_banner_slide_san_pham_thu_tu"),
)
