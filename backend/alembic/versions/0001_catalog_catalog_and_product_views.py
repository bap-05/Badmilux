"""catalog and product views

Revision ID: 0001_catalog
Revises:
Create Date: 2026-12-25 22:39:37.215632
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '0001_catalog'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    op.create_table(
        'danh_muc',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('danh_muc_cha_id', sa.BigInteger(), nullable=True),
        sa.Column('ma_danh_muc', sa.String(length=100), nullable=False),
        sa.Column('ten_danh_muc', sa.String(length=150), nullable=False),
        sa.Column('trang_thai', sa.Boolean(), server_default=sa.text('1'), nullable=False),
        sa.ForeignKeyConstraint(['danh_muc_cha_id'], ['danh_muc.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('ma_danh_muc'),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )
    op.create_index(op.f('ix_danh_muc_danh_muc_cha_id'), 'danh_muc', ['danh_muc_cha_id'], unique=False)
    op.create_table(
        'thuong_hieu',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('ten_thuong_hieu', sa.String(length=150), nullable=False),
        sa.Column('trang_thai', sa.Boolean(), server_default=sa.text('1'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('ten_thuong_hieu'),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )
    op.create_table(
        'san_pham',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('duong_dan', sa.String(length=120), nullable=False),
        sa.Column('danh_muc_id', sa.BigInteger(), nullable=False),
        sa.Column('thuong_hieu_id', sa.BigInteger(), nullable=False),
        sa.Column('ten_san_pham', sa.String(length=255), nullable=False),
        sa.Column('mo_ta', sa.Text(), nullable=False),
        sa.Column('thong_so', sa.JSON(), nullable=False),
        sa.Column('mau_minh_hoa', sa.String(length=7), server_default='#183f32', nullable=False),
        sa.Column('mau_nhan', sa.String(length=7), server_default='#c8f45d', nullable=False),
        sa.Column('nhan_hien_thi', sa.String(length=80), nullable=True),
        sa.Column('noi_bat', sa.Boolean(), server_default=sa.text('0'), nullable=False),
        sa.Column('trang_thai', sa.Boolean(), server_default=sa.text('1'), nullable=False),
        sa.Column('luot_xem', sa.BigInteger(), server_default=sa.text('0'), nullable=False),
        sa.CheckConstraint('luot_xem >= 0', name='ck_san_pham_luot_xem'),
        sa.ForeignKeyConstraint(['danh_muc_id'], ['danh_muc.id']),
        sa.ForeignKeyConstraint(['thuong_hieu_id'], ['thuong_hieu.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('duong_dan'),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )
    op.create_index(op.f('ix_san_pham_danh_muc_id'), 'san_pham', ['danh_muc_id'], unique=False)
    op.create_index(op.f('ix_san_pham_thuong_hieu_id'), 'san_pham', ['thuong_hieu_id'], unique=False)
    op.create_table(
        'bien_the_san_pham',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('san_pham_id', sa.BigInteger(), nullable=False),
        sa.Column('ma_sku', sa.String(length=80), nullable=False),
        sa.Column('ten_bien_the', sa.String(length=100), nullable=False),
        sa.Column('gia_ban', sa.BigInteger(), nullable=False),
        sa.Column('gia_goc', sa.BigInteger(), nullable=False),
        sa.Column('so_luong_ton', sa.Integer(), server_default=sa.text('0'), nullable=False),
        sa.Column('trang_thai', sa.Boolean(), server_default=sa.text('1'), nullable=False),
        sa.CheckConstraint('gia_ban >= 0', name='ck_bien_the_gia_ban'),
        sa.CheckConstraint('gia_goc >= gia_ban', name='ck_bien_the_gia_goc'),
        sa.CheckConstraint('so_luong_ton >= 0', name='ck_bien_the_so_luong_ton'),
        sa.ForeignKeyConstraint(['san_pham_id'], ['san_pham.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('ma_sku'),
        sa.UniqueConstraint('san_pham_id', 'ten_bien_the', name='uq_bien_the_san_pham_ten'),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )
    op.create_table(
        'hinh_anh_san_pham',
        sa.Column('id', sa.BigInteger(), nullable=False),
        sa.Column('san_pham_id', sa.BigInteger(), nullable=False),
        sa.Column('duong_dan', sa.String(length=500), nullable=False),
        sa.Column('thu_tu', sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(['san_pham_id'], ['san_pham.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('san_pham_id', 'thu_tu', name='uq_hinh_anh_san_pham_thu_tu'),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )
    op.create_table(
        'luot_xem_san_pham',
        sa.Column('san_pham_id', sa.BigInteger(), nullable=False),
        sa.Column('ma_luot_mo', sa.Uuid(), nullable=False),
        sa.Column('ngay_tao', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['san_pham_id'], ['san_pham.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('san_pham_id', 'ma_luot_mo'),
        mysql_engine="InnoDB",
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
    )

def downgrade() -> None:
    op.drop_table('luot_xem_san_pham')
    op.drop_table('hinh_anh_san_pham')
    op.drop_table('bien_the_san_pham')
    op.drop_table('san_pham')
    op.drop_table('thuong_hieu')
    op.drop_table('danh_muc')
