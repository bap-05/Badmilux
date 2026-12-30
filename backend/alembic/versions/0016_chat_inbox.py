"""Support shop-side removal of conversations and messages."""

import sqlalchemy as sa
from alembic import op

revision = "0016_chat_inbox"
down_revision = "0015_chat_details"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("hoi_thoai", sa.Column("an_den_tin_nhan_id", sa.BigInteger()))
    op.add_column("tin_nhan", sa.Column("an_voi_shop", sa.Boolean(), server_default=sa.text("0"), nullable=False))


def downgrade():
    op.drop_column("tin_nhan", "an_voi_shop")
    op.drop_column("hoi_thoai", "an_den_tin_nhan_id")
