"""Allow multiple gallery images per variant.

Revision ID: 0006_variant_gallery
Revises: 0005_cloudinary_image_urls
"""

import sqlalchemy as sa
from alembic import op

revision = "0006_variant_gallery"
down_revision = "0005_cloudinary_image_urls"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_unique_constraint("uq_bien_the_san_pham_id_san_pham", "bien_the_san_pham", ["id", "san_pham_id"])
    op.add_column("hinh_anh_san_pham", sa.Column("bien_the_id", sa.BigInteger(), nullable=True))
    op.create_index("ix_hinh_anh_san_pham_bien_the", "hinh_anh_san_pham", ["bien_the_id", "san_pham_id"])
    op.create_foreign_key(
        "fk_hinh_anh_san_pham_bien_the", "hinh_anh_san_pham", "bien_the_san_pham",
        ["bien_the_id", "san_pham_id"], ["id", "san_pham_id"], ondelete="CASCADE",
    )


def downgrade() -> None:
    op.drop_constraint("fk_hinh_anh_san_pham_bien_the", "hinh_anh_san_pham", type_="foreignkey")
    op.drop_index("ix_hinh_anh_san_pham_bien_the", table_name="hinh_anh_san_pham")
    op.drop_column("hinh_anh_san_pham", "bien_the_id")
    op.drop_constraint("uq_bien_the_san_pham_id_san_pham", "bien_the_san_pham", type_="unique")
