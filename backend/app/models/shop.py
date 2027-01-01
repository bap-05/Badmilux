from sqlalchemy import (
    JSON, BigInteger, Boolean, CheckConstraint, Column, Computed, DateTime,
    ForeignKey, Index, Integer, Numeric, String, Table, Text, UniqueConstraint, func, text,
)

from app.db.base import Base


def table(name, *columns):
    return Table(name, Base.metadata, *columns, mysql_engine="InnoDB", mysql_charset="utf8mb4",
                 mysql_collate="utf8mb4_unicode_ci")


def pk():
    return Column("id", BigInteger, primary_key=True)


def fk(name, target, *, nullable=False, ondelete=None):
    return Column(name, BigInteger, ForeignKey(f"{target}.id", ondelete=ondelete), nullable=nullable)


def timestamp(name="ngay_tao"):
    return Column(name, DateTime, nullable=False, server_default=func.now())


studio_defaults = table(
    "cau_hinh_cong_vot", Column("id", Integer, primary_key=True, autoincrement=False),
    Column("phi_cang_day", BigInteger, nullable=False),
    Column("phi_quan_can", BigInteger, nullable=False),
    CheckConstraint("id=1 AND phi_cang_day BETWEEN 0 AND 10000000 AND phi_quan_can BETWEEN 0 AND 10000000", name="ck_cong_vot"),
)

roles = table(
    "vai_tro", pk(),
    Column("ten_vai_tro", String(50), nullable=False, unique=True),
    Column("mo_ta", String(255)),
)

users = table(
    "nguoi_dung", pk(), fk("vai_tro_id", "vai_tro"),
    Column("ho_ten", String(150), nullable=False),
    Column("ten_dang_nhap", String(100), unique=True),
    Column("email", String(254), nullable=False, unique=True),
    Column("mat_khau_bam", String(255)),
    Column("so_dien_thoai", String(20)),
    Column("anh_dai_dien", String(500)),
    Column("trang_thai", String(30), nullable=False, server_default="HOAT_DONG"),
    Column("email_da_xac_minh", Boolean, nullable=False, server_default=text("0")),
    Column("so_lan_dang_nhap_sai", Integer, nullable=False, server_default=text("0")),
    Column("khoa_dang_nhap_den", DateTime),
    timestamp(), timestamp("ngay_cap_nhat"),
    CheckConstraint("trang_thai IN ('HOAT_DONG', 'KHOA', 'DA_XOA')", name="ck_nguoi_dung_trang_thai"),
)

