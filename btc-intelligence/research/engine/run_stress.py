"""E055-060, deterministic v1."""
import json
from pathlib import Path
import numpy as np
import pandas as pd
from run_management import ROOT,DATA,sha,P,DATES,IMPACT,RV,TREND
reg=ROOT/'HYPOTHESIS_REGISTRY_E055_E060.json'
cfg=json.loads(reg.read_text())
caps=np.array(cfg['capital'])[None,:,None]
keys=cfg['rules']
folder=ROOT/'results'
prior=folder/'signals_E051_E053.csv.gz'
out=folder/'stress_v1.json'
assert sha(prior)==json.loads((folder/'signals_E051_E053.json').read_text())['hashes'][prior.name]
def calc(dates,p,hist=None,shock=None,rate=0.):
    # p includes 200 observations strictly before entry
    n=len(dates)
    assert p.shape[1]==n+200 and np.all(p>0)
    cash=np.ones((len(p),3,4))
    units,fees,dd,rec,btc=[np.zeros_like(cash) for _ in range(5)]
    peak=cash.copy()
    low=cash.copy()
    trough=cash.copy()
    bottom=rec.copy()
    rec.fill(-1)
    fixed=np.median(IMPACT[-365:])
    for t,date in enumerate(dates):
        i=200+t
        price=p[:,i,None,None]
        final=t==n-1
        if date.day==1 or not t or final:
            v=units*p[:,i-1,None,None]
            old=v/(v+cash)
        if t and rate:
            cash*=(1+rate)**(1/365)
        val=units*price
        nav=cash+val
        if date.day==1 or not t or final:
            if final:
                btc=units*caps
                q=-val
            else:
                if hist is None:
                    rv=np.std(np.diff(np.log(p[:,i-31:i]),axis=1),axis=1,ddof=1)*np.sqrt(365)
                    trend=p[:,i-1]>p[:,i-200:i].mean(axis=1)+1e-8
                else:
                    rv=np.array([RV[hist+t]])
                    trend=np.array([TREND[hist+t]])
                w=np.minimum(.5,.2/np.maximum(rv,1e-10))
                weights=np.stack([w*0+.2,w*0+.5,w,w*np.where(trend,1,.5)],axis=1)[:,None,:]
                q=np.where((t==0)|(abs(old-weights)>=.01),nav*weights-val,0)
            impact=fixed if hist is None else IMPACT[hist+t]
            fee=abs(q)*(.001+impact*np.sqrt(abs(q)*caps))*(5 if shock is not None and t>=shock else 1)
            cash-=q+np.where(q<0,fee,0)
            units+=(q-np.where(q>0,fee,0))/price
            fees+=fee
            nav-=fee
            assert cash.min()>-1e-8 and fee.max()<np.inf
        peak=np.maximum(peak,nav)
        low=np.minimum(low,nav)
        dd=np.maximum(dd,1-nav/peak)
        if t<=365:
            deeper=nav<trough
            bottom[deeper]=t
            trough=np.minimum(trough,nav)
            rec[deeper]=-1
        ok=(rec<0)&(nav>=1)&(t>bottom)
        rec[ok]=(t-bottom)[ok]
    assert np.allclose(units,0,atol=1e-8)
    return dict(end=nav,mdd=dd,loss=1-low,fees=fees*caps,btc=btc,recovery=rec)

def historic(s,y):
    i=DATES.get_loc(s)
    j=DATES.get_loc(s+pd.DateOffset(years=y))
    return calc(DATES[i:j+1],P[None,i-200:j+1],i)
def collect(z,tag):
    return [dict(case=tag,capital=int(c),rule=k,**{a:float(b[0,j,r]) for a,b in z.items()})
            for j,c in enumerate(cfg['capital']) for r,k in enumerate(keys)]
history=[]
annual=[]
for s in pd.date_range('2016-03-01','2025-12-01',freq='MS'):
    if s.year<=2021:
        history+=collect(historic(s,5),str(s.date()))
    annual+=collect(historic(s,1),str(s.date()))
