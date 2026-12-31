"""Keep reported and verified delivery quantities separate from returns."""
from alembic import op
from sqlalchemy import select

from app.models.delivery import receipts

revision = "0020_delivery_receipts"
down_revision = "0019_order_returns"
branch_labels = None
depends_on = None


def upgrade():
    receipts.create(op.get_bind())


def downgrade():
    db = op.get_bind()
    if db.scalar(select(receipts.c.id).limit(1)) is not None:
        raise RuntimeError("Không xóa kết quả xác minh giao hàng đã có dữ liệu.")
    receipts.drop(db)
