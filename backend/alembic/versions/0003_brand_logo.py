"""Add the optional brand logo URL.

Revision ID: 0003_brand_logo
Revises: 0002_shop_erd
"""

import sqlalchemy as sa
from alembic import op

revision = "0003_brand_logo"
down_revision = "0002_shop_erd"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("thuong_hieu", sa.Column("duong_dan_logo", sa.String(500), nullable=True))


def downgrade() -> None:
    op.drop_column("thuong_hieu", "duong_dan_logo")
