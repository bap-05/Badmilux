"""Admin appointments, alerts, guest orders and full refunds."""
from alembic import op

revision = "0011_admin_workflows"
down_revision = "0010_inventory_promotions"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
        ALTER TABLE don_hang MODIFY nguoi_dung_id BIGINT NULL,
        ADD UNIQUE INDEX uq_guest_confirmation ((CASE WHEN nguoi_dung_id IS NULL THEN khoa_xac_nhan END)),
        DROP CHECK ck_don_hang_trang_thai, ADD CONSTRAINT ck_don_hang_flow CHECK (trang_thai IN ('CHO_THANH_TOAN', 'CHO_XAC_NHAN', 'DA_THANH_TOAN', 'DANG_DONG_GOI', 'DANG_GIAO', 'DA_GIAO', 'HET_HAN', 'DA_HUY', 'DA_XAC_NHAN', 'HOAN_THANH', 'GIAO_THAT_BAI', 'HOAN_HANG'))
    """)
    op.execute("""
        ALTER TABLE thanh_toan
        ADD so_tien_hoan BIGINT NULL, ADD ngay_hoan_tien DATETIME NULL,
        ADD ly_do_hoan TEXT NULL, ADD ma_hoan_tien_stripe VARCHAR(255) UNIQUE,
        DROP CHECK ck_thanh_toan_trang_thai, ADD CONSTRAINT ck_thanh_toan_flow CHECK (trang_thai IN ('DANG_CHO','THANH_CONG','THAT_BAI','HET_HAN','DA_HOAN_TIEN') AND (trang_thai IN ('THANH_CONG','DA_HOAN_TIEN')) = (ngay_thanh_toan IS NOT NULL) AND ((trang_thai='DA_HOAN_TIEN' AND so_tien_hoan IS NOT NULL AND so_tien_hoan=so_tien AND ngay_hoan_tien IS NOT NULL AND ngay_hoan_tien>=ngay_thanh_toan) OR (trang_thai<>'DA_HOAN_TIEN' AND so_tien_hoan IS NULL AND ngay_hoan_tien IS NULL)))
    """)
    op.execute("""CREATE TABLE bo_nhiem (
	id BIGINT NOT NULL AUTO_INCREMENT,
	nguoi_bo_nhiem_id BIGINT NOT NULL,
	nguoi_duoc_bo_nhiem_id BIGINT NOT NULL,
	vai_tro_id BIGINT NOT NULL,
	loai_bo_nhiem VARCHAR(30) NOT NULL,
	thoi_gian_bat_dau DATETIME NOT NULL,
	thoi_gian_ket_thuc DATETIME,
	trang_thai VARCHAR(30) NOT NULL,
	ngay_tao DATETIME NOT NULL DEFAULT now(),
	PRIMARY KEY (id),
	CONSTRAINT ck_bo_nhiem CHECK (nguoi_bo_nhiem_id <> nguoi_duoc_bo_nhiem_id AND (thoi_gian_ket_thuc IS NULL OR thoi_gian_ket_thuc > thoi_gian_bat_dau)),
	FOREIGN KEY(nguoi_bo_nhiem_id) REFERENCES nguoi_dung (id),
	FOREIGN KEY(nguoi_duoc_bo_nhiem_id) REFERENCES nguoi_dung (id),
	FOREIGN KEY(vai_tro_id) REFERENCES vai_tro (id)
)CHARSET=utf8mb4 ENGINE=InnoDB COLLATE utf8mb4_unicode_ci""")
    op.execute("""CREATE TABLE lich_su_quan_tri (
	id BIGINT NOT NULL AUTO_INCREMENT,
	nguoi_thuc_hien_id BIGINT NOT NULL,
	hanh_dong VARCHAR(100) NOT NULL,
	doi_tuong VARCHAR(50) NOT NULL,
	doi_tuong_id BIGINT,
	noi_dung TEXT NOT NULL,
	ngay_thuc_hien DATETIME NOT NULL DEFAULT now(),
	PRIMARY KEY (id),
	FOREIGN KEY(nguoi_thuc_hien_id) REFERENCES nguoi_dung (id)
)CHARSET=utf8mb4 ENGINE=InnoDB COLLATE utf8mb4_unicode_ci""")
    op.execute("""CREATE TABLE thong_bao (
	id BIGINT NOT NULL AUTO_INCREMENT,
	tieu_de VARCHAR(255) NOT NULL,
	noi_dung TEXT NOT NULL,
	loai_thong_bao VARCHAR(50) NOT NULL,
	muc_do VARCHAR(30) NOT NULL,
	duong_dan VARCHAR(500),
	ngay_tao DATETIME NOT NULL DEFAULT now(),
	PRIMARY KEY (id)
)CHARSET=utf8mb4 ENGINE=InnoDB COLLATE utf8mb4_unicode_ci""")
    op.execute("""CREATE TABLE thong_bao_nguoi_dung (
	thong_bao_id BIGINT NOT NULL,
	nguoi_dung_id BIGINT NOT NULL,
	ngay_doc DATETIME,
	PRIMARY KEY (thong_bao_id, nguoi_dung_id),
	FOREIGN KEY(thong_bao_id) REFERENCES thong_bao (id) ON DELETE CASCADE,
	FOREIGN KEY(nguoi_dung_id) REFERENCES nguoi_dung (id) ON DELETE CASCADE
)CHARSET=utf8mb4 ENGINE=InnoDB COLLATE utf8mb4_unicode_ci""")
    op.execute("""CREATE TABLE cau_hinh_thanh_toan (
	phuong_thuc VARCHAR(20) NOT NULL,
	trang_thai BOOL NOT NULL DEFAULT 1,
	nguoi_cap_nhat_id BIGINT,
	ngay_cap_nhat DATETIME NOT NULL DEFAULT now(),
	PRIMARY KEY (phuong_thuc),
	CONSTRAINT ck_cod_enabled CHECK (trang_thai IN (0,1) AND (phuong_thuc='STRIPE' OR (phuong_thuc='COD' AND trang_thai=1))),
	FOREIGN KEY(nguoi_cap_nhat_id) REFERENCES nguoi_dung (id)
)CHARSET=utf8mb4 ENGINE=InnoDB COLLATE utf8mb4_unicode_ci""")
    op.execute("INSERT INTO cau_hinh_thanh_toan(phuong_thuc) VALUES ('COD'),('STRIPE')")
    op.execute("INSERT INTO vai_tro(ten_vai_tro,mo_ta) VALUES ('ADMIN_TAM_THOI','Admin tạm thời'),('QUAN_LY','Quản lý')")


def downgrade():
    # Refuse a lossy rollback once new workflows have been used.
    for sql in (
        "SELECT 1 FROM don_hang WHERE nguoi_dung_id IS NULL OR trang_thai IN ('DA_XAC_NHAN','HOAN_THANH','GIAO_THAT_BAI','HOAN_HANG')",
        "SELECT 1 FROM thanh_toan WHERE trang_thai='DA_HOAN_TIEN' OR ly_do_hoan IS NOT NULL OR ma_hoan_tien_stripe IS NOT NULL",
        "SELECT 1 FROM nguoi_dung JOIN vai_tro ON vai_tro.id=vai_tro_id WHERE ten_vai_tro IN ('ADMIN_TAM_THOI','QUAN_LY')",
        "SELECT 1 FROM cau_hinh_thanh_toan WHERE trang_thai=0 OR nguoi_cap_nhat_id IS NOT NULL",
        "SELECT 1 FROM bo_nhiem", "SELECT 1 FROM lich_su_quan_tri", "SELECT 1 FROM thong_bao",
    ):
        if op.get_bind().exec_driver_sql(sql+" LIMIT 1").first():
            raise RuntimeError("Admin workflow data exists, rollback would lose data")
    for name in ("thong_bao_nguoi_dung","thong_bao","bo_nhiem","lich_su_quan_tri","cau_hinh_thanh_toan"):
        op.drop_table(name)
    op.execute("DELETE FROM vai_tro WHERE ten_vai_tro IN ('ADMIN_TAM_THOI','QUAN_LY')")
    op.execute("""ALTER TABLE thanh_toan DROP CHECK ck_thanh_toan_flow,
        DROP so_tien_hoan, DROP ngay_hoan_tien, DROP ly_do_hoan, DROP ma_hoan_tien_stripe,
        ADD CONSTRAINT ck_thanh_toan_trang_thai CHECK (trang_thai IN ('DANG_CHO','THANH_CONG','THAT_BAI','HET_HAN')
        AND (trang_thai='THANH_CONG')=(ngay_thanh_toan IS NOT NULL))""")
    op.execute("""ALTER TABLE don_hang DROP CHECK ck_don_hang_flow, DROP INDEX uq_guest_confirmation,
        MODIFY nguoi_dung_id BIGINT NOT NULL, ADD CONSTRAINT ck_don_hang_trang_thai CHECK
        (trang_thai IN ('CHO_THANH_TOAN','CHO_XAC_NHAN','DA_THANH_TOAN','DANG_DONG_GOI','DANG_GIAO','DA_GIAO','HET_HAN','DA_HUY'))""")
