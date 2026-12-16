"""Independent daily accounting for E-051/052 and timed entries."""
import sys,json
import numpy as np
import pandas as pd
from run_management import ROOT,DATA,sha,DATES,P,IMPACT,PRICE,RV
from data import aligned_factor
priv='--private' in sys.argv
base=ROOT/'results'/('private/signals_E054' if priv else 'signals_E051_E053')
meta=json.loads(base.with_suffix('.json').read_text())
f=base.with_suffix('.csv.gz')
assert sha(f)==meta['hashes'][f.name]
a=pd.read_csv(f)
assert len(a)==meta['rows']
m50=PRICE.rolling(50).mean().values
m200=PRICE.rolling(200).mean().values
checks=0
for r in a.itertuples():
    s=DATES.get_loc(r.start)
    e=DATES.get_loc(DATES[s]+pd.DateOffset(years=5 if r.group in ('risk','exit') else 1))
    if r.group not in ('risk','exit'):
        if r.delay==-1:
            assert r.end==1 and r.orders==0 and r.empty==e-s
            continue
        t=s+r.delay
        assert 0<=r.delay<90 and P[t-1]<=m200[t-1]
        gross=.5*(1-.001-IMPACT[t]*np.sqrt(.5*r.capital))*P[e]/P[t]
        net=.5+gross*(1-.001-IMPACT[e]*np.sqrt(gross*r.capital))
        assert abs(net-r.end)<1e-9 and r.orders==2
        continue
    # Sequential position state, independent of precomputed trade lists
    cash=1.
    btc=fees=orders=blank=0
    sold=None
    high=P[s]
    nav=[]
    for t in range(s,e+1):
        v=btc*P[t]
        q=0.
        if t==e:
            q=-v
        elif r.group=='risk':
            if DATES[t].day==1:
                w=min(.5,.2/RV[t])
                if r.rule=='Swing' and P[t-1]<=m200[t-1]:
                    w/=2
                w={'M20':.2,'M50':.5}.get(r.rule,w)
                prev=btc*P[t-1]
                if abs(prev/(cash+prev)-w)>=.01:
                    q=(v+cash)*w-v
        elif t==s:
            q=.5
        elif r.rule!='Hold':
            high=max(high,P[t-1])
            if sold is None and high>=1.5*P[s] and P[t-1]<=high*.8:
                q=-v
                sold=P[t]
            elif sold is not None and not btc:
                if (r.rule=='Dip' and P[t-1]<=sold*.8) or (r.rule=='Cross' and P[t-2]<=m50[t-2] and P[t-1]>m50[t-1]):
                    q=cash-.5
        if q:
            fee=abs(q)*(.001+IMPACT[t]*np.sqrt(abs(q)*r.capital))
            fees+=fee
            orders+=1
            cash-=q+(fee if q<0 else 0)
            btc=(v+q-(fee if q>0 else 0))/P[t]
        blank+=int(not btc and t<e)
        nav.append(cash+btc*P[t])
    dd=max(1-np.array(nav)/np.maximum.accumulate([1]+nav)[1:])
    np.testing.assert_allclose([nav[-1],dd,fees,orders,blank],[r.end,r.mdd,r.fees,r.orders,r.empty],atol=1e-9)
    checks+=1
print(len(a),'verified',checks,'daily paths')
