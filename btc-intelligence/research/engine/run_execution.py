"""Offline E-047..050. Run from research/."""
import json
from pathlib import Path
import numpy as np
import pandas as pd
from run_management import DATES,P,IMPACT,sha,ROOT
reg=ROOT/'HYPOTHESIS_REGISTRY_E047_E050.json'
data=ROOT/'data'
bit,cb,hour=[data/x for x in ['bitstamp_btcusd_daily.csv','coinbase_btcusd_daily.csv','local_raw/coinbase_btcusd_hourly.csv']]
old=ROOT/'results/calendar_20261216T030452412963Z.csv.gz'
meta=old.with_suffix('').with_suffix('.json')
m=json.loads(meta.read_text())
assert sha(old)==m['hashes'][old.name]
out=dict(plan=json.loads(reg.read_text()),hashes={p.name:sha(p) for p in [reg,bit,cb,hour,old,meta,Path(__file__),ROOT/'engine/run_entry.py',ROOT/'engine/run_liquidity.py']})
def read(p):
    x=pd.read_csv(p,index_col=0,parse_dates=True)
    assert x.index.is_unique and x.index.is_monotonic_increasing
    assert ((x.low>0)&(x.low<=x[['open','close']].min(axis=1))&(x.high>=x[['open','close']].max(axis=1))).all()
    assert not x.isna().any().any()
    return x
a,b,h=map(read,[bit,cb,hour])
h.index=h.index.tz_convert(None)
assert all(x.index.equals(pd.date_range(x.index[0],x.index[-1],freq=f)) for x,f in [(a,'D'),(b,'D'),(h,'h')])
assert np.allclose(b.loc[DATES].close,P)
i=a.index.intersection(DATES)
out['audit']=dict(first=str(i[0]),last=str(i[-1]),days=len(i),flat=[str(t.date()) for t in i[a.loc[i].high==a.loc[i].low]],
                  eligible=int((i>='2016-03-01').sum()),kraken=None,
                  errors={str(k):((a.loc[i].close/b.close.shift(k).loc[i]-1).abs()*100).quantile([.5,.95,1]).tolist() for k in [-1,0,1]})
h=h.loc[DATES[0]:DATES[-1]+pd.Timedelta(hours=23)]
assert len(h)==24*len(P)
hc=h.close.values[23::24]
out['close_diff']={str(DATES[i].date()):float(hc[i]-P[i]) for i in np.flatnonzero(abs(hc-P)>.01)}
assert set(out['close_diff'])=={'2017-02-28','2020-09-04'}
op,hi,lo,cl=h[['open','high','low','close']].values.T
signals=[]
for st in pd.date_range('2016-03-01','2025-12-01',freq='MS'):
    t=DATES.get_loc(st)
    end=DATES.get_loc(st+pd.DateOffset(years=1))
    s=slice(24*(t+1),24*(end+1)-1)
    peak=np.maximum.accumulate(np.r_[P[t],hi[s]])
    may=lo[s]<=.8*peak[1:]
    sure=(lo[s]<=.8*np.maximum(peak[:-1],op[s]))|(cl[s]<=.8*peak[1:])
    assert (may>=sure).all()
    daily=P[t:end]<=.8*np.maximum.accumulate(P[t:end])
    alt=hc[t:end]<=.8*np.maximum.accumulate(hc[t:end])
    row=dict(start=str(st.date()))
    for name,mask in [('possible',may),('certain',sure),('daily',daily),('alt',alt)]:
        if mask.any():
            j=int(mask.argmax())
            u=24*(t+j+1) if name in ('daily','alt') else s.start+j+1
            row[name]=[str(h.index[u]),float(op[u])]
    signals.append(row)
out['signals']=signals
rules=['M20','M22.5','M50','Q1-50']
caps=[100000,500000,1000000]
starts=DATES.get_indexer(pd.date_range('2016-03-01','2021-12-01',freq='MS'))
stops=DATES.get_indexer(DATES[starts]+pd.DateOffset(years=5))
fee,imp,cap,w=np.ix_(np.array([0,10,30,100])/10000,np.array([0,.5,1,2]),caps,[.2,.225,.5,.5])
shape=(4,4,3,4,len(starts))
fee,imp,cap,w=[x[...,None] for x in (fee,imp,cap,w)]
cash=np.ones(shape)
peak=cash.copy()
units,dd,vol,slip,end=[np.zeros(shape) for _ in range(5)]
for t in range(starts[0],stops[-1]+1):
    active=(starts<=t)&(stops>=t)
    val=units*P[t]
    eq=cash+val
    if DATES[t].day==1:
        prev=units*P[t-1]
        due=np.abs(prev/(cash+prev)-w)>=.01
        if DATES[t].month%3!=1:
            due[:,:,:,3]=False
        q=np.where(active,np.where(stops==t,-val,np.where((starts==t)|due,eq*w-val,0)),0)
        size=np.abs(q)
        impact=size*imp*IMPACT[t]*np.sqrt(size*cap)
        cost=size*fee+impact
        vol+=size
        slip+=impact
        cash-=q+np.where(q<0,cost,0)
        units+=(q-np.where(q>0,cost,0))/P[t]
        eq-=cost
        end[...,stops==t]=eq[...,stops==t]
    peak=np.maximum(peak,eq)
    dd=np.maximum(dd,np.where(active,1-eq/peak,0))
assert (end>0).all()
hit=((end-1)*cap>=500000)&(dd<=.30)
ref=pd.read_csv(old)
ref=ref[(ref.years==5)&(ref.cash=='zero')&ref.start.str.endswith('-01')]
for j,c in enumerate(caps):
    for k,r in enumerate(rules):
        f=ref[(ref.capital==c)&(ref.rule==r)].sort_values('start')
        for x,col in [(end,'end'),(dd,'mdd'),(vol*fee+slip,'cost')]:
            np.testing.assert_allclose(x[1,2,j,k],f[col],atol=1e-8,rtol=1e-8)
out['grid']=[]
for a,b,j,k in np.ndindex(shape[:-1]):
    ix=(a,b,j,k)
    med=lambda x:float(np.median(x[ix])*caps[j])
    out['grid'].append(dict(bp=[0,10,30,100][a],impact=[0,.5,1,2][b],capital=caps[j],rule=rules[k],
        turnover=med(vol),fees=med(vol*fee),slippage=med(slip),terminal=med(end),worst=float(dd[ix].max()),
        over=int((dd[ix]>.30).sum()),joint=int(hit[ix].sum()),paired=med(end-end[:,:,:,[0,0,2,2],:])))
rng=np.random.default_rng(5047)
out['blocks']=[]
for length in [6,12,24,60]:
    idx=((rng.integers(70,size=(5000,(69+length)//length,1))+np.arange(length))%70).reshape(5000,-1)[:,:70]
    for j,c in enumerate(caps):
        for k in [1,3]:
            for name,z,fn in [('terminal',end*c,np.median),('joint',hit.astype(float),np.mean)]:
                x=z[1,2,j,k]-z[1,2,j,k-1]
                out['blocks'].append(dict(length=length,capital=c,rule=rules[k],metric=name,estimate=float(fn(x)),
                    sparse=x[::60].tolist(),interval=np.percentile(fn(x[idx],axis=1),[2.5,97.5]).tolist()))
with (ROOT/'results/execution_E047_E050.json').open('x') as f:
    json.dump(out,f,ensure_ascii=False,allow_nan=False,indent=2)