b=pd.DataFrame(history)
a=pd.read_csv(prior)
check=b.merge(a[a.group=='risk'],left_on=['case','capital','rule'],right_on=['start','capital','rule'],validate='1:1')
assert len(check)==840
check["fees_y"]*=check.capital
for k in ['end','mdd','fees']:
    np.testing.assert_allclose(check[k+'_x'],check[k+'_y'],atol=1e-7)
a=pd.DataFrame(annual)
a['ok']=(a.end>=1.1)&(a.mdd<=.3)
folds=[]
for y in range(2020,2026):
    for c in cfg['capital']:
        sub=a[a.capital==c]
        train=sub[sub.case<str(y-1)+'-01-01']
        test=sub[sub.case==str(y)+'-01-01'].set_index('rule')
        score=train.groupby('rule').ok.sum().reindex(keys)
        k=score.idxmax()
        folds.append(dict(year=y,capital=c,last=train.case.max(),n=len(train)//4,score=score.to_dict(),pick=k,
            gain=float(test.loc[k,'end']-1),passed=bool(test.loc[k,'ok'])))
start=DATES[-1]+pd.Timedelta(days=1)
dates=pd.date_range(start,start+pd.DateOffset(years=5))
t=np.arange(len(dates))
def sim(x,**kw):
    x=np.atleast_2d(x)
    return calc(dates,np.concatenate([np.broadcast_to(P[-200:],(len(x),200)),P[-1]*np.exp(x)],axis=1),**kw)
stress=[]
for day in [1,181]:
    for drop in [50,70,85]:
        x=(np.minimum(t,180)/180*np.log(1.5) if day==181 else 0)+(t>=day)*np.log(1-drop/100)
        for mult in [1,5]:
            stress+=collect(sim(x,shock=day if mult==5 else None),f'day{day}_drop{drop}_x{mult}')
for name,x in [('static',t*0),('flat',.25*np.sin(2*np.pi*t/365)),('slow',.25*np.sin(2*np.pi*t/365)+t/365*np.log(1.03))]:
    for r in [0,.03]:
        stress+=collect(sim(x,rate=r),name+str(r))
rng=np.random.default_rng(6057)
returns=np.diff(np.log(P[DATES>='2016-03-01']))
models=[]
for model in [30,180,'normal','t5']:
    size=(512,len(t)-1)
    if isinstance(model,int):
        ix=rng.integers(len(returns)-model+1,size=(512,1+size[1]//model,1))+np.arange(model)
        dx=returns[ix].reshape(512,-1)[:,:size[1]]
    else:
        z=rng.normal(size=size) if model=='normal' else rng.standard_t(5,size=size)*np.sqrt(.6)
        dx=.05/365+.6/np.sqrt(365)*z
    z=sim(np.cumsum(np.pad(dx,((0,0),(1,0))),axis=1))
    hits=((z['end']-1)*caps>=500000)&(z['mdd']<=.30)
    for j,c in enumerate(cfg['capital']):
        for k,key in enumerate(keys):
            hit=hits[:,j,k].mean()
            dd=z['mdd'][:,j,k]
            models.append(dict(model=model,capital=c,rule=key,hit=hit,se=np.sqrt(hit*(1-hit)/512),
                dd95=np.quantile(dd,.95),breach=(dd>.30).mean(),median=np.median(z['end'][:,j,k])))
files=[reg,prior,Path(__file__),DATA/'series/price.json',DATA/'series/rv_30d.json',ROOT/'data/coinbase_btcusd_daily.csv']+[ROOT/'engine'/k for k in ['run_entry.py','run_management.py','run_liquidity.py','data.py']]
with out.open('x') as f:
    json.dump(dict(hashes={p.name:sha(p) for p in files},history=history,annual=annual,folds=folds,
        stress=stress,models=models),f,ensure_ascii=False,allow_nan=False)
