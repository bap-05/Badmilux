"""Track email verification and login throttling.

Revision ID: 0012_email_verification
Revises: 0011_admin_workflows
"""
from alembic import op
import sqlalchemy as sa

revision = "0012_email_verification"
down_revision = "0011_admin_workflows"
branch_labels = None
depends_on = None


def upgrade():
    # Backfill existing accounts; the column default keeps new accounts unverified.
    op.add_column("nguoi_dung", sa.Column("email_da_xac_minh", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.execute(sa.text("UPDATE nguoi_dung SET email_da_xac_minh = 1"))
    op.add_column("nguoi_dung", sa.Column("so_lan_dang_nhap_sai", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("nguoi_dung", sa.Column("khoa_dang_nhap_den", sa.DateTime(), nullable=True))


def downgrade():
    op.drop_column("nguoi_dung", "khoa_dang_nhap_den")
    op.drop_column("nguoi_dung", "so_lan_dang_nhap_sai")
    op.drop_column("nguoi_dung", "email_da_xac_minh")
