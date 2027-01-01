from alembic import op
import sqlalchemy as sa

revision = "0021_refund_review"
down_revision = "0020_delivery_receipts"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("thanh_toan", sa.Column("refund_review", sa.String(24)))
    op.add_column("thanh_toan", sa.Column("refund_attempt", sa.Integer()))
    op.add_column("thanh_toan", sa.Column("refund_admin_id", sa.BigInteger()))


def downgrade():
    for name in ("refund_admin_id", "refund_attempt", "refund_review"):
        op.drop_column("thanh_toan", name)
