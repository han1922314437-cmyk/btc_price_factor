"""手册第10节测试表中与纯计算相关的用例。使用明确标记的离线样本，不写入生产输出。"""
import math
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))

from factors import calc  # noqa: E402


class TestManualCases(unittest.TestCase):
    def test_mvrv_and_nupl(self):
        # 手册：MV=90，RV=100 -> MVRV=0.9；NUPL=-0.111111...
        m = calc.mvrv(90, 100)
        self.assertAlmostEqual(m, 0.9)
        self.assertAlmostEqual(calc.nupl_from_mvrv(m), -0.1111111111, places=9)

    def test_sopr(self):
        # 手册：花费总价值95，创建总价值100 -> SOPR=0.95
        self.assertAlmostEqual(calc.sopr(95, 100), 0.95)

    def test_hashrate_drawdown(self):
        # 手册：算力当前80、窗口峰值100 -> 回撤 -20%
        self.assertAlmostEqual(calc.drawdown_percent(80, 100), -20.0)

    def test_ath_drawdown(self):
        # 手册：历史峰值100、现价40 -> ATH 回撤 -60%
        self.assertAlmostEqual(calc.drawdown_percent(40, 100), -60.0)

    def test_cvd_net(self):
        # 手册：总现货成交100 BTC、主动买60 BTC -> 主动净差 +20 BTC
        self.assertAlmostEqual(calc.cvd_daily_net(60, 100), 20.0)

    def test_etf_20d_sum(self):
        # 手册：20个已完成交易日各净流入1亿美元 -> 20日净流量20亿美元
        flows = [1e8] * 20
        self.assertAlmostEqual(calc.rolling_sum(flows, 20), 2e9)

    def test_m2_yoy(self):
        # 手册：M2本月110、去年同月100 -> 同比 +10%
        self.assertAlmostEqual(calc.yoy_percent(110, 100), 10.0)

    def test_ma200w_warmup_is_none(self):
        # 手册：200周预热不足 -> 均线为 null
        closes = [100.0] * 199
        self.assertIsNone(calc.simple_ma(closes, 200))
        self.assertAlmostEqual(calc.simple_ma([100.0] * 200, 200), 100.0)


class TestIndicators(unittest.TestCase):
    def test_fed_net_liquidity(self):
        self.assertEqual(calc.fed_net_liquidity(1000, 200, 100), 700)

    def test_missing_is_not_zero(self):
        self.assertIsNone(calc.fed_net_liquidity(1000, None, 100))
        self.assertIsNone(calc.rolling_sum([1e8, None] + [1e8] * 18, 20))
        self.assertIsNone(calc.yoy_percent(None, 100))

    def test_realized_price(self):
        self.assertAlmostEqual(calc.realized_price_from_mvrv(100, 0.5), 200.0)

    def test_mayer(self):
        self.assertAlmostEqual(calc.mayer_multiple(120, 100), 1.2)

    def test_rsi_wilder_bounds(self):
        up = [float(i) for i in range(1, 30)]
        self.assertAlmostEqual(calc.rsi_wilder(up, 14), 100.0)
        self.assertIsNone(calc.rsi_wilder([1.0] * 14, 14))

    def test_rsi_range(self):
        closes = [100 + (i % 5) * 2 - (i % 3) for i in range(60)]
        r = calc.rsi_wilder(closes, 14)
        self.assertTrue(0 <= r <= 100)

    def test_realized_vol(self):
        closes = [100.0 * (1.01 ** (i % 2)) for i in range(40)]
        v = calc.realized_vol_annual_percent(closes, 30)
        self.assertTrue(v is not None and v > 0)
        self.assertIsNone(calc.realized_vol_annual_percent([1.0] * 10, 30))

    def test_growth_and_premium(self):
        self.assertAlmostEqual(calc.growth_percent(110, 100), 10.0)
        self.assertAlmostEqual(calc.coinbase_premium_percent(101, 100), 1.0)
        self.assertIsNone(calc.coinbase_premium_percent(101, None))

    def test_cvd_cumulative_requires_all_days(self):
        self.assertIsNone(calc.cvd_cumulative([1.0, None, 2.0]))
        self.assertAlmostEqual(calc.cvd_cumulative([1.0, 2.0, -0.5]), 2.5)


if __name__ == "__main__":
    unittest.main()
