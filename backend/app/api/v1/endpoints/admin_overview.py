from datetime import date, datetime, time, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.v1.endpoints.auth import require, staff
from app.dependencies.database import get_db

router = APIRouter(dependencies=[Depends(require(*staff))])
VIETNAM = timezone(timedelta(hours=7))


@router.get("/overview")
def overview(start: date, end: date, response: Response, db: Session = Depends(get_db)):
    if end < start or end > datetime.now(VIETNAM).date():
        raise HTTPException(422, "Khoảng ngày không hợp lệ.")
    # Database timestamps are UTC. Use a half-open interval for index-friendly scans.
    def utc_midnight(day):
        return datetime.combine(day, time.min, VIETNAM).astimezone(timezone.utc).replace(tzinfo=None)

    params = {"start": utc_midnight(start), "end": utc_midnight(end + timedelta(days=1))}
    def rows(sql):
        return db.execute(text(sql), params).mappings().all()

    received = """
        FROM thanh_toan p JOIN don_hang o ON o.id = p.don_hang_id
        WHERE p.trang_thai = 'THANH_CONG' AND p.don_vi = 'VND'
          AND p.ngay_thanh_toan >= :start AND p.ngay_thanh_toan < :end
    """
    totals = rows("""
        SELECT COALESCE(SUM(p.so_tien), 0) AS revenue, COUNT(*) AS paid,
               COUNT(DISTINCT CASE WHEN o.nguoi_dung_id IS NULL
                     THEN COALESCE(CONCAT('email:', LOWER(TRIM(o.email_nhan))), CONCAT('phone:', o.so_dien_thoai))
                     ELSE CONCAT('id:', o.nguoi_dung_id) END) AS customers
    """ + received)[0]
    order_period = " FROM don_hang WHERE ngay_dat >= :start AND ngay_dat < :end "
    order_count = rows("SELECT COUNT(*) AS n" + order_period)[0]["n"]
    recent = rows("SELECT id, ma_don_hang AS code, ten_nguoi_nhan AS name, "
                  "tong_tien AS total, trang_thai AS status" + order_period
                  + " ORDER BY ngay_dat DESC, id DESC LIMIT 4")
    daily = rows("""
        SELECT DATE(DATE_ADD(p.ngay_thanh_toan, INTERVAL 7 HOUR)) AS day, SUM(p.so_tien) AS value
    """ + received + " GROUP BY day ORDER BY day")
    days = (end - start).days + 1
    width = (days + 6) // 7
    buckets = [{"key": start + timedelta(days=i), "value": 0} for i in range(0, days, width)]
    for row in daily:
        buckets[(row["day"] - start).days // width]["value"] += int(row["value"])

    tasks = rows("""
        SELECT (SELECT COUNT(*) FROM don_hang WHERE trang_thai = 'CHO_XAC_NHAN') AS orders,
               (SELECT COUNT(DISTINCT san_pham_id) FROM bien_the_san_pham
                WHERE trang_thai = 1 AND so_luong_ton < 15) AS stock,
               (SELECT COUNT(*) FROM thanh_toan WHERE trang_thai = 'DANG_CHO') AS payments,
               (SELECT COUNT(*) FROM hoi_thoai WHERE trang_thai <> 'DA_DONG') AS chats
    """)[0]
    ranking = rows("""
        SELECT s.id, s.ten_san_pham AS name, b.ten_thuong_hieu AS brand, s.luot_xem AS views,
               (SELECT h.duong_dan FROM hinh_anh_san_pham h WHERE h.san_pham_id = s.id
                ORDER BY h.anh_dai_dien DESC, h.thu_tu, h.id LIMIT 1) AS photo,
               COALESCE(sold.n, 0) AS sold, COALESCE(likes.n, 0) AS likes
        FROM san_pham s JOIN thuong_hieu b ON b.id = s.thuong_hieu_id
        LEFT JOIN (
            SELECT v.san_pham_id, SUM(i.so_luong - CASE WHEN i.giam_gia_moi_sp = i.don_gia THEN i.so_luong_duoc_giam ELSE 0 END) AS n FROM chi_tiet_don_hang i
            JOIN bien_the_san_pham v ON v.id = i.bien_the_id
            JOIN thanh_toan p ON p.don_hang_id = i.don_hang_id
            WHERE p.trang_thai = 'THANH_CONG' AND p.don_vi = 'VND'
              AND p.ngay_thanh_toan >= :start AND p.ngay_thanh_toan < :end
            GROUP BY v.san_pham_id
        ) sold ON sold.san_pham_id = s.id
        LEFT JOIN (
            SELECT v.san_pham_id, COUNT(*) AS n FROM danh_sach_yeu_thich f
            JOIN bien_the_san_pham v ON v.id = f.id_bien_the_san_pham GROUP BY v.san_pham_id
        ) likes ON likes.san_pham_id = s.id
        WHERE s.luot_xem > 0 OR sold.n > 0 OR likes.n > 0 ORDER BY s.id
    """)
    response.headers["Cache-Control"] = "private, no-store"
    revenue = int(totals["revenue"])
    return {"revenue": revenue, "orders": order_count, "customers": totals["customers"],
            "average": round(revenue / totals["paid"]) if totals["paid"] else 0,
            "buckets": buckets, "tasks": dict(tasks), "recent": [dict(r) for r in recent],
            "ranking": [{**r, "sold": int(r["sold"])} for r in ranking]}
