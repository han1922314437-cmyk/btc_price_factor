from datetime import date
import base64
import math
import unittest
from unittest.mock import patch
import joint_live as j


class RefreshTest(unittest.TestCase):
    def test_prior_only_and_stop_on_gap(self):
        today=date(2026,12,20)
        history=[[str(today-j.DAY*i),100+i] for i in range(204,4,-1)]
        bars={str(today-j.DAY*i):[100+i,20] for i in range(35) if i!=2}
        a=j.extend(history.copy(),bars,today)
        bars["2026-12-16"]=[500,35]
        b=j.extend(history.copy(),bars,today)
        self.assertEqual(a[-1][0],"2026-12-17")
        self.assertEqual(a[-2][2:],b[-2][2:])
        self.assertGreater(a[-1][2],0)
        self.assertTrue(math.isfinite(a[-1][4]))

    def test_only_closed_days(self):
        with patch.object(j,'get',return_value=[[0,0,0,0,1,5],[86400,0,0,0,2,6]]):
            self.assertEqual(j.candles(date(1970,1,1),date(1970,1,2)),{'1970-01-01':[1,5]})

    def test_partial_tail_does_not_extend(self):
        snap=dict(start='2026-01-01',end='2026-01-01',codes='AA==')
        days=[str(date(2025,12,22)+i*j.DAY) for i in range(14)]
        raw={k:{d:1 for d in days} for k in j.FIELDS}
        raw['cm']={d:dict(PriceUSD=100,CapMVRVCur=.75,SplyCur=100) for d in days}
        raw['supply-loss']={d:60 for d in days}
        raw['sopr']={d:.9 for d in days[:-2]}
        with patch.object(j.recovery,'classify',return_value=([],True)):
            result=j.combine([[d,100] for d in days],snap,raw,date(2026,1,5))
        self.assertEqual(result['end'],'2026-01-02')
        self.assertEqual(base64.b64decode(result['codes']),bytes([0,21]))
