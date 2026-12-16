"""E-051..054. Private run writes only under ignored results/private."""
import json,sys,subprocess
from pathlib import Path
import numpy as np
import pandas as pd
from run_management import P,PRICE,DATES,IMPACT,RV,TREND,ROOT,DATA,sha
from data import aligned_factor

private='--private' in sys.argv
folder=ROOT/'results'
if private:
    folder=folder/'private'
    subprocess.run(['git','check-ignore','-q',str(folder/'signals_E054.json')],check=True)
reg=folder/'REGISTRY_E054.json' if private else ROOT/'HYPOTHESIS_REGISTRY_E051_E053.json'
files=[reg,Path(__file__),ROOT/'engine/data_lags.json',DATA/'series/price.json',DATA/'series/rv_30d.json',
       ROOT/'data/coinbase_btcusd_daily.csv']+[ROOT/'engine'/f for f in ['run_entry.py','run_liquidity.py','data.py','run_management.py']]
prefix='signals_E054' if private else 'signals_E051_E053'
caps=[100000,500000,1000000]
ma=PRICE.rolling(50).mean().to_numpy()
cross=np.flatnonzero((P[1:]>ma[1:])&(P[:-1]<=ma[:-1]))+2
pricegate=(PRICE<=PRICE.rolling(200).mean()).shift(fill_value=False).to_numpy()
rows=[]
def cost(q,t,c):
    return abs(q)*(.001+IMPACT[t]*np.sqrt(abs(q)*c))

def windows(y):
    for date in pd.date_range('2016-03-01',DATES[-1]-pd.DateOffset(years=y),freq='MS'):
        yield DATES.get_loc(date),DATES.get_loc(date+pd.DateOffset(years=y))

def path(s,e,c,rule,trades,group):
    cash=1.
    units=fees=0.
    nav=np.ones(e-s+1)
    blank=count=0
    for t,stop in zip(trades,trades[1:]+[e+1]):
        val=units*P[t]
        if t==e or (rule in ('Exit','Dip','Cross') and t!=s and units>0):
            q=-val
        elif rule in ('Dip','Cross') and t!=s:
            q=cash-.5
        elif rule in ('M20','M50','Vol','Swing'):
            w={'M20':.2,'M50':.5}.get(rule,min(.5,.2/RV[t]))
            if rule=='Swing' and not TREND[t]:
                w*=.5
            old=units*P[t-1]
            q=(cash+val)*w-val if t==s or abs(old/(cash+old)-w)>=.01 else 0.
        else:
            q=.5
        fee=cost(q,t,c)
        count+=int(q!=0)
        fees+=fee
        units+=(q-(fee if q>0 else 0))/P[t]
        cash-=q+(fee if q<0 else 0)
        if q==-val:
            units=0.
        assert min(cash,units)>=-1e-10
        nav[t-s:stop-s]=cash+units*P[t:stop]
        if units==0 and t<e:
            blank+=stop-t
    assert units==0
    peak=np.maximum.accumulate(np.r_[1.,nav])[1:]
    rows.append(dict(group=group,rule=rule,capital=c,start=str(DATES[s].date()),end=nav[-1],
        mdd=max(1-nav/peak),giveback=1-nav[-1]/peak[-1],fees=fees,orders=count,
        empty=blank+trades[0]-s,delay=trades[0]-s if trades[0]<e else -1,
        vol=np.std(nav[1:]/nav[:-1]-1,ddof=1)*np.sqrt(365)))

if not private:
    for s,e in windows(5):
        top=np.maximum.accumulate(P[s:e-1])
        hit=np.flatnonzero((top>=1.5*P[s])&(P[s:e-1]<=.8*top))+s+1
        sell=int(hit[0]) if hit.size else e
        dip=np.flatnonzero(P[sell:e-1]<=.8*P[sell])+sell+1
        rec=cross[(cross>sell)&(cross<e)]
        months=list(np.flatnonzero(DATES[s:e].day==1)+s)+[e]
        for c in caps:
            for rule,back in [('Hold',[]),('Exit',[]),('Dip',dip),('Cross',rec)]:
                ts=[s]+([sell] if rule!='Hold' and sell<e else [])+list(back[:1])+[e]
                path(s,e,c,rule,ts,'exit')
            for rule in ['M20','M50','Vol','Swing']:
                path(s,e,c,rule,months,'risk')

