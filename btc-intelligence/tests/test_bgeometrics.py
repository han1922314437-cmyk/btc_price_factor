"""BGeometrics 解析与派生指标的离线测试（不联网，不写入生产输出）。"""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from providers.errors import ProviderError  # noqa: E402
from providers.bgeometrics import parse_bgeometrics  # noqa: E402
from factors import derived  # noqa: E402


class TestParse(unittest.TestCase):
    def test_ok_sorted_and_null_skipped(self):
        rows = [{"d": "2026-01-02", "mvrv": 1.1}, {"d": "2026-01-01", "mvrv": None},
                {"d": "2026-01-03", "mvrv": 1.2}]
        out = parse_bgeometrics(rows, "mvrv")
        self.assertEqual(out, [("2026-01-02", 1.1), ("2026-01-03", 1.2)])

    def test_missing_field_rejected(self):
        with self.assertRaises(ProviderError):
            parse_bgeometrics([{"d": "2026-01-01", "other": 1}], "mvrv")

    def test_duplicate_date_rejected(self):
        with self.assertRaises(ProviderError):
            parse_bgeometrics([{"d": "2026-01-01", "x": 1}, {"d": "2026-01-01", "x": 2}], "x")

    def test_bad_date_rejected(self):
        with self.assertRaises(ProviderError):
            parse_bgeometrics([{"d": "01/02/2026", "x": 1}], "x")

    def test_not_list_rejected(self):
        with self.assertRaises(ProviderError):
            parse_bgeometrics({"error": "x"}, "x")


class TestDerived(unittest.TestCase):
    def test_change_30(self):
        s = [("2026-01-%02d" % i, float(i)) for i in range(1, 32)]  # 1..31
        # 最新 31 相对 30 个观测前（1）：31/1-1 = 3000%
        self.assertEqual(derived.change_percent(s, 30), 3000.0)

    def test_change_short_history_none(self):
        self.assertIsNone(derived.change_percent([("2026-01-01", 1.0)], 30))

    def test_percentile_requires_window(self):
        s = [("2026-01-%02d" % i, float(i)) for i in range(1, 11)]
        self.assertIsNone(derived.percentile_rank(s, 365))

    def test_percentile_latest_is_max(self):
        s = [("d%03d" % i, float(i)) for i in range(365)]
        self.assertEqual(derived.percentile_rank(s, 365), 100.0)

    def test_position(self):
        self.assertEqual(derived.position_vs_reference(1.2, 1.0), "高于参考线")
        self.assertEqual(derived.position_vs_reference(0.8, 1.0), "低于参考线")
        self.assertIsNone(derived.position_vs_reference(None, 1.0))


class TestDrawdown(unittest.TestCase):
    def test_needs_full_window(self):
        s = [("d%04d" % i, 100.0) for i in range(300)]
        self.assertEqual(derived.drawdown_series(s), [])

    def test_flat_series_is_zero(self):
        s = [("d%04d" % i, 100.0) for i in range(400)]
        out = derived.drawdown_series(s)
        self.assertTrue(out)
        self.assertTrue(all(v == 0.0 for _, v in out))

    def test_drop_from_peak(self):
        # 365 天内峰值 200，最近 30 日均值 100 -> 回撤 -50%
        s = [("d%04d" % i, 200.0) for i in range(365)] + [("e%04d" % i, 100.0) for i in range(30)]
        out = derived.drawdown_series(s)
        self.assertAlmostEqual(out[-1][1], -50.0)



if __name__ == "__main__":
    unittest.main()
