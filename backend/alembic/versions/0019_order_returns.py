"""Customer returns and private evidence. No changes to orders or payments."""
from alembic import op
from sqlalchemy import inspect, select

from app.models.returns import cases, lines, events, photos

revision = "0019_order_returns"
down_revision = "0018_order_gifts"
branch_labels = None
depends_on = None
tables = (cases, lines, events, photos)


def upgrade():
    for table in tables:
        table.create(op.get_bind(), checkfirst=True)


def downgrade():
    db = op.get_bind()
    existing = [t for t in tables if inspect(db).has_table(t.name)]
    if any(db.scalar(select(t.c.id).limit(1)) is not None for t in existing):
        raise RuntimeError("Không xóa lịch sử trả hàng đã có dữ liệu.")
    for table in reversed(existing):
        table.drop(db)
