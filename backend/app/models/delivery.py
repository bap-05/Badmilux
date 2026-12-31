"""Receipt disputes are independent of merchandise returns."""
from sqlalchemy import CheckConstraint, Column, DateTime, Integer, String, UniqueConstraint

from app.models.shop import fk, pk, table, timestamp


receipts = table(
    "xac_minh_giao_hang", pk(), fk("don_hang_id", "don_hang"),
    fk("dong_don_id", "chi_tiet_don_hang"), fk("lan_giao_id", "lich_su_trang_thai"),
    fk("nguoi_bao_id", "nguoi_dung"), Column("khach_da_nhan", Integer, nullable=False),
    Column("mo_ta", String(1000), nullable=False), timestamp(),
    fk("nguoi_xac_minh_id", "nguoi_dung", nullable=True),
    Column("da_xac_minh", Integer), Column("ket_luan", String(500)), Column("ngay_xac_minh", DateTime),
    UniqueConstraint("dong_don_id", name="uq_xac_minh_dong_don"),
    CheckConstraint("khach_da_nhan >= 0 AND (da_xac_minh IS NULL OR da_xac_minh >= 0)",
                    name="ck_xac_minh_so_luong"),
)
