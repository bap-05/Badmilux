"""Add homepage banner and Lookbook relations.

Revision ID: 0004_home_banner
Revises: 0003_brand_logo
"""

import sqlalchemy as sa
from alembic import op

revision = "0004_home_banner"
down_revision = "0003_brand_logo"
branch_labels = None
depends_on = None

MYSQL_OPTIONS = dict(mysql_engine="InnoDB", mysql_charset="utf8mb4", mysql_collate="utf8mb4_unicode_ci")


def upgrade() -> None:
    op.create_table(
        "banner",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("ma_banner", sa.String(80), nullable=False, unique=True),
        sa.Column("tieu_de", sa.String(150), nullable=False),
        sa.Column("mo_ta", sa.String(255), nullable=False),
        sa.Column("nhan", sa.String(100), nullable=False),
        sa.Column("nut_dieu_huong", sa.JSON(), nullable=False),
        sa.Column("so_giay", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("da_xuat_ban", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        sa.CheckConstraint("so_giay = 0 OR so_giay BETWEEN 2 AND 60", name="ck_banner_so_giay"),
        **MYSQL_OPTIONS,
    )
    op.create_table(
        "banner_slide",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("banner_id", sa.BigInteger(), sa.ForeignKey("banner.id", ondelete="CASCADE"), nullable=False),
        sa.Column("ten_look", sa.String(150), nullable=False),
        sa.Column("mo_ta_phu", sa.String(150), nullable=False),
        sa.Column("duong_dan_anh", sa.String(500), nullable=False),
        sa.Column("thu_tu", sa.Integer(), nullable=False),
        sa.UniqueConstraint("banner_id", "thu_tu", name="uq_banner_slide_thu_tu"),
        sa.CheckConstraint("thu_tu >= 0", name="ck_banner_slide_thu_tu"),
        **MYSQL_OPTIONS,
    )
    op.create_table(
        "banner_slide_san_pham",
        sa.Column("banner_slide_id", sa.BigInteger(), sa.ForeignKey("banner_slide.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("san_pham_id", sa.BigInteger(), sa.ForeignKey("san_pham.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("thu_tu", sa.Integer(), nullable=False),
        sa.UniqueConstraint("banner_slide_id", "thu_tu", name="uq_banner_slide_san_pham_thu_tu"),
        sa.CheckConstraint("thu_tu >= 0", name="ck_banner_slide_san_pham_thu_tu"),
        **MYSQL_OPTIONS,
    )


def downgrade() -> None:
    op.drop_table("banner_slide_san_pham")
    op.drop_table("banner_slide")
    op.drop_table("banner")
