"""Stock movements and per-product / per-SKU promotion limits."""
from alembic import op
import sqlalchemy as sa

revision = "0010_inventory_promotions"
down_revision = "0009_message_images"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        ALTER TABLE khuyen_mai
        ADD pham_vi VARCHAR(24) NOT NULL DEFAULT 'DANH_SACH',
        ADD CONSTRAINT ck_km_pham_vi CHECK (pham_vi IN ('DANH_SACH','TOAN_CUA_HANG'))
    """)
    op.execute("""
        ALTER TABLE san_pham_khuyen_mai
        ADD gia_tri_giam_rieng BIGINT NULL,
        ADD so_luong_gioi_han INT NULL,
        ADD CONSTRAINT ck_spkm_giam CHECK (gia_tri_giam_rieng >= 0),
        ADD CONSTRAINT ck_spkm_han CHECK (so_luong_gioi_han > 0)
    """)
    op.create_table(
        "bien_the_khuyen_mai",
        sa.Column("khuyen_mai_id", sa.BigInteger, sa.ForeignKey("khuyen_mai.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("bien_the_id", sa.BigInteger, sa.ForeignKey("bien_the_san_pham.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("gia_tri_giam_rieng", sa.BigInteger),
        sa.Column("so_luong_gioi_han", sa.Integer),
        sa.CheckConstraint("gia_tri_giam_rieng >= 0", name="ck_btkm_giam"),
        sa.CheckConstraint("so_luong_gioi_han > 0", name="ck_btkm_han"),
        mysql_engine="InnoDB",
    )
    op.execute("""
        ALTER TABLE chi_tiet_don_hang
        ADD khuyen_mai_id BIGINT NULL,
        ADD so_luong_duoc_giam INT NOT NULL DEFAULT 0,
        ADD INDEX ix_ctdh_km_sku (khuyen_mai_id,bien_the_id),
        ADD CONSTRAINT fk_ctdh_km FOREIGN KEY (khuyen_mai_id) REFERENCES khuyen_mai(id),
        ADD CONSTRAINT ck_ctdh_sl_giam CHECK (so_luong_duoc_giam BETWEEN 0 AND so_luong)
    """)
    op.create_table(
        "lich_su_kho",
        sa.Column("id", sa.BigInteger, primary_key=True),
        sa.Column("bien_the_id", sa.BigInteger, sa.ForeignKey("bien_the_san_pham.id"), nullable=False),
        sa.Column("nguoi_thuc_hien_id", sa.BigInteger, sa.ForeignKey("nguoi_dung.id")),
        sa.Column("loai_giao_dich", sa.String(30), nullable=False),
        sa.Column("so_luong_truoc", sa.Integer, nullable=False),
        sa.Column("so_luong_thay_doi", sa.Integer, nullable=False),
        sa.Column("so_luong_sau", sa.Integer, nullable=False),
        sa.Column("ly_do", sa.String(255)),
        sa.Column("ngay_thuc_hien", sa.DateTime, nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("so_luong_truoc >= 0 AND so_luong_sau >= 0 AND so_luong_sau = so_luong_truoc + so_luong_thay_doi", name="ck_kho_so_luong"),
        mysql_engine="InnoDB",
    )


def downgrade():
    op.drop_table("lich_su_kho")
    op.execute("""ALTER TABLE chi_tiet_don_hang DROP FOREIGN KEY fk_ctdh_km,
        DROP CHECK ck_ctdh_sl_giam, DROP INDEX ix_ctdh_km_sku, DROP khuyen_mai_id, DROP so_luong_duoc_giam""")
    op.drop_table("bien_the_khuyen_mai")
    op.execute("""ALTER TABLE san_pham_khuyen_mai DROP CHECK ck_spkm_giam,
        DROP CHECK ck_spkm_han, DROP gia_tri_giam_rieng, DROP so_luong_gioi_han""")
    op.execute("ALTER TABLE khuyen_mai DROP CHECK ck_km_pham_vi, DROP pham_vi")
