"""Store each user's favorite product variants.

Revision ID: 0007_danh_sach_yeu_thich
Revises: 0006_variant_gallery
"""

import sqlalchemy as sa
from alembic import op

revision = "0007_danh_sach_yeu_thich"
down_revision = "0006_variant_gallery"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "danh_sach_yeu_thich",
        sa.Column("id_nguoi_dung", sa.BigInteger(), primary_key=True),
        sa.Column("id_bien_the_san_pham", sa.BigInteger(), primary_key=True),
        sa.Column("ngay_them", sa.DateTime(), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(
            ["id_nguoi_dung"], ["nguoi_dung.id"],
            name="fk_danh_sach_yeu_thich_nguoi_dung", ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["id_bien_the_san_pham"], ["bien_the_san_pham.id"],
            name="fk_danh_sach_yeu_thich_bien_the", ondelete="CASCADE",
        ),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )
    op.create_index("ix_danh_sach_yeu_thich_bien_the", "danh_sach_yeu_thich", ["id_bien_the_san_pham"])


def downgrade() -> None:
    op.drop_table("danh_sach_yeu_thich")
