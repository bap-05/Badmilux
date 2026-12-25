"""shop ERD tables

Revision ID: 0002_shop_erd
Revises: 0001_catalog
Create Date: 2026-12-25 22:44:59.590253
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0002_shop_erd'
down_revision: Union[str, None] = '0001_catalog'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.create_table(
        'khuyen_mai',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('ma_khuyen_mai', sa.String(length=80), nullable=False),
        sa.Column('ten_khuyen_mai', sa.String(length=150), nullable=False),
        sa.Column('loai_giam', sa.String(length=20), nullable=False),
        sa.Column('gia_tri', sa.BigInteger(), nullable=False),
        sa.Column('bat_dau', sa.DateTime(), nullable=False),
        sa.Column('ket_thuc', sa.DateTime(), nullable=False),
        sa.Column('trang_thai', sa.Boolean(), server_default=sa.text('1'), nullable=False),
        sa.CheckConstraint("ket_thuc > bat_dau AND ((loai_giam = 'PHAN_TRAM' AND gia_tri BETWEEN 1 AND 100) OR (loai_giam = 'SO_TIEN' AND gia_tri > 0))", name='ck_khuyen_mai_gia_tri_hieu_luc'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('ma_khuyen_mai'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'vai_tro',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('ten_vai_tro', sa.String(length=50), nullable=False),
        sa.Column('mo_ta', sa.String(length=255), nullable=True),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('ten_vai_tro'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'nguoi_dung',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('vai_tro_id', sa.BigInteger(), nullable=False),
        sa.Column('ho_ten', sa.String(length=150), nullable=False),
        sa.Column('ten_dang_nhap', sa.String(length=100), nullable=True),
        sa.Column('email', sa.String(length=254), nullable=False),
        sa.Column('mat_khau_bam', sa.String(length=255), nullable=True),
        sa.Column('so_dien_thoai', sa.String(length=20), nullable=True),
        sa.Column('anh_dai_dien', sa.String(length=500), nullable=True),
        sa.Column('trang_thai', sa.String(length=30), server_default='HOAT_DONG', nullable=False),
        sa.Column('ngay_tao', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('ngay_cap_nhat', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("trang_thai IN ('HOAT_DONG', 'KHOA', 'DA_XOA')", name='ck_nguoi_dung_trang_thai'),
        sa.ForeignKeyConstraint(['vai_tro_id'], ['vai_tro.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('email'),
        sa.UniqueConstraint('ten_dang_nhap'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'dia_chi',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('nguoi_dung_id', sa.BigInteger(), nullable=False),
        sa.Column('ten_nguoi_nhan', sa.String(length=150), nullable=False),
        sa.Column('so_dien_thoai', sa.String(length=20), nullable=False),
        sa.Column('ma_dia_chi', sa.String(length=20), nullable=True),
        sa.Column('dia_chi_chi_tiet', sa.String(length=255), nullable=False),
        sa.Column('mac_dinh', sa.Boolean(), server_default=sa.text('0'), nullable=False),
        sa.Column('nguoi_dung_mac_dinh_id', sa.BigInteger(), sa.Computed('CASE WHEN mac_dinh = 1 THEN nguoi_dung_id END'), nullable=True),
        sa.ForeignKeyConstraint(['nguoi_dung_id'], ['nguoi_dung.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('nguoi_dung_mac_dinh_id'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'don_hang',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('nguoi_dung_id', sa.BigInteger(), nullable=False),
        sa.Column('ma_don_hang', sa.String(length=50), nullable=False),
        sa.Column('khoa_xac_nhan', sa.String(length=100), nullable=False),
        sa.Column('ten_nguoi_nhan', sa.String(length=150), nullable=False),
        sa.Column('so_dien_thoai', sa.String(length=20), nullable=False),
        sa.Column('dia_chi_giao_hang', sa.String(length=500), nullable=False),
        sa.Column('email_nhan', sa.String(length=254), nullable=False),
        sa.Column('tien_hang', sa.BigInteger(), nullable=False),
        sa.Column('tien_giam', sa.BigInteger(), server_default=sa.text('0'), nullable=False),
        sa.Column('phi_van_chuyen', sa.BigInteger(), server_default=sa.text('0'), nullable=False),
        sa.Column('tong_tien', sa.BigInteger(), nullable=False),
        sa.Column('trang_thai', sa.String(length=30), nullable=False),
        sa.Column('ghi_chu', sa.String(length=255), nullable=True),
        sa.Column('ngay_dat', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('ngay_cap_nhat', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("trang_thai IN ('CHO_THANH_TOAN', 'CHO_XAC_NHAN', 'DA_THANH_TOAN', 'DANG_DONG_GOI', 'DANG_GIAO', 'DA_GIAO', 'HET_HAN', 'DA_HUY')", name='ck_don_hang_trang_thai'),
        sa.CheckConstraint('tien_hang >= 0 AND tien_giam BETWEEN 0 AND tien_hang AND phi_van_chuyen >= 0 AND tong_tien = tien_hang - tien_giam + phi_van_chuyen', name='ck_don_hang_tong_tien'),
        sa.ForeignKeyConstraint(['nguoi_dung_id'], ['nguoi_dung.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('ma_don_hang'),
        sa.UniqueConstraint('nguoi_dung_id', 'khoa_xac_nhan', name='uq_don_hang_khoa_xac_nhan'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_index('ix_don_hang_nguoi_dung_ngay', 'don_hang', ['nguoi_dung_id', 'ngay_dat'], unique=False)
    op.create_index('ix_don_hang_trang_thai_ngay', 'don_hang', ['trang_thai', 'ngay_dat'], unique=False)
    op.create_table(
        'gio_hang',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('nguoi_dung_id', sa.BigInteger(), nullable=False),
        sa.Column('ngay_tao', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('ngay_cap_nhat', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['nguoi_dung_id'], ['nguoi_dung.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('nguoi_dung_id', name='uq_gio_hang_nguoi_dung'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'hoi_thoai',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('khach_hang_id', sa.BigInteger(), nullable=False),
        sa.Column('admin_id', sa.BigInteger(), nullable=True),
        sa.Column('trang_thai', sa.String(length=30), nullable=False),
        sa.Column('ngay_tao', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('ngay_cap_nhat', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("trang_thai IN ('AI_DANG_HO_TRO', 'CHO_NHAN_VIEN', 'NHAN_VIEN_DANG_XU_LY', 'DA_DONG')", name='ck_hoi_thoai_trang_thai'),
        sa.ForeignKeyConstraint(['admin_id'], ['nguoi_dung.id']),
        sa.ForeignKeyConstraint(['khach_hang_id'], ['nguoi_dung.id']),
        sa.PrimaryKeyConstraint('id'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_index('ix_hoi_thoai_admin_trang_thai', 'hoi_thoai', ['admin_id', 'trang_thai'], unique=False)
    op.create_index('ix_hoi_thoai_khach_hang_ngay', 'hoi_thoai', ['khach_hang_id', 'ngay_cap_nhat'], unique=False)
    op.create_table(
        'ma_otp',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('nguoi_dung_id', sa.BigInteger(), nullable=False),
        sa.Column('ma_otp_bam', sa.String(length=255), nullable=False),
        sa.Column('muc_dich', sa.String(length=30), nullable=False),
        sa.Column('het_han_luc', sa.DateTime(), nullable=False),
        sa.Column('da_su_dung_luc', sa.DateTime(), nullable=True),
        sa.Column('so_lan_thu', sa.Integer(), server_default=sa.text('0'), nullable=False),
        sa.Column('ngay_tao', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint('so_lan_thu >= 0 AND het_han_luc > ngay_tao', name='ck_ma_otp_hieu_luc'),
        sa.ForeignKeyConstraint(['nguoi_dung_id'], ['nguoi_dung.id']),
        sa.PrimaryKeyConstraint('id'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_index('ix_ma_otp_nguoi_dung_muc_dich', 'ma_otp', ['nguoi_dung_id', 'muc_dich', 'het_han_luc'], unique=False)
    op.create_table(
        'phien_dang_nhap',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('nguoi_dung_id', sa.BigInteger(), nullable=False),
        sa.Column('ma_phien_bam', sa.String(length=128), nullable=False),
        sa.Column('ngay_tao', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('het_han_luc', sa.DateTime(), nullable=False),
        sa.Column('thu_hoi_luc', sa.DateTime(), nullable=True),
        sa.CheckConstraint('het_han_luc > ngay_tao', name='ck_phien_dang_nhap_hieu_luc'),
        sa.ForeignKeyConstraint(['nguoi_dung_id'], ['nguoi_dung.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('ma_phien_bam'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_index('ix_phien_dang_nhap_nguoi_dung_han', 'phien_dang_nhap', ['nguoi_dung_id', 'het_han_luc'], unique=False)
    op.create_table(
        'san_pham_khuyen_mai',
        sa.Column('san_pham_id', sa.BigInteger(), nullable=False),
        sa.Column('khuyen_mai_id', sa.BigInteger(), nullable=False),
        sa.ForeignKeyConstraint(['khuyen_mai_id'], ['khuyen_mai.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['san_pham_id'], ['san_pham.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('san_pham_id', 'khuyen_mai_id'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'tai_khoan_lien_ket',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('nguoi_dung_id', sa.BigInteger(), nullable=False),
        sa.Column('nha_cung_cap', sa.String(length=20), nullable=False),
        sa.Column('ma_tai_khoan', sa.String(length=255, collation='utf8mb4_bin'), nullable=False),
        sa.Column('ngay_lien_ket', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['nguoi_dung_id'], ['nguoi_dung.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('nguoi_dung_id', 'nha_cung_cap', name='uq_tai_khoan_lien_ket_nha_cung_cap'),
        sa.UniqueConstraint('nha_cung_cap', 'ma_tai_khoan', name='uq_tai_khoan_lien_ket_dinh_danh'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'chi_tiet_don_hang',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('don_hang_id', sa.BigInteger(), nullable=False),
        sa.Column('bien_the_id', sa.BigInteger(), nullable=False),
        sa.Column('ten_san_pham', sa.String(length=255), nullable=False),
        sa.Column('ma_sku', sa.String(length=80), nullable=False),
        sa.Column('mo_ta_bien_the', sa.JSON(), nullable=False),
        sa.Column('so_luong', sa.Integer(), nullable=False),
        sa.Column('don_gia', sa.BigInteger(), nullable=False),
        sa.Column('giam_gia_moi_sp', sa.BigInteger(), server_default=sa.text('0'), nullable=False),
        sa.CheckConstraint('so_luong > 0 AND don_gia >= 0 AND giam_gia_moi_sp BETWEEN 0 AND don_gia', name='ck_chi_tiet_don_hang_gia_so_luong'),
        sa.ForeignKeyConstraint(['bien_the_id'], ['bien_the_san_pham.id']),
        sa.ForeignKeyConstraint(['don_hang_id'], ['don_hang.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('don_hang_id', 'bien_the_id', name='uq_chi_tiet_don_hang_sku'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'chi_tiet_gio_hang',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('gio_hang_id', sa.BigInteger(), nullable=False),
        sa.Column('bien_the_id', sa.BigInteger(), nullable=False),
        sa.Column('so_luong', sa.Integer(), nullable=False),
        sa.Column('ngay_them', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint('so_luong > 0', name='ck_chi_tiet_gio_hang_so_luong'),
        sa.ForeignKeyConstraint(['bien_the_id'], ['bien_the_san_pham.id']),
        sa.ForeignKeyConstraint(['gio_hang_id'], ['gio_hang.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('gio_hang_id', 'bien_the_id', name='uq_chi_tiet_gio_hang_sku'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'de_xuat_dat_hang',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('hoi_thoai_id', sa.BigInteger(), nullable=False),
        sa.Column('don_hang_id', sa.BigInteger(), nullable=True),
        sa.Column('khoa_xac_nhan', sa.String(length=100), nullable=False),
        sa.Column('ban_xem_truoc', sa.JSON(), nullable=False),
        sa.Column('trang_thai', sa.String(length=30), nullable=False),
        sa.Column('ngay_tao', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('het_han_luc', sa.DateTime(), nullable=False),
        sa.CheckConstraint('het_han_luc > ngay_tao', name='ck_de_xuat_dat_hang_hieu_luc'),
        sa.ForeignKeyConstraint(['don_hang_id'], ['don_hang.id']),
        sa.ForeignKeyConstraint(['hoi_thoai_id'], ['hoi_thoai.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('don_hang_id', name='uq_de_xuat_dat_hang_don'),
        sa.UniqueConstraint('khoa_xac_nhan'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'lich_su_trang_thai',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('don_hang_id', sa.BigInteger(), nullable=False),
        sa.Column('nguoi_cap_nhat_id', sa.BigInteger(), nullable=True),
        sa.Column('trang_thai_cu', sa.String(length=30), nullable=True),
        sa.Column('trang_thai_moi', sa.String(length=30), nullable=False),
        sa.Column('ghi_chu', sa.String(length=255), nullable=True),
        sa.Column('ngay_thay_doi', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['don_hang_id'], ['don_hang.id']),
        sa.ForeignKeyConstraint(['nguoi_cap_nhat_id'], ['nguoi_dung.id']),
        sa.PrimaryKeyConstraint('id'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_index('ix_lich_su_trang_thai_don_ngay', 'lich_su_trang_thai', ['don_hang_id', 'ngay_thay_doi'], unique=False)
    op.create_table(
        'tac_vu_email',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('don_hang_id', sa.BigInteger(), nullable=True),
        sa.Column('khoa_gui', sa.String(length=255), nullable=False),
        sa.Column('email_nhan', sa.String(length=254), nullable=False),
        sa.Column('mau_email', sa.String(length=80), nullable=False),
        sa.Column('du_lieu', sa.JSON(), nullable=False),
        sa.Column('trang_thai', sa.String(length=30), nullable=False),
        sa.Column('so_lan_thu', sa.Integer(), server_default=sa.text('0'), nullable=False),
        sa.Column('thu_lai_luc', sa.DateTime(), nullable=True),
        sa.Column('loi', sa.Text(), nullable=True),
        sa.Column('ngay_tao', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('da_gui_luc', sa.DateTime(), nullable=True),
        sa.CheckConstraint('so_lan_thu >= 0', name='ck_tac_vu_email_so_lan_thu'),
        sa.ForeignKeyConstraint(['don_hang_id'], ['don_hang.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('khoa_gui'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_index('ix_tac_vu_email_trang_thai_han', 'tac_vu_email', ['trang_thai', 'thu_lai_luc'], unique=False)
    op.create_table(
        'thanh_toan',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('don_hang_id', sa.BigInteger(), nullable=False),
        sa.Column('phuong_thuc', sa.String(length=20), nullable=False),
        sa.Column('so_tien', sa.BigInteger(), nullable=False),
        sa.Column('don_vi', sa.String(length=3), server_default='VND', nullable=False),
        sa.Column('trang_thai', sa.String(length=30), nullable=False),
        sa.Column('stripe_checkout_session_id', sa.String(length=255, collation='utf8mb4_bin'), nullable=True),
        sa.Column('stripe_payment_intent_id', sa.String(length=255, collation='utf8mb4_bin'), nullable=True),
        sa.Column('don_hang_da_thu_id', sa.BigInteger(), sa.Computed('CASE WHEN ngay_thanh_toan IS NOT NULL THEN don_hang_id END'), nullable=True),
        sa.Column('ngay_tao', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('ngay_thanh_toan', sa.DateTime(), nullable=True),
        sa.CheckConstraint("phuong_thuc IN ('STRIPE', 'COD') AND so_tien >= 0", name='ck_thanh_toan_phuong_thuc'),
        sa.CheckConstraint("trang_thai IN ('DANG_CHO', 'THANH_CONG', 'THAT_BAI', 'HET_HAN') AND (trang_thai = 'THANH_CONG') = (ngay_thanh_toan IS NOT NULL)", name='ck_thanh_toan_trang_thai'),
        sa.ForeignKeyConstraint(['don_hang_id'], ['don_hang.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('don_hang_da_thu_id'),
        sa.UniqueConstraint('stripe_checkout_session_id'),
        sa.UniqueConstraint('stripe_payment_intent_id'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_table(
        'tin_nhan',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('hoi_thoai_id', sa.BigInteger(), nullable=False),
        sa.Column('nguoi_gui_id', sa.BigInteger(), nullable=True),
        sa.Column('loai_nguoi_gui', sa.String(length=10), nullable=False),
        sa.Column('ma_tin_client', sa.String(length=100), nullable=True),
        sa.Column('noi_dung', sa.Text(), nullable=False),
        sa.Column('ngay_gui', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('ngay_doc', sa.DateTime(), nullable=True),
        sa.CheckConstraint("(loai_nguoi_gui = 'AI' AND nguoi_gui_id IS NULL) OR (loai_nguoi_gui IN ('KHACH', 'ADMIN') AND nguoi_gui_id IS NOT NULL)", name='ck_tin_nhan_nguoi_gui'),
        sa.ForeignKeyConstraint(['hoi_thoai_id'], ['hoi_thoai.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['nguoi_gui_id'], ['nguoi_dung.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('hoi_thoai_id', 'ma_tin_client', name='uq_tin_nhan_ma_tin_client'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_index('ix_tin_nhan_hoi_thoai_ngay', 'tin_nhan', ['hoi_thoai_id', 'ngay_gui', 'id'], unique=False)
    op.create_table(
        'giu_ton_kho',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('chi_tiet_don_hang_id', sa.BigInteger(), nullable=False),
        sa.Column('so_luong', sa.Integer(), nullable=False),
        sa.Column('trang_thai', sa.String(length=30), nullable=False),
        sa.Column('ngay_giu', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('het_han_luc', sa.DateTime(), nullable=False),
        sa.Column('ngay_cap_nhat', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("trang_thai IN ('DANG_GIU', 'DA_TRU', 'DA_NHA')", name='ck_giu_ton_kho_trang_thai'),
        sa.CheckConstraint('so_luong > 0 AND het_han_luc > ngay_giu', name='ck_giu_ton_kho_hieu_luc'),
        sa.ForeignKeyConstraint(['chi_tiet_don_hang_id'], ['chi_tiet_don_hang.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('chi_tiet_don_hang_id', name='uq_giu_ton_kho_dong_don'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.create_index('ix_giu_ton_kho_trang_thai_han', 'giu_ton_kho', ['trang_thai', 'het_han_luc'], unique=False)
    op.create_table(
        'su_kien_thanh_toan',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('thanh_toan_id', sa.BigInteger(), nullable=True),
        sa.Column('ma_su_kien_stripe', sa.String(length=255, collation='utf8mb4_bin'), nullable=False),
        sa.Column('loai_su_kien', sa.String(length=100), nullable=False),
        sa.Column('du_lieu', sa.JSON(), nullable=False),
        sa.Column('trang_thai', sa.String(length=30), nullable=False),
        sa.Column('ngay_nhan', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.Column('da_xu_ly_luc', sa.DateTime(), nullable=True),
        sa.Column('loi', sa.Text(), nullable=True),
        sa.ForeignKeyConstraint(['thanh_toan_id'], ['thanh_toan.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('ma_su_kien_stripe'),
        mysql_charset='utf8mb4',
        mysql_collate='utf8mb4_unicode_ci',
        mysql_engine='InnoDB'
    )
    op.add_column('bien_the_san_pham', sa.Column('trong_luong', sa.String(length=20), nullable=True))
    op.add_column('bien_the_san_pham', sa.Column('mau_sac', sa.String(length=80), nullable=True))
    op.add_column('bien_the_san_pham', sa.Column('kich_thuoc', sa.String(length=80), nullable=True))
    op.add_column('bien_the_san_pham', sa.Column('thong_so', sa.JSON(), nullable=True))
    op.add_column('danh_muc', sa.Column('mo_ta', sa.Text(), nullable=True))
    op.add_column('san_pham', sa.Column('ngay_tao', sa.DateTime(), server_default=sa.text('now()'), nullable=False))
    op.add_column('san_pham', sa.Column('ngay_cap_nhat', sa.DateTime(), server_default=sa.text('now()'), nullable=False))
    op.add_column('thuong_hieu', sa.Column('mo_ta', sa.Text(), nullable=True))

def downgrade() -> None:
    op.drop_column('thuong_hieu', 'mo_ta')
    op.drop_column('san_pham', 'ngay_cap_nhat')
    op.drop_column('san_pham', 'ngay_tao')
    op.drop_column('danh_muc', 'mo_ta')
    op.drop_column('bien_the_san_pham', 'thong_so')
    op.drop_column('bien_the_san_pham', 'kich_thuoc')
    op.drop_column('bien_the_san_pham', 'mau_sac')
    op.drop_column('bien_the_san_pham', 'trong_luong')
    op.drop_table('su_kien_thanh_toan')
    op.drop_table('giu_ton_kho')
    op.drop_table('tin_nhan')
    op.drop_table('thanh_toan')
    op.drop_table('tac_vu_email')
    op.drop_table('lich_su_trang_thai')
    op.drop_table('de_xuat_dat_hang')
    op.drop_table('chi_tiet_gio_hang')
    op.drop_table('chi_tiet_don_hang')
    op.drop_table('tai_khoan_lien_ket')
    op.drop_table('san_pham_khuyen_mai')
    op.drop_table('phien_dang_nhap')
    op.drop_table('ma_otp')
    op.drop_table('hoi_thoai')
    op.drop_table('gio_hang')
    op.drop_table('don_hang')
    op.drop_table('dia_chi')
    op.drop_table('nguoi_dung')
    op.drop_table('vai_tro')
    op.drop_table('khuyen_mai')
