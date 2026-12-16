"""Coinbase E-030..036, predeclared descriptive comparisons."""
import json
import subprocess
from pathlib import Path
import numpy as np
import pandas as pd
from run_management import ROOT, DATES, P, TREND, IMPACT, SEG, sha
from run_entry import plans

REG=ROOT/'HYPOTHESIS_REGISTRY_E030_E036.json'
CFG=json.loads(REG.read_text())
OLD=ROOT/'results/management_20261215T112038838249Z.json'
CAP=np.array(CFG['capital'])
GRID=range(10,100,10)
FRONT=[s+str(w) for w in GRID for s in 'HM']
REBAL={f'M{w}':(w,1,1) for w in GRID}
def code(w,b,c):
    return f'M{w}'+(f'b{b}' if b!=1 else '')+(f'c{c}' if c!=1 else '')
for w in (30,50,70):
    for b in (1,3,5,10):
        for c in (.5,1,2):
            REBAL[code(w,b,c)]=(w,b,c)
    for k in 'WQ':
        REBAL[k+str(w)]=(w,1,1)
REBAL['Switch']=(50,1,1)
REBAL['Once']=(50,1,1)
CORE={f'C{a}-{s-a}':(a,s-a) for s in [60,80,40]
      for a in (range(0,61,10) if s==60 else [0,s//2,s])}
RULES=['B0','B1','D36','Loss','Base','Guard','FullGuard']+['H'+str(w) for w in GRID]+list(REBAL)+list(CORE)
IDX={k:i for i,k in enumerate(RULES)}
MAIN=[k for k in RULES if REBAL.get(k,(0,0,1))[2]==1 and (k not in CORE or CORE[k][1]!=0)]
assert len(IDX)==len(RULES)
def costs(v,imp,cap):
    return .001*v+imp*v*np.sqrt(v*cap)


def run(i,j):
    # Each column of the trading ledger holds a single close, including final sale.
    p=P[i:j+1]
    a=IMPACT[i:j+1]
    dates=DATES[i:j+1]
    n=j-i
    m=len(RULES)
    shape=(m,3,n+1)
    cashflow,coins,notional,fees,slip=[np.zeros(shape) for _ in range(5)]
    switch_cost=np.zeros((m,3))
    switch_qty=np.zeros_like(switch_cost)
    extra_trades=switch_cost.copy()
    def book(row,t,q,c=1):
        v=np.abs(q)
        tax=.001*v
        shock=c*a[t]*v*np.sqrt(CAP*v)
        fees[row,:,t]+=tax
        slip[row,:,t]+=shock
        cashflow[row,:,t]-=q+np.where(q<0,tax+shock,0)
        coins[row,:,t]+=(q-np.where(q>0,tax+shock,0))/p[t]
        notional[row,:,t]+=v
    for w in GRID:
        book(IDX[f'H{w}'],0,w/100)
    fixed=['B1','D36','Base']
    for k,orders in zip(fixed,plans(i,j,fixed)):
        for t in np.flatnonzero(orders):
            book(IDX[k],t,orders[t])
    # Each loss level consumes a single tranche. Detect the next crossing
    # after every fill, including multiple levels crossed on the same day.
    loss=IDX['Loss']
    book(loss,0,.3)
    for col in range(3):
        t=level=0
        cash=.7
        units=coins[loss,col,0]
        while level<5:
            hits=np.flatnonzero(1-cash-units*p[t:-2]+1e-12>=(level+1)*.05)
            if not len(hits):
                break
            t+=int(hits[0])+1
            q=np.zeros(3)
            while level<5 and 1-cash-units*p[t-1]+1e-12>=(level+1)*.05:
                q[col]+=[.1,.1,.15,.15,.2][level]
                level+=1
            book(loss,t,q)
            cash-=q[col]
            units+=q[col]*(.999-a[t]*np.sqrt(q[col]*CAP[col]))/p[t]
    arrays=[cashflow,coins,notional,fees,slip]
    months=np.flatnonzero(dates[:-1].day==1)
    cut=months[12] if len(months)>12 else n
    for name in ['Switch','Once']:
        for arr in arrays:
            arr[IDX[name],:,:cut]=arr[loss,:,:cut]
    # Targets are decided using yesterday's weights. Only sizing uses the fill price.
    rr=np.array([IDX[k] for k in REBAL])
    w,b,c=np.array(list(REBAL.values())).T[:,:,None]
    w=w/100
    b=b/100
    q0=np.broadcast_to(w,(len(rr),3)).copy()
    q0[-2:]=0
    book(rr,0,q0,c)
    balances=1+cashflow[rr,:,0]
    holdings=coins[rr,:,0].copy()
    freq=np.array([k[0] for k in REBAL])
    schedule=(dates[:-1].day==1)|(dates[:-1].weekday==0)
    for t in np.flatnonzero(schedule)[1:]:
        if t==cut:
            balances[-2:]=1+cashflow[loss,:,:cut].sum(1)
            holdings[-2:]=coins[loss,:,:cut].sum(1)
        eligible=((freq=='W') & (dates[t].weekday()==0)) | ((freq=='M') & (dates[t].day==1)) | ((freq=='Q') & dates[t].is_quarter_start)
        eligible[-2]=t>=cut and dates[t].day==1
        before=holdings*p[t-1]
        adjust=eligible[:,None] & (abs(before/(balances+before)-w)>=b)
        if t==cut:
            adjust[-2:]=True
        amount=np.where(adjust,w*(balances+holdings*p[t])-holdings*p[t],0)
        book(rr,t,amount,c)
        if t==cut:
            switch_cost[rr[-2:]]=fees[rr[-2:],:,t]+slip[rr[-2:],:,t]
            switch_qty[rr[-2:]]=amount[-2:]
        balances+=cashflow[rr,:,t]
        holdings+=coins[rr,:,t]
    # Separate core and tactical balances, including separate closing orders.
    ids=np.array([IDX[k] for k in CORE])
    base,tactic=np.array(list(CORE.values())).T[:,:,None]/100
    book(ids,0,base)
    held=coins[ids,:,0].copy()
    liquid=np.broadcast_to(tactic,(len(ids),3)).copy()
    tactical=np.zeros_like(liquid)
    trend=np.array(TREND[i:j],dtype=bool)
    for t in np.flatnonzero(np.diff(np.r_[False,trend].astype(int))):
        if trend[t]:
            book(ids,t,liquid)
            tactical=(liquid-costs(liquid,a[t],CAP))/p[t]
            if t==0:
                extra_trades[ids]+=((base>0)&(tactic>0))
        else:
            gross=tactical*p[t]
            book(ids,t,-gross)
            liquid=gross-costs(gross,a[t],CAP)
            tactical.fill(0)
    book(ids,n,-held*p[n])
    book(ids,n,-tactical*p[n])
    extra_trades[ids]+=((held>0)&(tactical>0))
    # Test the protection event against the unprotected trajectory, then cancel
    # every scheduled order at or after liquidation.
    armed=np.zeros((m,3),bool)
    exited=armed.copy()
    preloss=np.zeros((m,3))
    for guard,src in [('Guard','Base'),('FullGuard','B1')]:
        dest,ref=IDX[guard],IDX[src]
        path=1+cashflow[ref].cumsum(1)+coins[ref].cumsum(1)*p
        peak=np.maximum.accumulate(np.maximum(1,path),axis=1)
        for col in range(3):
            active=np.flatnonzero(peak[col,:n]>=1.5)
            armed[dest,col]=len(active)>0
            arm=int(active[0]) if len(active) else n-1
            preloss[dest,col]=max(0,1-path[col,:arm+1].min())
            events=np.flatnonzero((peak[col,:n-1]>=1.5)&(path[col,:n-1]<=.8*peak[col,:n-1]))
            t=int(events[0])+1 if len(events) else n
            for arr in arrays:
                arr[dest,col,:t]=arr[ref,col,:t]
            if t<n:
                exited[dest,col]=True
                order=np.zeros(3)
                order[col]=-coins[dest,col,:t].sum()*p[t]
                book(dest,t,order)
    plain=np.array([IDX[k] for k in RULES if k not in CORE])
    impact=np.array([REBAL.get(RULES[r],(0,0,1))[2] for r in plain])[:,None]
    book(plain,n,-np.maximum(0,coins[plain,:,:n].sum(2))*p[n],impact)
    cash=1+cashflow.cumsum(2)
    value=coins.cumsum(2)*p
    assert cash.min()>-1e-8 and value.min()>-1e-8 and abs(value[:,:,-1]).max()<1e-8
    eq=cash+value
    peak=np.maximum.accumulate(np.maximum(1,eq),axis=2)
    dd=1-eq/peak
    end=eq[:,:,-1]
    for key in ('Guard','FullGuard'):
        k=IDX[key]
        preloss[k]=np.where(armed[k],preloss[k],1-np.minimum(1,eq[k].min(1)))
    wt=value[:,:,:n]/eq[:,:,:n]
    target=np.array([REBAL.get(k,(0,0,1))[0] for k in RULES])[:,None,None]/100
    # Last previous peak for each date. Open episodes do not count as recovered.
    days=np.arange(n+1)
    high=eq>=peak
    last=np.maximum.accumulate(np.where(high,days,0),axis=2)
    duration=np.where(high[:,:,1:] & ~high[:,:,:-1],days[1:]-last[:,:,:-1],0)
    mdd=dd.max(2)
    years=dates[-1].year-dates[0].year
    vals=dict(end=end,mdd=mdd,loss=1-np.minimum(1,eq.min(2)),giveback=dd[:,:,-1],
              weight=wt.mean(2),deviation=abs(wt-target).mean(2),turnover=notional.sum(2),
              trades=(notional>1e-12).sum(2)+extra_trades,fee=fees.sum(2),impact=slip.sum(2),
              shift=switch_qty,shift_cost=switch_cost,armed=armed,exited=exited,preloss=preloss,
              recovered=duration.max(2),open_days=n-last[:,:,-1],
              calmar=np.divide(end**(1/years)-1,mdd,out=np.full_like(end,np.nan),where=mdd>0))
    f=pd.DataFrame({k:v.ravel() for k,v in vals.items()})
    f['rule']=np.repeat(RULES,3)
    f['capital']=np.tile(CAP,m)
    f['start'],f['stop'],f['years']=dates[0],dates[-1],years
    return f


def execute():
    assert sha(REG)=='939eec41022d4bbaa6cbbdc73a1c6ba8abbf2d4a47088da910dbdd07418d084a'
    old=json.loads(OLD.read_text())
    for k,h in old['hashes'].items():
        p=next((x/k for x in [ROOT,ROOT/'engine',ROOT/'data',ROOT/'results',ROOT.parent/'public/data/series'] if (x/k).exists()))
        assert sha(p)==h,k
    assert sha(OLD.with_suffix('.csv.gz'))==old['detail']
    assert DATES[-1]==pd.Timestamp('2026-12-13')
    stamp=pd.Timestamp.now(tz='UTC').strftime('%Y%m%dT%H%M%S%fZ')
    path=ROOT/'results'/('combinations_'+stamp+'.json')
    frames=[]
    for y in CFG['years']:
        for d in pd.date_range('2016-03-01',DATES[-1]-pd.DateOffset(years=y),freq='MS'):
            frames.append(run(DATES.get_loc(d),DATES.get_loc(d+pd.DateOffset(years=y))))
        print(y,len(frames),flush=True)
    f=pd.concat(frames,ignore_index=True)
    assert len(f)==422*len(RULES)*3
    prev=pd.read_csv(OLD.with_suffix('.csv.gz'),parse_dates=['start','stop'])
    prev.loc[prev.rule=='Core','rule']='C30-30'
    check=f.merge(prev,on=['capital','rule','start','stop'],suffixes=['','_old'],validate='one_to_one')
    for k in ['end','loss','mdd','giveback']:
        diff=abs(check[k]-check[k+'_old'])
        assert diff.max()<1e-7,(k,check.loc[diff.idxmax(),['start','rule',k,k+'_old']])
    print('matched',len(check),check.rule.unique())
    csv=path.with_suffix('.csv.gz')
    f.to_csv(csv,index=False,mode='x',compression='gzip',float_format='%.13g')
    with path.open('x') as out:
        json.dump(dict(registry=CFG,hashes={**old['hashes'],REG.name:sha(REG),OLD.name:sha(OLD),
            Path(__file__).name:sha(Path(__file__)),csv.name:sha(csv)},rows=len(f),matched=len(check),
            rules=RULES,primary=MAIN,segments=SEG,version=subprocess.check_output(['git','rev-parse','HEAD'],text=True).strip()),out,ensure_ascii=False,indent=2)
    print(path)

if __name__=='__main__':
    execute()
