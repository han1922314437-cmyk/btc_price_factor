"""Cross-check sampled timing paths in a separate event-driven implementation."""
import sys
from pathlib import Path
import json
import numpy as np
import pandas as pd
from run_management import P, DATES, IMPACT, sha
src=Path(sys.argv[1])
d=json.loads(src.read_text())
p=src.with_suffix('.csv.gz')
assert sha(p)==d['hashes'][p.name]
f=pd.read_csv(p,parse_dates=['start','stop'])
assert len(f)==d['rows'] and not f.duplicated(['start','stop','capital','rule']).any()
cases=f[f.rule.isin(d['specs'])].groupby(['rule','capital','years']).sample(1,random_state=39)
for r in cases.itertuples():
    m,w,phase=d['specs'][r.rule]
    switch=r.start+pd.DateOffset(months=m)
    start,stop=DATES.get_indexer([r.start,r.stop])
    cash,qty,lev,total=1.,0.,0,0.
    path=np.ones(stop-start+2)
    for i in range(start,stop+1):
        date=DATES[i]
        step=i-start
        amount=0.
        if i==stop:
            amount=-qty*P[i]
        elif date<switch:
            if i==start:
                amount=.3
            while lev<5 and 1-path[step]+1e-12>=.05*(lev+1):
                amount+=[.1,.1,.15,.15,.2][lev]
                lev+=1
        elif date==switch or (date.day==1 and (phase==0 or (date.month-phase)%3==0)
                              and abs(qty*P[i-1]/path[step]-w/100)>=.01):
            amount=(cash+qty*P[i])*w/100-qty*P[i]
        if amount:
            cost=abs(amount)*(.001+IMPACT[i]*np.sqrt(abs(amount)*r.capital))
            total+=cost
            if amount>0:
                qty+=(amount-cost)/P[i]
                cash-=amount
            else:
                cash-=amount+cost
                qty+=amount/P[i]
        path[step+1]=cash+qty*P[i]
    assert np.allclose([cash,1-path.min(),(1-path/np.maximum.accumulate(path)).max(),total],
                       [r.end,r.loss,r.mdd,r.cost],atol=1e-8,rtol=1e-8),r
print('audited',len(cases))
