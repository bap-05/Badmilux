"""Store optional arrays of image URLs on chat messages."""
from alembic import op
import sqlalchemy as sa

revision = "0009_message_images"
down_revision = "0008_product_cover"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("tin_nhan", sa.Column("hinh_anh", sa.JSON(none_as_null=True), nullable=True))


def downgrade() -> None:
    op.drop_column("tin_nhan", "hinh_anh")
