import statistics
import unittest
from recovery import pullback_at, classify, evaluate, factors, rolling


def sample(n=730):
    return [[float(i+1) for i in range(n)] for _ in range(8)]


def day(state):
    # Price, two ratios, short addresses, Z, aSOPR, P/L, momentum,
    # supply change, long addresses, cost and MA.
    return [100,2,2,20,1,{True:1.1,False:1,None:None}[state],1,0,0,10,50,50]


class RecoveryTests(unittest.TestCase):
    def test_mas_and_units(self):
        cols=sample()
        cols[1][-1]=365
        row=list(factors(cols))[-1]
        self.assertEqual(row[1],2)
        self.assertEqual(row[11],630.5)
        self.assertEqual(row[2],730/630.5)
        self.assertEqual((row[3],row[9]),(715.5,548))
        self.assertAlmostEqual(row[4],364.5/statistics.pstdev(cols[3]))
        self.assertEqual(row[5:7],[730,730])
        self.assertAlmostEqual(row[7],(730/548)/(640/458)-1)
        self.assertEqual(row[8],30)

    def test_warmup(self):
        rows=list(factors(sample()))
        for col,n in [(2,200),(3,30),(9,365),(4,730),(7,455),(8,31)]:
            self.assertIsNone(rows[n-2][col])
            self.assertIsNotNone(rows[n-1][col])

    def test_missing_days(self):
        cols=sample(500)
        for v in cols:
            v[-31]=None
        r=list(factors(cols))[-1]
        self.assertIsNone(r[8])
        self.assertIsNone(r[7])
        self.assertIsNone(r[2])
        self.assertIsNone(r[9])
        self.assertIsNotNone(r[3])
        self.assertIsNone(rolling([2,2],2,True)[-1])

    def test_strict_equality(self):
        self.assertEqual(classify([1,1,1,10,0,1,1,0,0,10])[0],[False]*8)

    def test_three_states(self):
        for state in (True,False,None):
            self.assertIs(classify(day(state))[1],state)
        row=day(True)
        row[6:9]=[None]*3
        self.assertIs(classify(row)[1],True)
        row[1:4]=[0,0,0]
        row[6]=0
        self.assertIs(classify(row)[1],False)

    def test_seventh_day_and_no_repeat(self):
        rows = [day(True) for _ in range(80)]
        rows[0][1] = rows[15][1] = .9
        rows[0][6] = rows[15][6] = 2
        events = evaluate(rows)
        self.assertEqual(events, [dict(t=6, sign=0, partial=False)])
        self.assertEqual(sum(r[15]['window'] for r in rows), 30)
        self.assertEqual(sum(r[15]['first'] for r in rows), 1)

    def test_unknown_breaks_run(self):
        rows = [day(False)] + [day(True) for _ in range(12)]
        rows[0][1] = .9
        rows[5] = day(None)
        rows[6][8] = None
        self.assertEqual(evaluate(rows), [dict(t=12, sign=1, partial=True)])
        self.assertEqual(rows[5][15]['phase'], 'unknown')
        self.assertEqual(rows[6][14], 1)

    def test_cooldown_and_rearm(self):
        for delta, loss, expected in [(30, True, 1), (31, True, 2), (40, False, 1)]:
            rows = [day(False)] + [day(True) for _ in range(7)]
            rows[0][1] = .9
            rows += [day(False) for _ in range(delta-7)]
            if loss:
                rows[9][1] = .99
            rows += [day(True) for _ in range(7)]
            self.assertEqual(len(evaluate(rows)), expected)

    def test_lookback_and_no_future(self):
        for age, expected in [(179, 1), (180, 0)]:
            rows = [day(False) for _ in range(age-6)] + [day(True) for _ in range(7)]
            rows[0][1] = .9
            self.assertEqual(len(evaluate(rows)), expected)
        rows = [day(True) for _ in range(7)] + [day(False)]
        rows[-1][1] = .8
        self.assertEqual(evaluate(rows), [])

    def test_recent_loss_is_not_rearm(self):
        rows = [day(False)] + [day(True) for _ in range(7)] + [day(False) for _ in range(40)]
        rows[0][1] = .9
        evaluate(rows)
        self.assertTrue(rows[-1][15]['loss'])
        self.assertEqual(rows[-1][15]['phase'], 'next')
        self.assertEqual(rows[36][15]['phase'], 'window')
        self.assertEqual(rows[37][15]['phase'], 'next')

    def test_pullback_boundary(self):
        rows = [day(False) for _ in range(90)]
        rule = dict(peakDays=90, depth=.2)
        rows[-1][0] = 80
        self.assertIsNone(pullback_at(rows, 88, rule))
        self.assertTrue(pullback_at(rows, 89, rule))
        rows[-1][0] = 80.01
        self.assertFalse(pullback_at(rows, 89, rule))
        rows[1][0] = None
        self.assertIsNone(pullback_at(rows, 89, rule))

    def test_independent_recovery(self):
        rows = [day(False) for _ in range(90)] + [day(True) for _ in range(7)]
        rows[89][0] = 80
        self.assertEqual(evaluate(rows), [])
        self.assertEqual([e['t'] for e in evaluate(rows, pullback=True)], [96])
        rows += [day(False) for _ in range(30)] + [day(True) for _ in range(7)]
        self.assertEqual(len(evaluate(rows, pullback=True)), 1)
        rows[110][0] = 75
        self.assertEqual(len(evaluate(rows, pullback=True)), 2)
