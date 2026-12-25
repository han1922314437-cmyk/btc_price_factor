from datetime import date
import unittest
import bitview as bv
import bottom_history as bh

class FallbackTests(unittest.TestCase):
    def test_primary_and_same_source(self):
        d = "2026-12-24"
        raw = {"adjusted_sopr_24h":{d:.9},"supply_in_profit":{d:140,"2026-11-24":100}}
        row = [None]*9
        row[5] = 1.2
        self.assertEqual(bv.fill_recovery(row,d,raw,30),[8])
        self.assertEqual((row[5],row[8]),(1.2,40))
        row[5] = None
        self.assertEqual(bv.fill_recovery(row,d,raw,30),[5])
        self.assertEqual(row[5],.9)
        self.assertFalse(bv.fill_recovery([None]*9,"2026-12-23",raw,30))

    def test_full_window(self):
        days = ["2026-12-%d"%n for n in range(18,25)]
        cm = {d:{"PriceUSD":10,"CapMVRVCur":.75} for d in days}
        backup = {"sopr_24h":dict.fromkeys(days,.91),"supply_in_loss_share":{days[-1]:60}}
        def result(end):
            return bh.calculate(cm,{},dict.fromkeys(days[:end],1.1),backup)["data"][-1]
        self.assertEqual(result(6)[2:5],[.91,.75,7])
        self.assertEqual(result(7)[2],1.1)
        del backup["sopr_24h"][days[1]]
        self.assertEqual(result(6)[4],-1)

    def test_bad_response_keeps_cache(self):
        old={"sopr_24h":{"2026-12-23":1.01}}
        def failed(*args):raise OSError()
        self.assertEqual(bv.update(old,date(2026,12,25),failed)["sopr_24h"],old["sopr_24h"])

    def test_dates_and_units(self):
        x={"index":"day1","type":"Date","start":1,"end":2,"data":["2026-12-25"]}
        for key in ("date","supply_in_profit"):
            with self.assertRaises(ValueError):
                bv.decode(key,x,date(2026,12,24),date(2026,12,25))

    def test_profit_percent_and_missing_close(self):
        from datetime import timedelta
        from statistics import stdev
        import math
        closes = [(str(date(2024,1,1)+timedelta(days=i)), i+10) for i in range(31)]
        day = closes[-1][0]
        expected = .54 * stdev(math.log((i+1)/i) for i in range(10,40))
        self.assertAlmostEqual(bv.exhaustion({day:54}, closes)[day], expected)
        self.assertEqual(bv.exhaustion({day:54}, closes[1:]), {})
        self.assertEqual(bv.exhaustion({day:0}, closes)[day], 0)
