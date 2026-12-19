import statistics
import unittest
from recovery import classify, evaluate, factors, rolling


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

    def test_unknown_and_cooldown(self):
        rows=[day(False) for _ in range(36)]
        for i in [1,3,31,33]:
            rows[i]=day(True)
        rows[2]=rows[32]=day(None)
        self.assertEqual(evaluate(rows),[1])
        self.assertEqual(rows[3][-1],2)
        rows=[day(False) for _ in range(33)]
        rows[1]=rows[32]=day(True)
        self.assertEqual(evaluate(rows),[1,32])

    def test_no_initial_alert(self):
        self.assertEqual(evaluate([day(x) for x in (None,True,None,True,False,None,True)]),[6])
