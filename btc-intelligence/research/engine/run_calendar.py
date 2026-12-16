"""E-040..046 descriptive Coinbase calendar and cash experiments."""
import json
from pathlib import Path
import subprocess
import numpy as np
import pandas as pd
from run_management import ROOT, PRICE, DATES, P, IMPACT, SEG, sha

REG=ROOT/'HYPOTHESIS_REGISTRY_E040_E046.json'
C=json.loads(REG.read_text())
OLD=ROOT/'results/timing_20261216T025507076975Z.json'
RATE=ROOT/'data/DGS3MO_20261215.csv'
CAP=np.array(C['capital'])
DAYS=[1,5,10,15,20,25]
QUARTERS=['Q1-50','Q2-50','Q3-50']
DAILY=['B0','B1','D36','M20','M30','M50','M70']+QUARTERS
MONTHLY=['B0','B1','D36']+['M'+('%g'%v) for v in np.arange(5,31,2.5)]+['M50','M70']+QUARTERS
OFFSET=[k+'@'+str(day) for day in DAYS[1:] for k in ['M50']+QUARTERS]
R=pd.read_csv(RATE,index_col=0,parse_dates=True).iloc[:,0].dropna()
R=R.reindex(DATES-pd.Timedelta(days=1),method='ffill',tolerance=pd.Timedelta(days=6)).to_numpy()/36500
assert np.isfinite(R[DATES>='2016-03-01']).all()


def spec(key):
    k,_,day=key.partition('@')
    phase=int(k[1]) if k.startswith('Q') else 0
    w={'B0':0,'B1':1,'D36':1/36}
    target=w[k] if k in w else float(k.split('-')[-1].strip('M'))/100
    return target,phase,int(day or 1)


def simulate(keys,daily=False,interest=False):
    first=DATES.get_loc('2016-03-01')
    starts=np.arange(first,len(P))
    if not daily:
        starts=starts[DATES[starts].day==1]
    starts=starts[DATES[starts]+pd.DateOffset(years=1)<=DATES[-1]]
    due={}
    for y in C['years']:
        for idx,t in enumerate(DATES.get_indexer(DATES[starts]+pd.DateOffset(years=y))):
            if t>=0:
                due.setdefault(t,[]).append((idx,y))
    cap=CAP[:,None]
    target,phase,when=np.array([spec(k) for k in keys]).T
    reb=np.array([k.startswith(('M','Q')) for k in keys])
    shape=(len(starts),3,len(keys))
    cash=np.ones(shape)
    peak=cash.copy()
    units,mdd,loss,fees,orders=[np.zeros(shape) for _ in range(5)]
    frames=[]
    dca=keys.index('D36') if 'D36' in keys else None
    sd=DATES[starts]
    day=sd.day.to_numpy()
    serial=(sd.year*12+sd.month).to_numpy()
    for t in range(first,len(P)):
        date=DATES[t]
        n=starts.searchsorted(t,side='right')
        active=slice(0,n)
        born=slice(starts.searchsorted(t),n)
        price=P[t]
        if interest:
            pre=slice(0,born.start)
            before=units[pre]*P[t-1]
            old=before/(cash[pre]+before)
            cash[pre]*=1+R[t]
        val=units[active]*price
        eq=cash[active]+val
        for idx,y in due.get(t,[]):
            v=val[idx]
            tax=v*(.001+IMPACT[t]*np.sqrt(v*cap))
            end=eq[idx]-tax
            depth=np.maximum(mdd[idx],1-end/peak[idx])
            frames.append((starts[idx],t,y,np.stack([end,depth,np.maximum(loss[idx],1-end),
                          fees[idx]+tax,orders[idx]+(v>0)],axis=-1)))
        due_today=reb & (when==date.day) & ((phase==0)|(phase==1+(date.month-1)%3))
        buy=np.zeros_like(eq)
        if due_today.any():
            if not interest:
                before=units[:born.start]*P[t-1]
                old=before/(cash[:born.start]+before)
            sl=slice(0,born.start)
            mask=due_today & (np.abs(old-target)>=.01)
            buy[sl]=np.where(mask,eq[sl]*target-val[sl],0.)
        if dca is not None:
            age=date.year*12+date.month-serial[:n]
            scheduled=(np.minimum(day[:n],date.days_in_month)==date.day)&(age<36)
            buy[scheduled,:,dca]=1/36
        buy[born]=target
        cost=np.abs(buy)*(.001+IMPACT[t]*np.sqrt(np.abs(buy)*cap))
        units[active]+=(buy-np.where(buy>0,cost,0))/price
        cash[active]-=buy+np.where(buy<0,cost,0)
        fees[active]+=cost
        orders[active]+=buy!=0
        nav=eq-cost
        peak[active]=np.maximum(peak[active],nav)
        mdd[active]=np.maximum(mdd[active],1-nav/peak[active])
        loss[active]=np.maximum(loss[active],1-nav)
        assert cash[active].min()>-1e-8 and units[active].min()>=0
    a,b,y,values=zip(*frames)
    num=len(keys)*3
    df=pd.DataFrame(np.stack(values).reshape(-1,5),columns=['end','mdd','loss','cost','trades'])
    df['rule']=np.tile(keys,len(a)*3)
    df['capital']=np.tile(np.repeat(CAP,len(keys)),len(a))
    df['start']=np.repeat(DATES[list(a)].strftime('%Y-%m-%d'),num)
    df['stop']=np.repeat(DATES[list(b)].strftime('%Y-%m-%d'),num)
    df['years']=np.repeat(y,num)
    df['cash']='rate' if interest else 'zero'
    return df


