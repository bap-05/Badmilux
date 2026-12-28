from datetime import datetime
from uuid import UUID

from sqlalchemy import (
    JSON, BigInteger, CheckConstraint, DateTime, ForeignKey, ForeignKeyConstraint, Index, Integer, String, Text,
    UniqueConstraint, Uuid, func, text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Category(Base):
    __tablename__ = "danh_muc"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    parent_id: Mapped[int | None] = mapped_column(
        "danh_muc_cha_id", ForeignKey("danh_muc.id"), index=True
    )
    slug: Mapped[str] = mapped_column("ma_danh_muc", String(100), unique=True)
    name: Mapped[str] = mapped_column("ten_danh_muc", String(150))
    description: Mapped[str | None] = mapped_column("mo_ta", Text)
    active: Mapped[bool] = mapped_column("trang_thai", server_default=text("1"))


class Brand(Base):
    __tablename__ = "thuong_hieu"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    name: Mapped[str] = mapped_column("ten_thuong_hieu", String(150), unique=True)
    description: Mapped[str | None] = mapped_column("mo_ta", Text)
    logo_url: Mapped[str | None] = mapped_column("duong_dan_logo", String(500))
    active: Mapped[bool] = mapped_column("trang_thai", server_default=text("1"))


class Product(Base):
    __tablename__ = "san_pham"
    __table_args__ = (CheckConstraint("luot_xem >= 0", name="ck_san_pham_luot_xem"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    slug: Mapped[str] = mapped_column("duong_dan", String(120), unique=True)
    category_id: Mapped[int] = mapped_column("danh_muc_id", ForeignKey("danh_muc.id"), index=True)
    brand_id: Mapped[int] = mapped_column("thuong_hieu_id", ForeignKey("thuong_hieu.id"), index=True)
    name: Mapped[str] = mapped_column("ten_san_pham", String(255))
    description: Mapped[str] = mapped_column("mo_ta", Text)
    specifications: Mapped[dict[str, str]] = mapped_column("thong_so", JSON)
    color: Mapped[str] = mapped_column("mau_minh_hoa", String(7), server_default="#183f32")
    accent: Mapped[str] = mapped_column("mau_nhan", String(7), server_default="#c8f45d")
    tag: Mapped[str | None] = mapped_column("nhan_hien_thi", String(80))
    featured: Mapped[bool] = mapped_column("noi_bat", server_default=text("0"))
    active: Mapped[bool] = mapped_column("trang_thai", server_default=text("1"))
    views: Mapped[int] = mapped_column("luot_xem", BigInteger, server_default=text("0"))
    created_at: Mapped[datetime] = mapped_column("ngay_tao", DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column("ngay_cap_nhat", DateTime, server_default=func.now(), onupdate=func.now())

    category: Mapped[Category] = relationship()
    brand: Mapped[Brand] = relationship()
    variants: Mapped[list["ProductVariant"]] = relationship(order_by="ProductVariant.id")
    images: Mapped[list["ProductImage"]] = relationship(order_by="(ProductImage.position, ProductImage.id)")


class ProductVariant(Base):
    __tablename__ = "bien_the_san_pham"
    __table_args__ = (
        UniqueConstraint("san_pham_id", "ten_bien_the", name="uq_bien_the_san_pham_ten"),
        UniqueConstraint("id", "san_pham_id", name="uq_bien_the_san_pham_id_san_pham"),
        CheckConstraint("gia_ban >= 0", name="ck_bien_the_gia_ban"),
        CheckConstraint("gia_goc >= gia_ban", name="ck_bien_the_gia_goc"),
        CheckConstraint("so_luong_ton >= 0", name="ck_bien_the_so_luong_ton"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    product_id: Mapped[int] = mapped_column("san_pham_id", ForeignKey("san_pham.id"))
    sku: Mapped[str] = mapped_column("ma_sku", String(80), unique=True)
    label: Mapped[str] = mapped_column("ten_bien_the", String(100))
    weight: Mapped[str | None] = mapped_column("trong_luong", String(20))
    color: Mapped[str | None] = mapped_column("mau_sac", String(80))
    size: Mapped[str | None] = mapped_column("kich_thuoc", String(80))
    specifications: Mapped[dict[str, str] | None] = mapped_column("thong_so", JSON)
    price: Mapped[int] = mapped_column("gia_ban", BigInteger)
    original_price: Mapped[int] = mapped_column("gia_goc", BigInteger)
    stock: Mapped[int] = mapped_column("so_luong_ton", Integer, server_default=text("0"))
    active: Mapped[bool] = mapped_column("trang_thai", server_default=text("1"))


class ProductImage(Base):
    __tablename__ = "hinh_anh_san_pham"
    __table_args__ = (
        Index("uq_anh_thu_tu_theo_bien_the", "san_pham_id",
              text("(COALESCE(bien_the_id, -1))"), "thu_tu", unique=True),
        Index("uq_anh_dai_dien_san_pham", "san_pham_id",
              text("(CASE WHEN anh_dai_dien = 1 THEN 1 ELSE NULL END)"), unique=True),
        Index("ix_hinh_anh_san_pham_bien_the", "bien_the_id", "san_pham_id"),
        ForeignKeyConstraint(
            ["bien_the_id", "san_pham_id"], ["bien_the_san_pham.id", "bien_the_san_pham.san_pham_id"],
            name="fk_hinh_anh_san_pham_bien_the", ondelete="CASCADE",
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    product_id: Mapped[int] = mapped_column("san_pham_id", ForeignKey("san_pham.id", ondelete="CASCADE"))
    variant_id: Mapped[int | None] = mapped_column("bien_the_id", BigInteger)
    url: Mapped[str] = mapped_column("duong_dan", String(500))
    position: Mapped[int] = mapped_column("thu_tu", Integer)
    is_cover: Mapped[bool] = mapped_column("anh_dai_dien", server_default=text("0"))


class ProductView(Base):
    __tablename__ = "luot_xem_san_pham"

    product_id: Mapped[int] = mapped_column(
        "san_pham_id", ForeignKey("san_pham.id", ondelete="CASCADE"), primary_key=True
    )
    visit_id: Mapped[UUID] = mapped_column("ma_luot_mo", Uuid, primary_key=True)
    created_at: Mapped[datetime] = mapped_column("ngay_tao", DateTime, server_default=func.now())
