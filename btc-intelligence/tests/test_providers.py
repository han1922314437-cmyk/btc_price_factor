"""数据源解析测试（离线样本，不写入生产输出）。"""
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from providers.errors import ProviderError  # noqa: E402
from providers.fred import parse_fred_csv  # noqa: E402
from providers.coinbase import parse_daily_candles  # noqa: E402
from providers.defillama import parse_stablecoin_total  # noqa: E402
from providers import registry  # noqa: E402


class TestFred(unittest.TestCase):
    def test_parse_ok_with_missing_dot(self):
        text = "observation_date,DFII10\n2026-12-01,2.88\n2026-12-02,.\n2026-12-03,2.95\n"
        obs = parse_fred_csv(text, "DFII10")
        self.assertEqual(obs[0], ("2026-12-01", 2.88))
        self.assertIsNone(obs[1][1])

    def test_html_rejected(self):
        # 手册：FRED 返回维护 HTML -> 拒绝解析
        with self.assertRaises(ProviderError):
            parse_fred_csv("<!DOCTYPE html><html>maintenance</html>", "M2SL")

    def test_wrong_header_rejected(self):
        with self.assertRaises(ProviderError):
            parse_fred_csv("date,value\n2026-01-01,1\n", "M2SL")

    def test_duplicate_date_rejected(self):
        with self.assertRaises(ProviderError):
            parse_fred_csv("observation_date,M2SL\n2026-01-01,1\n2026-01-01,2\n", "M2SL")


class TestCoinbase(unittest.TestCase):
    def test_sorted_ascending(self):
        rows = [[1797120000, 47371.53, 48720.72, 47606.49, 47568.4, 5368.0],
                [1797033600, 46883.75, 48291.21, 46934.53, 47606.49, 5725.5]]
        out = parse_daily_candles(rows)
        self.assertLess(out[0]["ts"], out[1]["ts"])

    def test_bad_high_low_rejected(self):
        with self.assertRaises(ProviderError):
            parse_daily_candles([[1, 10.0, 5.0, 7.0, 7.0, 1.0]])

    def test_duplicate_timestamp_rejected(self):
        r = [1, 1.0, 2.0, 1.5, 1.5, 1.0]
        with self.assertRaises(ProviderError):
            parse_daily_candles([r, r])


class TestDefiLlama(unittest.TestCase):
    def test_parse(self):
        rows = [{"date": "1765929600", "totalCirculatingUSD": {"peggedUSD": 300.0}}]
        out = parse_stablecoin_total(rows)
        self.assertEqual(out[0][0], "2025-12-17")
        self.assertEqual(out[0][1], 300.0)

    def test_bad_record_rejected(self):
        with self.assertRaises(ProviderError):
            parse_stablecoin_total([{"date": "1", "totalCirculating": {}}])


class TestRegistry(unittest.TestCase):
    def test_pending_sources_not_active(self):
        # 条款未确认的来源不得被采集
        for sid in ("okx", "coinmetrics", "deribit", "kraken", "farside", "bgeometrics"):
            self.assertFalse(registry.is_active(sid), sid)
        self.assertTrue(registry.is_active("fred"))


if __name__ == "__main__":
    unittest.main()
