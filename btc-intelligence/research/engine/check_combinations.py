"""Independent scalar checks for the new entry/exit and rebalancing rules."""
from run_combinations import P, DATES, REBAL, CFG, sha, IMPACT, TREND, IDX, CORE
import sys
from pathlib import Path
import pandas as pd
import numpy as np
import json

path=Path(sys.argv[1])
d=json.loads(path.read_text())
csv=path.with_suffix('.csv.gz')
assert sha(csv)==d['hashes'][csv.name]
f=pd.read_csv(csv,parse_dates=['start','stop'])
assert len(f)==d['rows'] and not f.duplicated(['capital','years','start','rule']).any()
assert (f.mdd+1e-9>=f.loss).all() and (f.mdd+1e-9>=f.giveback).all()
assert (f.calmar.isna()==(f.mdd==0)).all()
assert (f.loc[f.rule.isin(['Guard','FullGuard'])&~f.armed,'preloss']==f.loc[f.rule.isin(['Guard','FullGuard'])&~f.armed,'loss']).all()
dd=1-P/np.maximum.accumulate(P)


def audit(r):
    k=r.rule
    start,end=DATES.get_indexer([r.start,r.stop])
    c=REBAL.get(k,(0,0,1))[2]
    def trade(v):
        return abs(v)*(.001+c*IMPACT[t]*np.sqrt(abs(v)*r.capital))
    cash,btc,peak,maxdd,prev,low=1.,0.,1.,0.,1.,1.
    costs=0.
    exited=False
    level=0
    for t in range(start,end+1):
        day=DATES[t]
        p=P[t]
        q=0.
        if t==end:
            q=-btc*p
        elif k in ('Guard','FullGuard','Base'):
            if k!='Base' and peak>=1.5 and prev<=peak*.8:
                q=-btc*p
                exited=True
            elif not exited:
                q=(1. if k=='FullGuard' else .3) if t==start else 0.
                while k!='FullGuard' and level<6 and dd[t-1]+1e-12>=.2+.1*level:
                    q+=[.1,.1,.1,.1,.15,.15][level]
                    level+=1
        elif k in ('Once','Switch') and day<r.start+pd.DateOffset(years=1):
            q=.3 if t==start else 0.
            while level<5 and 1-prev+1e-12>=.05*(level+1):
                q+=[.10,.10,.15,.15,.20][level]
                level+=1
        else:
            w,b,_=REBAL[k]
            scheduled=(day.weekday()==0 if k[0]=='W' else day.is_quarter_start if k[0]=='Q' else day.day==1)
            shift=k in ('Once','Switch') and day==r.start+pd.DateOffset(years=1)
            if t==start or shift or (scheduled and k!='Once' and abs(1-cash/prev-w/100)>=b/100):
                q=(cash+btc*p)*w/100-btc*p
        fee=trade(q)
        costs+=fee
        cash-=q+(fee if q<0 else 0)
        btc+=(q-(fee if q>0 else 0))/p
        prev=cash+btc*p
        low=min(low,prev)
        peak=max(peak,prev)
        maxdd=max(maxdd,1-prev/peak)
    assert np.allclose([prev,maxdd,1-low,costs],[r.end,r.mdd,r.loss,r.fee+r.impact],atol=1e-8,rtol=1e-8),(r.rule,r.start,r.capital)


sample=f[f.rule.isin(list(REBAL)+['Base','FullGuard','Guard'])].groupby(['rule','capital','years']).sample(1,random_state=36)
for r in sample.itertuples():
    audit(r)
for a,b in [('C60-0','H60'),('C40-0','H40'),('C80-0','H80')]:
    assert np.allclose(*[f[f.rule==k][['end','mdd','loss','fee','impact']].values for k in (a,b)])
print('independent checks',len(sample))
