"""Support guest recipients and audited gifts."""
from alembic import op

revision = "0018_order_gifts"
down_revision = "0017_merge_chat_and_payments"


def upgrade():
    op.execute("""
        ALTER TABLE don_hang
        MODIFY email_nhan VARCHAR(254) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
        ADD loai_don VARCHAR(16) NOT NULL DEFAULT 'BAN_HANG',
        ADD ly_do_tang VARCHAR(255) NULL,
        ADD nguoi_tao_id BIGINT NULL,
        ADD CONSTRAINT fk_don_hang_nguoi_tao FOREIGN KEY (nguoi_tao_id) REFERENCES nguoi_dung(id),
        ADD CONSTRAINT ck_don_hang_qua CHECK (
            (loai_don = 'BAN_HANG' AND ly_do_tang IS NULL) OR
            (loai_don = 'QUA_TANG' AND ly_do_tang IS NOT NULL AND LENGTH(TRIM(ly_do_tang)) > 0
             AND nguoi_tao_id IS NOT NULL)
        )
    """)


def downgrade():
    if op.get_bind().exec_driver_sql(
        "SELECT 1 FROM don_hang WHERE email_nhan IS NULL OR loai_don = 'QUA_TANG' LIMIT 1"
    ).first():
        raise RuntimeError("Resolve guest and gift orders before downgrade.")
    op.execute("""
        ALTER TABLE don_hang DROP CHECK ck_don_hang_qua, DROP FOREIGN KEY fk_don_hang_nguoi_tao,
        DROP COLUMN nguoi_tao_id, DROP COLUMN ly_do_tang, DROP COLUMN loai_don,
        MODIFY email_nhan VARCHAR(254) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL
    """)
