import unittest

from providers.errors import ProviderError
from providers.cex import parse_okx_funding, parse_okx_daily_close, parse_coinbase_daily_close
from factors import derived


class TestCex(unittest.TestCase):
    def test_okx_funding_parse_and_sort(self):
        payload = {"code": "0", "msg": "", "data": [
            {"fundingTime": "1767225600000", "realizedRate": "0.0001"},
            {"fundingTime": "1767196800000", "realizedRate": "0.0002"},
            {"fundingTime": "1767196800000", "realizedRate": "0.0002"},
        ]}
        out = parse_okx_funding(payload)
        self.assertEqual(len(out), 2)
        self.assertAlmostEqual(out[0][1], 0.02)
        self.assertLess(out[0][0], out[1][0])

    def test_okx_error_code(self):
        with self.assertRaises(ProviderError):
            parse_okx_funding({"code": "51000", "msg": "bad", "data": []})

    def test_okx_daily_skips_unconfirmed(self):
        payload = {"code": "0", "msg": "", "data": [
            ["1767225600000", "1", "1", "1", "100", "0", "0", "0", "0"],
            ["1767139200000", "1", "1", "1", "90", "0", "0", "0", "1"],
        ]}
        self.assertEqual(parse_okx_daily_close(payload), {"2025-12-31": 90.0})

    def test_coinbase_parse(self):
        rows = [[1767225600, 1, 1, 1, 100.0, 0], [1767139200, 1, 1, 1, 90.0, 0]]
        out = parse_coinbase_daily_close(rows)
        self.assertEqual(out["2026-01-01"], 100.0)
        self.assertEqual(out["2025-12-31"], 90.0)

    def test_funding_7d_rolling(self):
        s = [(f"d{i}", 0.01) for i in range(25)]
        out = derived.funding_7d_series(s, 21)
        self.assertEqual(len(out), 5)
        self.assertAlmostEqual(out[0][1], 0.01)

    def test_coinbase_premium(self):
        out = derived.coinbase_premium_series({"a": 101.0, "b": 100.0}, {"a": 100.0, "c": 5.0})
        self.assertEqual(out, [("a", 1.0)])


if __name__ == "__main__":
    unittest.main()


class TestOpenInterest(unittest.TestCase):
    def test_oi_parse_btc_column_sorted(self):
        from providers.cex import parse_okx_oi_history
        payload = {"code": "0", "msg": "", "data": [
            ["1767225600000", "3025075.52", "30250.75", "2483154416.1"],
            ["1767139200000", "3061952.67", "30619.52", "2489741078.9"],
        ]}
        out = parse_okx_oi_history(payload)
        self.assertEqual(out, [("2025-12-31", 30619.52), ("2026-01-01", 30250.75)])

    def test_oi_duplicate_raises(self):
        from providers.cex import parse_okx_oi_history
        payload = {"code": "0", "msg": "", "data": [
            ["1767225600000", "1", "1", "1"], ["1767225600000", "1", "2", "2"]]}
        with self.assertRaises(ProviderError):
            parse_okx_oi_history(payload)


class TestLiquidations(unittest.TestCase):
    def test_parse_flatten(self):
        from providers.cex import parse_okx_liquidations
        payload = {"code": "0", "msg": "", "data": [{"details": [
            {"ts": "1767225600000", "posSide": "long", "sz": "100", "bkPx": "90000"},
            {"ts": "1767225600001", "posSide": "short", "sz": "50", "bkPx": "91000"},
        ]}]}
        out = parse_okx_liquidations(payload)
        self.assertEqual(len(out), 2)
        self.assertEqual(out[0]["side"], "long")

    def test_daily_usd_m_excludes_today_and_sums(self):
        from factors import derived
        events = {
            "a": {"date": "2025-12-31", "usd": 1_000_000.0, "side": "long"},
            "b": {"date": "2025-12-31", "usd": 500_000.0, "side": "short"},
            "c": {"date": "2026-01-01", "usd": 2_000_000.0, "side": "long"},
        }
        out = derived.liquidation_daily_usd_m(events, "2026-01-01")
        self.assertEqual(out, [("2025-12-31", 1.5)])


class TestSpotCvd(unittest.TestCase):
    def test_parse_taker_volume(self):
        from providers.cex import parse_okx_taker_volume
        payload = {"code": "0", "msg": "", "data": [
            ["1767225600000", "100", "150"],
            ["1767139200000", "80", "60"],
        ]}
        out = parse_okx_taker_volume(payload)
        self.assertEqual(out, [("2025-12-31", 80.0, 60.0), ("2026-01-01", 100.0, 150.0)])

    def test_cvd_cumulative_excludes_today(self):
        from factors import derived
        rows = [("2025-12-30", 10.0, 15.0), ("2025-12-31", 20.0, 10.0), ("2026-01-01", 5.0, 9.0)]
        out = derived.spot_cvd_series(rows, "2026-01-01")
        self.assertEqual(out, [("2025-12-30", 5.0), ("2025-12-31", -5.0)])
