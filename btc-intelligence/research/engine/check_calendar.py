"""Independent scalar account check for each family, size and horizon."""
import sys,json
from pathlib import Path
import numpy as np
import pandas as pd
from run_calendar import RATE, P, DATES, IMPACT, sha

src=Path(sys.argv[1])
d=json.loads(src.read_text())
csv=src.with_suffix('.csv.gz')
assert sha(csv)==d['hashes'][csv.name]
f=pd.read_csv(csv,parse_dates=['start','stop'])
rates=pd.read_csv(RATE,index_col=0,parse_dates=True).iloc[:,0].reindex(DATES).ffill(limit=6).shift()/36500
rates=rates.to_numpy()
def verify(r):
    i,j=DATES.get_indexer([r.start,r.stop])
    key,_,day=r.rule.partition('@')
    day=int(day or 1)
    schedule=set()
    if key=='D36':
        schedule={r.start+pd.DateOffset(months=k) for k in range(36)}
    w=float(key[1:])/100 if key.startswith('M') else .5
    cash,btc,peak,low,depth,expense,count=1.,0.,1.,1.,0.,0.,0
    for t in range(i,j+1):
        dt=DATES[t]
        prior=btc*P[t-1]/(cash+btc*P[t-1])
        if t>i and r.cash=='rate':
            cash*=1+rates[t]
        price=P[t]
        q=0.
        if t==j:q=-btc*price
        elif key=='D36':q=float(dt in schedule)/36
        elif key=='B1':q=float(t==i)
        elif key!='B0':
            due=dt.day==day and (key.startswith('M') or (dt.month-int(key[1]))%3==0)
            if t==i or (due and abs(prior-w)>=.01):
                q=w*(cash+btc*price)-btc*price
        if q:
            count+=1
            charge=abs(q)*(.001+IMPACT[t]*np.sqrt(abs(q)*r.capital))
            expense+=charge
            if q>0:
                cash-=q
                btc+=(q-charge)/price
            else:
                cash-=q+charge
                btc+=q/price
        nav=cash+btc*price
        peak=max(peak,nav)
        depth=max(depth,1-nav/peak)
        low=min(low,nav)
    assert np.allclose([nav,depth,1-low,expense,count],[r.end,r.mdd,r.loss,r.cost,r.trades],rtol=1e-8,atol=1e-8),r

sample=f.groupby(['rule','years','capital','cash']).sample(1,random_state=46)
leap=f[(f.start.dt.month==2)&(f.start.dt.day==29)&(f.rule=='D36')]
for r in pd.concat([sample,leap]).itertuples():
    verify(r)
print(len(sample),len(leap))
