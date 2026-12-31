"""Integer VND amounts calculated exclusively from the purchase snapshot."""


class PriceMismatch(ValueError):
    pass


def net(row):
    # Admin orders record free units both in the snapshot and as a 100% item discount.
    gifted = (getattr(row, "mo_ta_bien_the", None) or {}).get("giftQuantity", 0)
    if gifted and (gifted != row.so_luong_duoc_giam or row.giam_gia_moi_sp != row.don_gia):
        raise PriceMismatch("Cần đối chiếu số lượng và giá trị quà tặng.")
    return row.don_gia * row.so_luong - row.giam_gia_moi_sp * row.so_luong_duoc_giam


def amount(row, quantity):
    if not 0 <= quantity <= row.so_luong or row.so_luong <= 0:
        raise PriceMismatch("Số lượng hoàn không hợp lệ.")
    if not quantity:
        return 0
    # Studio charges for a completed set are already included in don_gia.
    costs = (row.gia_day, row.gia_quan_can, row.phi_cang_day, row.phi_quan_can)
    if row.bien_the_day_id or row.bien_the_quan_can_id:
        if row.trang_thai_cang_day != "HOAN_THANH" or any(c is None or c < 0 for c in costs):
            raise PriceMismatch("Cần đối chiếu phí và vật tư Studio.")
        if ((not row.bien_the_day_id and (row.gia_day or row.phi_cang_day))
                or (not row.bien_the_quan_can_id and (row.gia_quan_can or row.phi_quan_can))):
            raise PriceMismatch("Phí Studio không khớp vật tư trên đơn.")
    elif any(costs):
        raise PriceMismatch("Dữ liệu phụ phí không khớp cấu hình.")
    refundable = net(row) - sum(c or 0 for c in costs) * row.so_luong
    if refundable < 0:
        raise PriceMismatch("Cần đối chiếu phần ưu đãi của bộ vợt.")
    # Average within this line only. Round once to nearest dong, halves up.
    return (refundable * quantity + row.so_luong // 2) // row.so_luong


def check_cap(paid, reserved, proposed):
    if min(paid, reserved, proposed) < 0 or reserved + proposed > paid:
        raise PriceMismatch("Tổng hoàn vượt khoản thực trả.")