keys=['mvrv','sopr','funding_7d','open_interest'] if private else ['us_m2_yoy','real_yield_10y','stablecoin_growth','fed_net_liquidity']
coverage={}
for k in keys:
    f=DATA/('local/series' if private else 'series')/(k+'.json')
    files.append(f)
    if private:
        obj=json.loads(f.read_text())
        assert obj['private']
        x=pd.Series({pd.Timestamp(t):v for t,v in obj['points']},dtype=float).reindex(DATES).shift(8 if k in ('mvrv','sopr') else 1)
    else:
        x=aligned_factor(k,DATES)
    if k in ('real_yield_10y','fed_net_liquidity','open_interest'):
        x=x.diff(7 if private else 30)
    x=x.shift()
    gate=(x<1 if k in ('mvrv','sopr') else x<0 if k in ('funding_7d','real_yield_10y','open_interest') else x>0)
    coverage[k]=[str(x.first_valid_index()),str(x.last_valid_index()),0]
    for s,e in windows(1):
        if not x.iloc[s-7:s+90].notna().all():
            continue
        coverage[k][2]+=1
        for rule,g in [('Price',True),('Gate',gate.iloc[s:s+90].values),('Lag7',gate.iloc[s-7:s+83].values)]:
            buy=np.flatnonzero(pricegate[s:s+90]&g)+s
            for c in caps:
                path(s,e,c,rule,list(buy[:1])+[e],k)
df=pd.DataFrame(rows)
assert not df.duplicated(['group','capital','rule','start']).any()
if not private:
    old=folder/'calendar_20261216T030452412963Z.csv.gz'
    files.append(old)
    a=pd.read_csv(old)
    b=df[df.rule.isin(['M20','M50'])]
    z=b.merge(a[(a.cash=='zero')&(a.years==5)],on=['rule','start','capital'],validate='1:1')
    assert len(z)==420
    for l,r in [('end_x','end_y'),('mdd_x','mdd_y'),('fees','cost'),('orders','trades')]:
        np.testing.assert_allclose(z[l],z[r],atol=1e-8)
summary=[]
for (group,c),g in df.groupby(['group','capital']):
    ref={'exit':'Hold','risk':'Vol'}.get(group,'Price')
    base=g[g.rule==ref].set_index('start')
    for k,r in g.groupby('rule'):
        r=r.set_index('start')
        delta=(r.end-base.end)*c
        both=(base.delay>=0)&(r.delay>=0)
        n=int(both.sum())
        summary.append(dict(group=group,capital=int(c),rule=k,n=len(r),terminal=r.end.median()*c,
          delta=delta.median(),wins=int((delta>1e-9).sum()),mdd=r.mdd.median(),worst=r.mdd.max(),
          vol=r.vol.median(),joint=int((((r.end-1)*c>=500000)&(r.mdd<=.30)).sum()),
          empty=r['empty'].median(),fees=r.fees.median()*c,giveback=r.giveback.median(),
          no_buy=int((r.delay<0).sum()),missed=int(((base.delay>=0)&(r.delay<0)).sum()),
          both=n,later=int((both&(r.delay>base.delay)).sum()),both_delta=delta[both].median() if n else None))
dest=folder/(prefix+'.csv.gz')
df.to_csv(dest,index=False,mode='x')
with (folder/(prefix+'.json')).open('x') as f:
    json.dump(dict(plan=json.loads(reg.read_text()),coverage=coverage,summary=summary,rows=len(df),
        hashes={p.name:sha(p) for p in files+[dest]}),f,ensure_ascii=False,indent=2,allow_nan=False)
print(len(df),coverage)
