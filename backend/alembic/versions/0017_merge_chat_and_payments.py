"""Join the chat and payment method migration branches."""

revision = "0017_merge_chat_and_payments"
down_revision = ("0016_chat_inbox", "payment_method_drafts")
branch_labels = None
depends_on = None


def upgrade():
    pass


def downgrade():
    pass
