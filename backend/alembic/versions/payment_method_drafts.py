"""Store proposed payment methods until a payment provider is integrated."""
from alembic import op
import sqlalchemy as sa

revision = "payment_method_drafts"
down_revision = "0014_studio_fees"
branch_labels = None
depends_on = None


def upgrade():
    if not sa.inspect(op.get_bind()).has_table("phuong_thuc_du_kien"):
        op.create_table(
            "phuong_thuc_du_kien",
            sa.Column("ma", sa.String(20), primary_key=True),
            sa.Column("ten", sa.String(100), nullable=False),
            sa.Column("nguoi_tao_id", sa.BigInteger(), sa.ForeignKey("nguoi_dung.id"), nullable=False),
            mysql_engine="InnoDB", mysql_charset="utf8mb4",
        )


def downgrade():
    op.drop_table("phuong_thuc_du_kien")
