"""Cross-check output against single-account ledgers, no parameter fitting."""
import sys
from pathlib import Path
import numpy as np
import pandas as pd
from run_management import DATES, P, IMPACT, RV, TREND, sha
import json

path=Path(sys.argv[1])
assert sha(path.with_suffix('.csv.gz'))==json.loads(path.read_text())['detail']
df=pd.read_csv(path.with_suffix('.csv.gz'),parse_dates=['start','stop'])


def ledger(r):
    k=r.rule
    i,j=DATES.get_indexer([r.start,r.stop])
    cash,btc,top,worst,pnl=1.,0.,1.,0.,0.
    first,high,low=P[i],P[i],P[i]
    ladder=0
    costs=0.
    major=0.
    for t in range(i,j+1):
        p=P[t]
        prev=P[t-1]
        def cost(v):
            return v*(.001+IMPACT[t]*(r.capital*v)**.5)
        nav=cash+btc*p
        if k=='Core':
            if t==i:
                major=(.3-cost(.3))/p
                cash-=.3
                costs+=cost(.3)
            if t<j and TREND[t] and not btc:
                q=cash-.4
                cash=.4
                btc=(q-cost(q))/p
                costs+=cost(q)
            elif btc and (t==j or not TREND[t]):
                cash+=btc*p-cost(btc*p)
                costs+=cost(btc*p)
                btc=0.
            if t==j:
                cash+=major*p-cost(major*p)
                costs+=cost(major*p)
                major=0.
        else:
            q=0.
            if t==j:
                q=-btc*p
            elif k.startswith(('V','M')):
                w=int(k[1:])/100
                if k[0]=='V':
                    w=min(1.,w/RV[t])
                before=btc*prev/(cash+btc*prev)
                if t==i or ((k[0]=='V' or DATES[t].day==1) and abs(before-w)>=.01):
                    q=w*nav-btc*p
            elif t==i:
                q=1.
            elif k=='Scale':
                while ladder<3 and prev/first>=[1.5,2.,3.][ladder]:
                    q-=original*p/4
                    ladder+=1
            elif btc and prev/high<=.80 and (k!='Protect' or high>=1.5*first):
                q=-btc*p
                if k=='Reenter':
                    low=p
            elif k=='Reenter' and not btc and prev>=1.2*low:
                q=cash
                high=p
            tax=cost(abs(q))
            costs+=tax
            if q>0:
                cash-=q
                btc+=(q-tax)/p
            elif q<0:
                cash+=-q-tax
                btc=max(0.,btc+q/p)
                if btc<1e-17:
                    btc=0.
            if t==i:
                original=btc
            high=max(high,p)
            low=min(low,p)
        value=cash+(btc+major)*p
        top=max(top,value)
        worst=max(worst,1-value/top)
        pnl=max(pnl,1-value)
    return cash,worst,pnl,costs


cases=df[df.rule.isin(['Scale','Exit','Protect','Core','Reenter','M30','M50','M70','V20','V40'])]
sample=cases.groupby(['rule','capital','years']).agg({'start':['min','max']})
checked=0
for r in cases.itertuples():
    if r.start not in sample.loc[(r.rule,r.capital,r.years)].values and r.start.month!=6:
        continue
    got=ledger(r)
    assert np.allclose(got,[r.end,r.mdd,r.loss,r.cost],atol=1e-8,rtol=1e-8),(r.rule,r.start,got,r.end,r.mdd,r.loss,r.cost)
    checked+=1
print('Single-account ledger comparisons:',checked)
