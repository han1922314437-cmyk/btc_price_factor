import unittest
from unittest.mock import patch
from local_leverage import coinalyze_hours

from local_leverage import DAY, HOUR, LIQ, RATIO, SCOPE, liquidation, percentile, refresh


class TestLeverage(unittest.TestCase):
    def setUp(self):
        self.end = 400 * DAY
        self.scope = SCOPE
        self.oi = {(SCOPE, self.end-DAY): 10e9, (SCOPE, self.end): 8e9}
        self.buckets = {(SCOPE, self.end-i*HOUR): dict(complete=True, long_usd=0) for i in range(24)}
        self.buckets[SCOPE, self.end]['long_usd'] = 2e8
        self.buckets[SCOPE, self.end-DAY] = dict(complete=True, long_usd=1e9)

    def read(self):
        return liquidation(self.end, [self.scope], self.oi, self.buckets)

    def test_refresh_and_revisions(self):
        rows = [dict(scope=k, end_ms=t, **v) for (k,t),v in self.buckets.items()]
        oi = dict(code='0', data=[[self.end-DAY-HOUR,0,0,10e9],[self.end-HOUR,0,0,30e9],[self.end,0,0,80e9]])
        cap = dict(market_caps=[[self.end,1e12]])
        run = lambda previous: refresh(oi,cap,rows+[rows[0]],self.end,previous)
        data = run({})
        self.assertEqual(data, run(data))
        self.assertEqual(data[LIQ][-1]['value'], 2)
        self.assertEqual(data[RATIO][-1]['value'], 3)

    def test_boundary_and_missing(self):
        self.assertEqual(self.read()['denominator'], 10e9)
        self.assertEqual(self.read()['value'], 2)
        self.buckets[SCOPE,self.end]['long_usd'] = 0
        self.assertEqual(self.read()['value'], 0)
        self.oi[SCOPE,self.end-DAY] = 0
        self.assertIsNone(self.read()['value'])
        self.oi[SCOPE,self.end-DAY] = 10e9
        self.buckets[SCOPE,self.end] = dict(complete=True,total_usd=1)
        self.assertIsNone(self.read()['value'])
        del self.buckets[SCOPE,self.end]
        self.assertIn('23/24',self.read()['reason'])
        self.scope = 'different instrument'
        self.assertIsNone(self.read()['value'])

    def test_weighted_total(self):
        for market, amount in [('A',9e7),('B',3e7)]:
            for i in range(24):
                self.buckets[market,self.end-i*HOUR] = dict(complete=True,long_usd=0 if i else amount)
        self.oi['A',self.end-DAY], self.oi['B',self.end-DAY] = 9e9,1e9
        self.assertEqual(liquidation(self.end,['A','B'],self.oi,self.buckets)['value'],1.2)

    @patch('local_leverage.fetch')
    def test_coinalyze_hour_mapping(self, fetch):
        start = self.end - DAY
        fetch.side_effect = [[{'name':'OKX','code':'X'}],
                             [{'exchange':'X','symbol_on_exchange':'BTC-USDT-SWAP',
                               'is_perpetual':True,'symbol':'test'}],
                             [{'symbol':'test','history':[{'t':start//1000,'l':0,'s':300},
                                                         {'t':self.end//1000,'l':90}]}]]
        self.assertEqual(coinalyze_hours('test', start, self.end),
                         [dict(scope=SCOPE,end_ms=start+HOUR,complete=True,long_usd=0)])
        url, headers = fetch.call_args.args
        self.assertIn('convert_to_usd=true', url)
        self.assertEqual(headers, {'api_key':'test'})

    def test_prior_year(self):
        records = {self.end-i*DAY:dict(value=int(i>292),coverage=SCOPE) for i in range(366)}
        records[self.end+DAY] = dict(value=5,coverage=SCOPE)
        self.assertEqual(percentile(self.end, records),(80,365))
        records[self.end-DAY]['coverage'] = 'old'
        self.assertEqual(percentile(self.end, records),(None,364))
