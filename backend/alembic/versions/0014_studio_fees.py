"""Independent labor charges for racket services."""
from alembic import op

revision = "0014_studio_fees"
down_revision = "0013_racket_options"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        CREATE TABLE cau_hinh_cong_vot (
            id INTEGER PRIMARY KEY,
            phi_cang_day BIGINT NOT NULL,
            phi_quan_can BIGINT NOT NULL,
            CONSTRAINT ck_cong_vot CHECK (id=1 AND phi_cang_day BETWEEN 0 AND 10000000
                AND phi_quan_can BETWEEN 0 AND 10000000)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """)
    op.execute("INSERT INTO cau_hinh_cong_vot VALUES (1, 80000, 0)")
    op.execute("""ALTER TABLE chi_tiet_don_hang ADD phi_quan_can BIGINT NULL,
        ADD CONSTRAINT ck_ctdh_phi_can CHECK (phi_quan_can >= 0)""")


def downgrade():
    op.execute("""ALTER TABLE chi_tiet_don_hang DROP CHECK ck_ctdh_phi_can,
        DROP COLUMN phi_quan_can""")
    op.drop_table("cau_hinh_cong_vot")
