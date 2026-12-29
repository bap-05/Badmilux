"""Store racket customization per cart and order line."""
from alembic import op
import sqlalchemy as sa

revision = "0013_racket_options"
down_revision = "0012_email_verification"
branch_labels = None
depends_on = None

parents = ("gio_hang", "don_hang")
common = ("bien_the_day_id", "muc_cang_kg", "mau_day", "bien_the_quan_can_id", "mau_quan_can", "ghi_chu")
charges = ("gia_day", "gia_quan_can", "phi_cang_day", "trang_thai_cang_day")


def upgrade():
    for parent in parents:
        table = "chi_tiet_" + parent
        # Each ALTER commits separately on MySQL. Allow resuming after one completed table.
        if not op.get_context().as_sql and op.get_bind().scalar(sa.text(
            "SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() "
            "AND table_name=:table AND index_name=:idx"
        ), {"table": table, "idx": f"uq_{parent}_cau_hinh"}):
            continue
        extra = "" if parent == "gio_hang" else """
            ADD gia_day BIGINT NULL, ADD gia_quan_can BIGINT NULL, ADD phi_cang_day BIGINT NULL,
            ADD trang_thai_cang_day VARCHAR(30) NULL,
            ADD CONSTRAINT ck_ctdh_gia_cang CHECK (gia_day >= 0 AND gia_quan_can >= 0 AND phi_cang_day >= 0),
            ADD CONSTRAINT ck_ctdh_cang CHECK (trang_thai_cang_day IN ('CHO_CANG','DANG_CANG','HOAN_THANH')),
        """
        op.execute(f"""
            ALTER TABLE {table}
            ADD bien_the_day_id BIGINT NULL, ADD muc_cang_kg DECIMAL(4,1) NULL,
            ADD mau_day VARCHAR(50) NULL, ADD bien_the_quan_can_id BIGINT NULL,
            ADD mau_quan_can VARCHAR(50) NULL, ADD ghi_chu VARCHAR(255) NULL,
            ADD CONSTRAINT fk_{parent}_day FOREIGN KEY (bien_the_day_id) REFERENCES bien_the_san_pham(id),
            ADD CONSTRAINT fk_{parent}_can FOREIGN KEY (bien_the_quan_can_id) REFERENCES bien_the_san_pham(id),
            ADD CONSTRAINT ck_{parent}_muc_cang CHECK (muc_cang_kg > 0),
            {extra}
            ADD UNIQUE INDEX uq_{parent}_cau_hinh (
                {parent}_id, bien_the_id, (COALESCE(bien_the_day_id, 0)), (COALESCE(muc_cang_kg, 0)),
                (COALESCE(mau_day, '')), (COALESCE(bien_the_quan_can_id, 0)),
                (COALESCE(mau_quan_can, '')), (COALESCE(ghi_chu, ''))
            ),
            DROP INDEX uq_{table}_sku
        """)


def downgrade():
    for parent in parents:
        fields = common + (charges if parent == "don_hang" else ())
        used = " OR ".join(f"{field} IS NOT NULL" for field in fields)
        if op.get_bind().scalar(sa.text(f"SELECT 1 FROM chi_tiet_{parent} WHERE {used} LIMIT 1")):
            raise RuntimeError("Cannot downgrade without losing customization data")
    for parent in parents:
        table = "chi_tiet_" + parent
        fields = common + (charges if parent == "don_hang" else ())
        extra = "DROP CHECK ck_ctdh_cang, DROP CHECK ck_ctdh_gia_cang," if parent == "don_hang" else ""
        op.execute(f"""
            ALTER TABLE {table}
            ADD UNIQUE INDEX uq_{table}_sku ({parent}_id, bien_the_id),
            DROP FOREIGN KEY fk_{parent}_day, DROP FOREIGN KEY fk_{parent}_can,
            DROP CHECK ck_{parent}_muc_cang, {extra}
            DROP INDEX uq_{parent}_cau_hinh,
            {', '.join('DROP COLUMN ' + field for field in fields)}
        """)