favorites = table(
    "danh_sach_yeu_thich",
    Column(
        "id_nguoi_dung", BigInteger,
        ForeignKey("nguoi_dung.id", name="fk_danh_sach_yeu_thich_nguoi_dung", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column(
        "id_bien_the_san_pham", BigInteger,
        ForeignKey("bien_the_san_pham.id", name="fk_danh_sach_yeu_thich_bien_the", ondelete="CASCADE"),
        primary_key=True,
    ),
    timestamp("ngay_them"),
    Index("ix_danh_sach_yeu_thich_bien_the", "id_bien_the_san_pham"),
)

identities = table(
    "tai_khoan_lien_ket", pk(), fk("nguoi_dung_id", "nguoi_dung"),
    Column("nha_cung_cap", String(20), nullable=False),
    Column("ma_tai_khoan", String(255, collation="utf8mb4_bin"), nullable=False),
    timestamp("ngay_lien_ket"),
    UniqueConstraint("nha_cung_cap", "ma_tai_khoan", name="uq_tai_khoan_lien_ket_dinh_danh"),
    UniqueConstraint("nguoi_dung_id", "nha_cung_cap", name="uq_tai_khoan_lien_ket_nha_cung_cap"),
)

otps = table(
    "ma_otp", pk(), fk("nguoi_dung_id", "nguoi_dung"),
    Column("ma_otp_bam", String(255), nullable=False),
    Column("muc_dich", String(30), nullable=False),
    Column("het_han_luc", DateTime, nullable=False),
    Column("da_su_dung_luc", DateTime),
    Column("so_lan_thu", Integer, nullable=False, server_default=text("0")),
    timestamp(),
    Index("ix_ma_otp_nguoi_dung_muc_dich", "nguoi_dung_id", "muc_dich", "het_han_luc"),
    CheckConstraint("so_lan_thu >= 0 AND het_han_luc > ngay_tao", name="ck_ma_otp_hieu_luc"),
)

sessions = table(
    "phien_dang_nhap", pk(), fk("nguoi_dung_id", "nguoi_dung"),
    Column("ma_phien_bam", String(128), nullable=False, unique=True),
    timestamp(), Column("het_han_luc", DateTime, nullable=False),
    Column("thu_hoi_luc", DateTime),
    Index("ix_phien_dang_nhap_nguoi_dung_han", "nguoi_dung_id", "het_han_luc"),
    CheckConstraint("het_han_luc > ngay_tao", name="ck_phien_dang_nhap_hieu_luc"),
)

addresses = table(
    "dia_chi", pk(), fk("nguoi_dung_id", "nguoi_dung"),
    Column("ten_nguoi_nhan", String(150), nullable=False),
    Column("so_dien_thoai", String(20), nullable=False),
    Column("ma_dia_chi", String(20)),
    Column("dia_chi_chi_tiet", String(255), nullable=False),
    Column("mac_dinh", Boolean, nullable=False, server_default=text("0")),
    Column("nguoi_dung_mac_dinh_id", BigInteger,
           Computed("CASE WHEN mac_dinh = 1 THEN nguoi_dung_id END"), unique=True),
)

carts = table(
    "gio_hang", pk(), fk("nguoi_dung_id", "nguoi_dung", ondelete="CASCADE"),
    timestamp(), timestamp("ngay_cap_nhat"),
    UniqueConstraint("nguoi_dung_id", name="uq_gio_hang_nguoi_dung"),
)

def racket_options(parent):
    # MySQL allows repeated NULLs in unique indexes. Normalize optional settings
    # so the same plain SKU still occupies just one line per cart/order.
    return (
        fk("bien_the_day_id", "bien_the_san_pham", nullable=True),
        Column("muc_cang_kg", Numeric(4, 1)),
        Column("mau_day", String(50)),
        fk("bien_the_quan_can_id", "bien_the_san_pham", nullable=True),
        Column("mau_quan_can", String(50)),
        Column("ghi_chu", String(255)),
        CheckConstraint("muc_cang_kg > 0", name=f"ck_{parent}_muc_cang"),
        Index(f"uq_{parent}_cau_hinh", parent + "_id", "bien_the_id",
              text("(COALESCE(bien_the_day_id, 0))"), text("(COALESCE(muc_cang_kg, 0))"),
              text("(COALESCE(mau_day, ''))"), text("(COALESCE(bien_the_quan_can_id, 0))"),
              text("(COALESCE(mau_quan_can, ''))"), text("(COALESCE(ghi_chu, ''))"), unique=True),
    )


cart_items = table(
    "chi_tiet_gio_hang", pk(), fk("gio_hang_id", "gio_hang", ondelete="CASCADE"),
    fk("bien_the_id", "bien_the_san_pham"),
    Column("so_luong", Integer, nullable=False), timestamp("ngay_them"),
    *racket_options("gio_hang"),
    CheckConstraint("so_luong > 0", name="ck_chi_tiet_gio_hang_so_luong"),
)

orders = table(
    "don_hang", pk(), fk("nguoi_dung_id", "nguoi_dung", nullable=True),
    Index("uq_guest_confirmation", text("(CASE WHEN nguoi_dung_id IS NULL THEN khoa_xac_nhan END)"), unique=True),
    Column("ma_don_hang", String(50), nullable=False, unique=True),
    Column("khoa_xac_nhan", String(100), nullable=False),
    Column("ten_nguoi_nhan", String(150), nullable=False),
    Column("so_dien_thoai", String(20), nullable=False),
    Column("dia_chi_giao_hang", String(500), nullable=False),
    Column("email_nhan", String(254), nullable=True),
    Column("loai_don", String(16), nullable=False, server_default="BAN_HANG"),
    Column("ly_do_tang", String(255)),
    fk("nguoi_tao_id", "nguoi_dung", nullable=True),
    CheckConstraint("(loai_don = 'BAN_HANG' AND ly_do_tang IS NULL) OR "
                    "(loai_don = 'QUA_TANG' AND ly_do_tang IS NOT NULL AND LENGTH(TRIM(ly_do_tang)) > 0 "
                    "AND nguoi_tao_id IS NOT NULL)", name="ck_don_hang_qua"),
    Column("tien_hang", BigInteger, nullable=False),
    Column("tien_giam", BigInteger, nullable=False, server_default=text("0")),
    Column("phi_van_chuyen", BigInteger, nullable=False, server_default=text("0")),
    Column("tong_tien", BigInteger, nullable=False),
    Column("trang_thai", String(30), nullable=False),
    Column("ghi_chu", String(255)),
    timestamp("ngay_dat"), timestamp("ngay_cap_nhat"),
    UniqueConstraint("nguoi_dung_id", "khoa_xac_nhan", name="uq_don_hang_khoa_xac_nhan"),
    CheckConstraint("tien_hang >= 0 AND tien_giam BETWEEN 0 AND tien_hang AND phi_van_chuyen >= 0 "
                    "AND tong_tien = tien_hang - tien_giam + phi_van_chuyen", name="ck_don_hang_tong_tien"),
    CheckConstraint("trang_thai IN ('CHO_THANH_TOAN', 'CHO_XAC_NHAN', 'DA_THANH_TOAN', 'DANG_DONG_GOI', "
                    "'DANG_GIAO', 'DA_GIAO', 'HET_HAN', 'DA_HUY', 'DA_XAC_NHAN', 'HOAN_THANH', 'GIAO_THAT_BAI', 'HOAN_HANG')", name="ck_don_hang_flow"),
    Index("ix_don_hang_nguoi_dung_ngay", "nguoi_dung_id", "ngay_dat"),
    Index("ix_don_hang_trang_thai_ngay", "trang_thai", "ngay_dat"),
)

order_items = table(
    "chi_tiet_don_hang", pk(), fk("don_hang_id", "don_hang"), fk("bien_the_id", "bien_the_san_pham"),
    Column("ten_san_pham", String(255), nullable=False),
    Column("ma_sku", String(80), nullable=False),
    Column("mo_ta_bien_the", JSON, nullable=False),
    Column("so_luong", Integer, nullable=False),
    Column("don_gia", BigInteger, nullable=False),
    fk("khuyen_mai_id", "khuyen_mai", nullable=True),
    Column("so_luong_duoc_giam", Integer, nullable=False, server_default=text("0")),
    Index("ix_ctdh_km_sku", "khuyen_mai_id", "bien_the_id"),
    CheckConstraint("so_luong_duoc_giam BETWEEN 0 AND so_luong", name="ck_ctdh_sl_giam"),
    Column("giam_gia_moi_sp", BigInteger, nullable=False, server_default=text("0")),
    *racket_options("don_hang"),
    Column("gia_day", BigInteger), Column("gia_quan_can", BigInteger), Column("phi_cang_day", BigInteger),
    Column("phi_quan_can", BigInteger),
    CheckConstraint("phi_quan_can >= 0", name="ck_ctdh_phi_can"),
    Column("trang_thai_cang_day", String(30)),
    CheckConstraint("gia_day >= 0 AND gia_quan_can >= 0 AND phi_cang_day >= 0", name="ck_ctdh_gia_cang"),
    CheckConstraint("trang_thai_cang_day IN ('CHO_CANG','DANG_CANG','HOAN_THANH')", name="ck_ctdh_cang"),
    CheckConstraint("so_luong > 0 AND don_gia >= 0 AND giam_gia_moi_sp BETWEEN 0 AND don_gia",
                    name="ck_chi_tiet_don_hang_gia_so_luong"),
)

order_history = table(
    "lich_su_trang_thai", pk(), fk("don_hang_id", "don_hang"),
    fk("nguoi_cap_nhat_id", "nguoi_dung", nullable=True),
    Column("trang_thai_cu", String(30)), Column("trang_thai_moi", String(30), nullable=False),
    Column("ghi_chu", String(255)), timestamp("ngay_thay_doi"),
    Index("ix_lich_su_trang_thai_don_ngay", "don_hang_id", "ngay_thay_doi"),
)

reservations = table(
    "giu_ton_kho", pk(), fk("chi_tiet_don_hang_id", "chi_tiet_don_hang"),
    Column("so_luong", Integer, nullable=False), Column("trang_thai", String(30), nullable=False),
    timestamp("ngay_giu"), Column("het_han_luc", DateTime, nullable=False), timestamp("ngay_cap_nhat"),
    UniqueConstraint("chi_tiet_don_hang_id", name="uq_giu_ton_kho_dong_don"),
    CheckConstraint("so_luong > 0 AND het_han_luc > ngay_giu", name="ck_giu_ton_kho_hieu_luc"),
    CheckConstraint("trang_thai IN ('DANG_GIU', 'DA_TRU', 'DA_NHA')", name="ck_giu_ton_kho_trang_thai"),
    Index("ix_giu_ton_kho_trang_thai_han", "trang_thai", "het_han_luc"),
)

payments = table(
    "thanh_toan", pk(), fk("don_hang_id", "don_hang"),
    Column("phuong_thuc", String(20), nullable=False), Column("so_tien", BigInteger, nullable=False),
    Column("don_vi", String(3), nullable=False, server_default="VND"),
    Column("trang_thai", String(30), nullable=False),
    Column("stripe_checkout_session_id", String(255, collation="utf8mb4_bin"), unique=True),
    Column("stripe_payment_intent_id", String(255, collation="utf8mb4_bin"), unique=True),
    Column("don_hang_da_thu_id", BigInteger,
           Computed("CASE WHEN ngay_thanh_toan IS NOT NULL THEN don_hang_id END"), unique=True),
    timestamp(), Column("ngay_thanh_toan", DateTime),
    CheckConstraint("phuong_thuc IN ('STRIPE', 'COD') AND so_tien >= 0", name="ck_thanh_toan_phuong_thuc"),
    Column("refund_review", String(24)),
    Column("refund_attempt", Integer),
    Column("refund_admin_id", BigInteger),
    Column("so_tien_hoan", BigInteger),
    Column("ngay_hoan_tien", DateTime),
    Column("ly_do_hoan", Text),
    Column("ma_hoan_tien_stripe", String(255), unique=True),
    CheckConstraint("trang_thai IN ('DANG_CHO','THANH_CONG','THAT_BAI','HET_HAN','DA_HOAN_TIEN') "
                    "AND (trang_thai IN ('THANH_CONG','DA_HOAN_TIEN')) = (ngay_thanh_toan IS NOT NULL) "
                    "AND ((trang_thai='DA_HOAN_TIEN' AND so_tien_hoan IS NOT NULL AND so_tien_hoan=so_tien "
                    "AND ngay_hoan_tien IS NOT NULL AND ngay_hoan_tien>=ngay_thanh_toan) OR "
                    "(trang_thai<>'DA_HOAN_TIEN' AND so_tien_hoan IS NULL AND ngay_hoan_tien IS NULL))",
                    name="ck_thanh_toan_flow"),
)

payment_events = table(
    "su_kien_thanh_toan", pk(), fk("thanh_toan_id", "thanh_toan", nullable=True),
    Column("ma_su_kien_stripe", String(255, collation="utf8mb4_bin"), nullable=False, unique=True),
    Column("loai_su_kien", String(100), nullable=False), Column("du_lieu", JSON, nullable=False),
    Column("trang_thai", String(30), nullable=False), timestamp("ngay_nhan"),
    Column("da_xu_ly_luc", DateTime), Column("loi", Text),
)

mail_jobs = table(
    "tac_vu_email", pk(), fk("don_hang_id", "don_hang", nullable=True),
    Column("khoa_gui", String(255), nullable=False, unique=True),
    Column("email_nhan", String(254), nullable=False), Column("mau_email", String(80), nullable=False),
    Column("du_lieu", JSON, nullable=False), Column("trang_thai", String(30), nullable=False),
    Column("so_lan_thu", Integer, nullable=False, server_default=text("0")),
    Column("thu_lai_luc", DateTime), Column("loi", Text), timestamp(), Column("da_gui_luc", DateTime),
    CheckConstraint("so_lan_thu >= 0", name="ck_tac_vu_email_so_lan_thu"),
    Index("ix_tac_vu_email_trang_thai_han", "trang_thai", "thu_lai_luc"),
)

promotions = table(
    "khuyen_mai", pk(), Column("ma_khuyen_mai", String(80), nullable=False, unique=True),
    Column("ten_khuyen_mai", String(150), nullable=False), Column("loai_giam", String(20), nullable=False),
    Column("pham_vi", String(24), nullable=False, server_default="DANH_SACH"),
    CheckConstraint("pham_vi IN ('DANH_SACH','TOAN_CUA_HANG')", name="ck_km_pham_vi"),
    Column("gia_tri", BigInteger, nullable=False),
    Column("bat_dau", DateTime, nullable=False), Column("ket_thuc", DateTime, nullable=False),
    Column("trang_thai", Boolean, nullable=False, server_default=text("1")),
    CheckConstraint("ket_thuc > bat_dau AND ((loai_giam = 'PHAN_TRAM' AND gia_tri BETWEEN 1 AND 100) "
                    "OR (loai_giam = 'SO_TIEN' AND gia_tri > 0))", name="ck_khuyen_mai_gia_tri_hieu_luc"),
)

product_promotions = table(
    "san_pham_khuyen_mai",
    Column("gia_tri_giam_rieng", BigInteger),
    Column("so_luong_gioi_han", Integer),
    CheckConstraint("gia_tri_giam_rieng >= 0", name="ck_spkm_giam"),
    CheckConstraint("so_luong_gioi_han > 0", name="ck_spkm_han"),
    Column("san_pham_id", BigInteger, ForeignKey("san_pham.id", ondelete="CASCADE"), primary_key=True),
    Column("khuyen_mai_id", BigInteger, ForeignKey("khuyen_mai.id", ondelete="CASCADE"), primary_key=True),
)

conversations = table(
    "hoi_thoai", pk(), fk("khach_hang_id", "nguoi_dung"), fk("admin_id", "nguoi_dung", nullable=True),
    Column("trang_thai", String(30), nullable=False), timestamp(), timestamp("ngay_cap_nhat"),
    Column("an_den_tin_nhan_id", BigInteger),
    CheckConstraint("trang_thai IN ('AI_DANG_HO_TRO', 'CHO_NHAN_VIEN', 'NHAN_VIEN_DANG_XU_LY', 'DA_DONG')",
                    name="ck_hoi_thoai_trang_thai"),
    Index("ix_hoi_thoai_khach_hang_ngay", "khach_hang_id", "ngay_cap_nhat"),
    Index("ix_hoi_thoai_admin_trang_thai", "admin_id", "trang_thai"),
)

messages = table(
    "tin_nhan", pk(), fk("hoi_thoai_id", "hoi_thoai", ondelete="CASCADE"),
    fk("nguoi_gui_id", "nguoi_dung", nullable=True),
    Column("loai_nguoi_gui", String(10), nullable=False), Column("ma_tin_client", String(100)),
    Column("noi_dung", Text, nullable=False), timestamp("ngay_gui"), Column("ngay_doc", DateTime),
    Column("hinh_anh", JSON(none_as_null=True), nullable=True),
    Column("du_lieu", JSON(none_as_null=True), nullable=True),
    Column("an_voi_shop", Boolean, server_default=text("0"), nullable=False),
    UniqueConstraint("hoi_thoai_id", "ma_tin_client", name="uq_tin_nhan_ma_tin_client"),
    CheckConstraint("(loai_nguoi_gui = 'AI' AND nguoi_gui_id IS NULL) OR "
                    "(loai_nguoi_gui IN ('KHACH', 'ADMIN') AND nguoi_gui_id IS NOT NULL)", name="ck_tin_nhan_nguoi_gui"),
    Index("ix_tin_nhan_hoi_thoai_ngay", "hoi_thoai_id", "ngay_gui", "id"),
)

order_proposals = table(
    "de_xuat_dat_hang", pk(), fk("hoi_thoai_id", "hoi_thoai"), fk("don_hang_id", "don_hang", nullable=True),
    Column("khoa_xac_nhan", String(100), nullable=False, unique=True),
    Column("ban_xem_truoc", JSON, nullable=False), Column("trang_thai", String(30), nullable=False),
    timestamp(), Column("het_han_luc", DateTime, nullable=False),
    UniqueConstraint("don_hang_id", name="uq_de_xuat_dat_hang_don"),
    CheckConstraint("het_han_luc > ngay_tao", name="ck_de_xuat_dat_hang_hieu_luc"),
)


variant_promotions = table(
    "bien_the_khuyen_mai",
    Column("khuyen_mai_id", BigInteger, ForeignKey("khuyen_mai.id", ondelete="CASCADE"), primary_key=True),
    Column("bien_the_id", BigInteger, ForeignKey("bien_the_san_pham.id", ondelete="CASCADE"), primary_key=True),
    Column("gia_tri_giam_rieng", BigInteger),
    Column("so_luong_gioi_han", Integer),
    CheckConstraint("gia_tri_giam_rieng >= 0", name="ck_btkm_giam"),
    CheckConstraint("so_luong_gioi_han > 0", name="ck_btkm_han"),
)


inventory_history = table(
    "lich_su_kho",
    Column("id", BigInteger, primary_key=True),
    Column("bien_the_id", BigInteger, ForeignKey("bien_the_san_pham.id"), nullable=False),
    Column("nguoi_thuc_hien_id", BigInteger, ForeignKey("nguoi_dung.id")),
    Column("loai_giao_dich", String(30), nullable=False),
    Column("so_luong_truoc", Integer, nullable=False),
    Column("so_luong_thay_doi", Integer, nullable=False),
    Column("so_luong_sau", Integer, nullable=False),
    Column("ly_do", String(255)),
    Column("ngay_thuc_hien", DateTime, nullable=False, server_default=func.now()),
    CheckConstraint("so_luong_truoc >= 0 AND so_luong_sau >= 0 AND so_luong_sau = so_luong_truoc + so_luong_thay_doi", name="ck_kho_so_luong"),
)

appointments = table(
    "bo_nhiem", pk(), fk("nguoi_bo_nhiem_id","nguoi_dung"), fk("nguoi_duoc_bo_nhiem_id","nguoi_dung"),
    fk("vai_tro_id","vai_tro"), Column("loai_bo_nhiem",String(30),nullable=False),
    Column("thoi_gian_bat_dau",DateTime,nullable=False), Column("thoi_gian_ket_thuc",DateTime),
    Column("trang_thai",String(30),nullable=False), timestamp(),
    CheckConstraint("nguoi_bo_nhiem_id <> nguoi_duoc_bo_nhiem_id AND (thoi_gian_ket_thuc IS NULL OR thoi_gian_ket_thuc > thoi_gian_bat_dau)",name="ck_bo_nhiem"),
)
admin_log = table(
    "lich_su_quan_tri", pk(), fk("nguoi_thuc_hien_id","nguoi_dung"),
    Column("hanh_dong",String(100),nullable=False), Column("doi_tuong",String(50),nullable=False),
    Column("doi_tuong_id",BigInteger), Column("noi_dung",Text,nullable=False), timestamp("ngay_thuc_hien"),
)
notifications = table(
    "thong_bao", pk(), Column("tieu_de",String(255),nullable=False), Column("noi_dung",Text,nullable=False),
    Column("loai_thong_bao",String(50),nullable=False), Column("muc_do",String(30),nullable=False),
    Column("duong_dan",String(500)), timestamp(),
)
recipients = table(
    "thong_bao_nguoi_dung",
    Column("thong_bao_id",BigInteger,ForeignKey("thong_bao.id",ondelete="CASCADE"),primary_key=True),
    Column("nguoi_dung_id",BigInteger,ForeignKey("nguoi_dung.id",ondelete="CASCADE"),primary_key=True),
    Column("ngay_doc",DateTime),
)
payment_settings = table(
    "cau_hinh_thanh_toan", Column("phuong_thuc",String(20),primary_key=True),
    Column("trang_thai",Boolean,nullable=False,server_default=text("1")),
    fk("nguoi_cap_nhat_id","nguoi_dung",nullable=True), timestamp("ngay_cap_nhat"),
    CheckConstraint("trang_thai IN (0,1) AND (phuong_thuc='STRIPE' OR (phuong_thuc='COD' AND trang_thai=1))",name="ck_cod_enabled"),
)


payment_drafts = table(
    "phuong_thuc_du_kien", Column("ma", String(20), primary_key=True),
    Column("ten", String(100), nullable=False), fk("nguoi_tao_id", "nguoi_dung"),
)
