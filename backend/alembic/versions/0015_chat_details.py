"""Store structured chat message details alongside text and attachments."""

from alembic import op
import sqlalchemy as sa

revision = "0015_chat_details"
down_revision = "0014_studio_fees"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("tin_nhan", sa.Column("du_lieu", sa.JSON(none_as_null=True), nullable=True))


def downgrade():
    op.drop_column("tin_nhan", "du_lieu")
