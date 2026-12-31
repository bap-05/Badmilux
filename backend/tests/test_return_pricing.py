from types import SimpleNamespace
from unittest import TestCase

from app.services.return_pricing import PriceMismatch, amount, check_cap


def item(**changes):
    row = dict(don_gia=100000, so_luong=3, so_luong_duoc_giam=1, giam_gia_moi_sp=30000,
               bien_the_day_id=None, bien_the_quan_can_id=None, trang_thai_cang_day=None,
               gia_day=None, gia_quan_can=None, phi_cang_day=None, phi_quan_can=None)
    return SimpleNamespace(**{**row, **changes})


class ReturnPricingTest(TestCase):
    def test_partial_discount(self):
        self.assertEqual([amount(item(), n) for n in range(4)], [0, 90000, 180000, 270000])

    def test_gift_quantities_do_not_increase_refund(self):
        mixed = item(giam_gia_moi_sp=100000, mo_ta_bien_the={"giftQuantity": 1})
        self.assertEqual([amount(mixed, n) for n in range(4)], [0, 66667, 133333, 200000])
        free = item(so_luong_duoc_giam=3, giam_gia_moi_sp=100000, mo_ta_bien_the={"giftQuantity": 3})
        self.assertEqual(amount(free, 3), 0)
        with self.assertRaises(PriceMismatch):
            amount(item(mo_ta_bien_the={"giftQuantity": 1}), 1)

    def test_round_once(self):
        self.assertEqual(amount(item(giam_gia_moi_sp=1), 2), 199999)
        self.assertEqual(amount(item(giam_gia_moi_sp=1, so_luong=2), 1), 100000)
        self.assertEqual(amount(item(giam_gia_moi_sp=1), 3), 299999)

    def test_complete_studio_sets(self):
        studio = item(don_gia=4890000, so_luong_duoc_giam=0, bien_the_day_id=5, bien_the_quan_can_id=6,
                      gia_day=160000, gia_quan_can=50000, phi_cang_day=80000, phi_quan_can=10000,
                      trang_thai_cang_day="HOAN_THANH")
        self.assertEqual(amount(studio, 2), 2 * 4590000)
        studio.bien_the_quan_can_id = None
        with self.assertRaises(PriceMismatch):
            amount(studio, 1)
        studio.bien_the_quan_can_id = 6
        studio.gia_day = None
        with self.assertRaises(PriceMismatch):
            amount(studio, 1)

    def test_quantity_cap(self):
        for n in (-1, 4):
            with self.assertRaises(PriceMismatch):
                amount(item(), n)

    def test_payment_cap(self):
        check_cap(270000, 180000, 90000)
        for reserved, proposed in [(180000, 90001), (0, 270001), (-1, 1)]:
            with self.assertRaises(PriceMismatch):
                check_cap(270000, reserved, proposed)
