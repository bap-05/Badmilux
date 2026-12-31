"""Return cases. Keep the v1 table definitions immutable for revision 0019."""
from sqlalchemy import (
    BigInteger, CheckConstraint, Column, Computed, DateTime, Index, Integer,
    JSON, String, UniqueConstraint,
)
from sqlalchemy.dialects.mysql import MEDIUMBLOB

from app.models.shop import fk, pk, table, timestamp


cases = table(
    "yeu_cau_tra_hang", pk(), fk("don_hang_id", "don_hang"), fk("nguoi_gui_id", "nguoi_dung"),
    fk("thanh_toan_id", "thanh_toan"),
    Column("khoa_gui", String(36), nullable=False),
    Column("noi_dung_bam", String(64), nullable=False),
    Column("trang_thai", String(30), nullable=False),
    Column("phien_ban", Integer, nullable=False),
    Column("han_tra", DateTime, nullable=False),
    Column("tien_de_nghi", BigInteger),
    Column("ket_qua_hoan", String(20)),
    Column("ma_giao_dich", String(128), unique=True),
    timestamp(), timestamp("ngay_cap_nhat"),
    Column("don_dang_xu_ly", BigInteger, Computed(
        "CASE WHEN trang_thai IN ('CHO_DUYET','DUYET_TOAN_BO','DUYET_MOT_PHAN') THEN don_hang_id END"
    ), unique=True),
    UniqueConstraint("don_hang_id", "khoa_gui", name="uq_tra_hang_gui"),
    Index("ix_tra_hang_loc", "trang_thai", "ngay_tao"),
    CheckConstraint("trang_thai IN ('CHO_DUYET','DA_RUT','TU_CHOI','DUYET_TOAN_BO',"
                    "'DUYET_MOT_PHAN','DA_KIEM_NHAN')", name="ck_tra_hang_trang_thai"),
    CheckConstraint("tien_de_nghi >= 0 AND ket_qua_hoan IN ('DANG_CHO','THANH_CONG','THAT_BAI')",
                    name="ck_tra_hang_tien"),
)

lines = table(
    "chi_tiet_tra_hang", pk(), fk("yeu_cau_id", cases.name), fk("dong_don_id", "chi_tiet_don_hang"),
    Column("ly_do", String(30), nullable=False), Column("ghi_chu", String(500)),
    Column("yeu_cau", Integer, nullable=False), Column("duyet", Integer),
    Column("thuc_nhan", Integer), Column("chap_nhan", Integer), Column("nhap_kho", Integer),
    Column("ly_do_duyet", String(500)), Column("ly_do_kiem", String(500)),
    Column("tien_de_nghi", BigInteger),
    UniqueConstraint("yeu_cau_id", "dong_don_id", name="uq_tra_hang_dong"),
    CheckConstraint("yeu_cau > 0 AND duyet BETWEEN 0 AND yeu_cau AND thuc_nhan >= 0 "
                    "AND chap_nhan BETWEEN 0 AND LEAST(duyet,thuc_nhan) "
                    "AND nhap_kho BETWEEN 0 AND chap_nhan AND tien_de_nghi >= 0", name="ck_tra_hang_sl"),
)

events = table(
    "lich_su_tra_hang", pk(), fk("yeu_cau_id", cases.name), fk("nguoi_xu_ly_id", "nguoi_dung"),
    Column("tu", String(30)), Column("den", String(30), nullable=False),
    Column("ket_qua", JSON, nullable=False), timestamp(),
    Column("khoa", String(36), nullable=False),
    UniqueConstraint("yeu_cau_id", "khoa", name="uq_tra_hang_lich_su"),
)

photos = table(
    "minh_chung_tra_hang", pk(), fk("yeu_cau_id", cases.name), fk("nguoi_gui_id", "nguoi_dung"),
    Column("anh_webp", MEDIUMBLOB, nullable=False), timestamp(),
)