if __name__=='__main__':
    assert sha(REG)=='ca2f11df66e631b9bea10b20d0a39db0747b23be493e76b25aa8e0cf679e4947'
    prev=json.loads(OLD.read_text())
    for k,h in prev['hashes'].items():
        path=next(p/k for p in [ROOT,ROOT/'data',ROOT/'engine',ROOT/'results',ROOT.parent/'public/data/series'] if (p/k).exists())
        assert sha(path)==h,k
    assert sha(RATE)==json.loads((ROOT/'results/goals_20261215T065654Z.json').read_text())['hashes'][RATE.name]
    stamp=pd.Timestamp.now(tz='UTC').strftime('%Y%m%dT%H%M%S%fZ')
    out=ROOT/'results'/('calendar_'+stamp+'.json')
    daily=simulate(DAILY,daily=True)
    print('daily',len(daily),flush=True)
    month=simulate(MONTHLY)
    cols=['rule','capital','start','years','stop']
    matched=month.merge(pd.read_csv(OLD.with_suffix('.csv.gz')),on=cols,validate='one_to_one')
    check=daily.merge(month,on=cols,validate='one_to_one')
    for frame in [matched,check]:
        for field in ['end','loss','mdd','cost','trades']:
            err=(frame[field+'_x']-frame[field+'_y']).abs()
            assert err.max()<1e-7,(field,frame.loc[err.idxmax(),cols],err.max())
    print('checks',len(matched),len(check),flush=True)
    df=pd.concat([daily,month[~month.rule.isin(DAILY)],simulate(OFFSET),simulate(MONTHLY,interest=True)],ignore_index=True)
    assert not df.duplicated(cols+['cash']).any()
    assert (df.mdd+1e-9>=df.loss).all()
    csv=out.with_suffix('.csv.gz')
    df.to_csv(csv,index=False,mode='x',float_format='%.13g')
    with out.open('x') as file:
        json.dump(dict(config=C,segments=SEG,daily=DAILY,monthly=MONTHLY,offset=OFFSET,rows=len(df),
          checks=[len(matched),len(check)],hashes={**prev['hashes'],**{p.name:sha(p) for p in [Path(__file__),REG,RATE,OLD,csv]}},
          revision=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()),file,indent=2,ensure_ascii=False)
    print(out,len(df))
