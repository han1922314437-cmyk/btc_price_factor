"""Descriptive E-023 to E-029. Uses the frozen public E-013 input lineage."""
from pathlib import Path
import hashlib
import json
import subprocess
import numpy as np
import pandas as pd
from run_entry import ROOT, DATA, DATES, PRICE, P, IMPACT, plans
from data import load_series

CFG = ROOT/'MANAGEMENT_REGISTRY.json'
C = json.loads(CFG.read_text())
CAP = np.array(C['capital'])
OLD = ROOT/'results/entry_20261215T110111862222Z.json'
RV = load_series('rv_30d').reindex(DATES).shift().to_numpy()/100
TREND = (PRICE > PRICE.rolling(200).mean()).shift().to_numpy()
STARTS = pd.date_range(C['start'], C['end'], freq='MS')
RULES = ['B0','B1','D36','H30','H50','H60','H70','M30','M50','M70',
         'Scale','Protect','Core','Exit','Reenter','V20','V40']
COLS = ['end','mdd','loss','giveback','weight','vol','cost','trades','reentries']
CHECK = ['Loss','Market','Mix']
BASE = dict(M30='H30',M50='H50',M70='H70',Scale='B1',Protect='B1',
            Core='H60',Exit='B1',Reenter='Exit',V20='M50',V40='M50',
            **{r:r+'B' for r in CHECK})
SEG = {'dev':['2015-07-20','2019-12-31'],'val':['2020-01-01','2022-12-31'],
       'seen':['2023-01-01',C['end']],'cycle0':['2015-07-20','2016-07-08'],
       'cycle1':['2016-07-09','2020-05-10'],'cycle2':['2020-05-11','2024-04-19'],
       'cycle3':['2024-04-20',C['end']]}


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def fee(size, capital, impact):
    return size*(.001+impact*np.sqrt(size*capital))


def matched(i,j):
    # Derive each actual order from available information before constructing
    # its retrospective controls. Never use the controls as live signals.
    p=P[i:j+1]
    impact=IMPACT[i:j+1]
    n=j-i
    original=np.repeat(plans(i,j,CHECK),3,axis=0)
    for order,capital in zip(original[:3],CAP):
        cash,units,k=1.,0.,0
        for t,price in enumerate(p[:-1]):
            if t:
                loss=1-cash-units*p[t-1]
                while k<5 and loss+1e-12>=(k+1)*.05:
                    order[t]+=[.10,.10,.15,.15,.20][k]
                    k+=1
            q=order[t]
            if q:
                cash-=q
                units+=(q-fee(q,capital,impact[t]))/price
            if k==5:
                break
    day=np.arange(n+1)
    total=original.sum(1)
    money_days=(original*(n-day)).sum(axis=1)
    a=np.zeros_like(original)
    a[:,0]=money_days/n
    b=np.zeros_like(original)
    centre=np.clip((original*day).sum(axis=1)/total,0,n-1)
    lo=centre.astype(int)
    frac=centre-lo
    b[np.arange(len(b)),lo]=total*(1-frac)
    b[np.arange(len(b)),lo+1]=total*frac
    assert np.allclose(b.sum(1),total) and np.allclose((a*(n-day)).sum(axis=1),money_days)
    assert np.allclose((b*(n-day)).sum(axis=1),money_days) and not b[:,-1].any()
    orders=np.vstack([original,a,b])
    cap=np.tile(CAP,9)[:,None]
    costs=fee(orders,cap,impact)
    val=((orders-costs)/p).cumsum(1)*p
    eq=1-orders.cumsum(1)+val
    sell=fee(val[:,-1],cap[:,0],impact[-1])
    eq[:,-1]-=sell
    peak=np.maximum.accumulate(np.maximum(eq,1),axis=1)
    ret=eq/np.column_stack([np.ones(len(eq)),eq[:,:-1]])-1
    result=np.column_stack([eq[:,-1],(1-eq/peak).max(1),1-np.minimum(1,eq.min(1)),
                            1-eq[:,-1]/peak[:,-1],(val[:,:-1]/eq[:,:-1]).mean(1),
                            ret.std(axis=1,ddof=1)*np.sqrt(365),costs.sum(1)+sell,
                            (orders>0).sum(1)+1,np.zeros(len(eq))])
    df=pd.DataFrame(result,columns=COLS)
    df['capital']=cap[:,0]
    df['rule']=np.repeat([r+s for s in ('','A','B') for r in CHECK],3)
    df['avg_deployed']=(orders*(n-day)).sum(axis=1)/n
    df['total_deployed']=orders.sum(1)
    return df


def simulation():
    # Rows are monthly start cohorts and capital sizes, columns are rules.
    starts=np.repeat(DATES.get_indexer(STARTS),3)
    capital=np.tile(CAP,len(STARTS))[:,None]
    ids={k:i for i,k in enumerate(RULES)}
    shape=(len(starts),len(RULES))
    def zeros():
        return np.zeros(shape)
    cash=np.ones(shape)
    units,paid,trades,w_sum,s1,s2=zeros(),zeros(),zeros(),zeros(),zeros(),zeros()
    prev,peak=np.ones(shape),np.ones(shape)
    depth,principal=zeros(),zeros()
    first=P[starts]
    high=first.copy()
    bottom=first.copy()
    swing=np.full(len(starts),.3)
    core=np.zeros(len(starts))
    levels=np.zeros(len(starts))
    reentries=np.zeros(len(starts))
    out=[]
    for t in range(starts[0],len(P)):
        d=DATES[t]
        price=P[t]
        active=starts<=t
        born=starts==t
        prior=starts<t
        val=units*price
        eq=cash+val
        # Hypothetical liquidation before the anniversary order; longer
        # horizons continue on the untouched path.
        if d.day==1:
            months=(d.year-STARTS[0].year)*12+d.month-STARTS[0].month
            for y in C['years']:
                r=months-12*y
                if r<0:
                    continue
                z=slice(r*3,r*3+3)
                cost=fee(val[z],CAP[:,None],IMPACT[t])
                cost[:,ids['Core']]=fee(core[z]*price,CAP,IMPACT[t])+fee(
                    (units[z,ids['Core']]-core[z]).clip(0)*price,CAP,IMPACT[t])
                end=eq[z]-cost
                pk=np.maximum(peak[z],end)
                last=end/prev[z]-1
                days=t-starts[r*3]
                var=(s2[z]+last**2-(s1[z]+last)**2/(days+1))/days
                sold=(val[z]>0).astype(int)
                sold[:,ids['Core']]+=(units[z,ids['Core']]-core[z]>1e-14)
                metrics=[end,np.maximum(depth[z],1-end/pk),
                         np.maximum(principal[z],1-end),1-end/pk,
                         w_sum[z]/days,np.sqrt(365*var.clip(0)),paid[z]+cost,
                         trades[z]+sold,zeros()[z]]
                metrics[-1][:,ids['Reenter']]=reentries[z]
                frame=pd.DataFrame(np.stack(metrics,axis=2).reshape(-1,len(COLS)),columns=COLS)
                frame['capital']=np.repeat(CAP,len(RULES))
                frame['rule']=RULES*3
                frame=pd.concat([frame,matched(starts[3*r],t)],ignore_index=True)
                frame['start'],frame['stop'],frame['years']=STARTS[r],d,y
                out.append(frame)
            if d==DATES[-1]:
                break
        q=zeros()
        q[born,ids['B1']]=1
        if d.day==1:
            q[active & (np.arange(len(starts))//3>months-36),ids['D36']]=1/36
        for w in [30,50,60,70]:
            q[born,ids['H'+str(w)]]=w/100
        wprev=units*P[t-1]/prev
        for k in ['M30','M50','M70','V20','V40']:
            if k.startswith('M') and d.day!=1:
                continue
            w=int(k[1:])/100
            if k.startswith('V'):
                w=min(1,w/RV[t]) if RV[t]>0 else 1.
            a=ids[k]
            mask=active & (born | (np.abs(wprev[:,a]-w)>=.01))
            q[mask,a]=w*eq[mask,a]-val[mask,a]
        ratio=P[t-1]/first
        count=sum((ratio>=v).astype(int) for v in [1.5,2,3])
        extra=(count-levels).clip(0)*prior
        q[:,ids['Scale']]=-val[:,ids['Scale']]*extra/(4-levels)
        levels+=extra
        stop=prior & (P[t-1]<=.8*high)
        # Protect and Exit never re-enter, so their first trailing hit must
        # use the uninterrupted high, not Reenter's reset high.
        if t==starts[0]:
            lifetime=first.copy()
        q[prior & (lifetime>=first*1.5) & (P[t-1]<=.8*lifetime),ids['Protect']]=-val[
            prior & (lifetime>=first*1.5) & (P[t-1]<=.8*lifetime),ids['Protect']]
        a=ids['Exit']
        q[:,a]=np.where(prior & (P[t-1]<=.8*lifetime),-val[:,a],0.)
        a=ids['Reenter']
        invested=units[:,a]>0
        sell=stop & invested
        buy=prior & ~invested & (P[t-1]>=1.2*bottom)
        q[sell,a]=-val[sell,a]
        q[buy,a]=cash[buy,a]
        reentries+=buy
        high[buy]=price
        bottom[sell]=price
        high[active]=np.maximum(high[active],price)
        bottom[active]=np.minimum(bottom[active],price)
        lifetime[active]=np.maximum(lifetime[active],price)
        # Entries take precedence on day zero, before any exit is possible.
        for k in ['Scale','Protect','Exit','Reenter']:
            q[born,ids[k]]=1
        # Separate core and tactical books. Only the tactical cash may re-enter.
        a=ids['Core']
        initial=.3*born
        tactical=np.maximum(0,units[:,a]-core)*price
        order=np.where(active,swing if TREND[t] else -tactical,0.)
        sc=fee(np.abs(order),capital[:,0],IMPACT[t])
        cc=fee(initial,capital[:,0],IMPACT[t])
        swing+=np.where(order>0,-order,-order-sc)
        core+=(initial-cc)/price
        q[:,a]=initial+order
        charges=fee(abs(q),capital,IMPACT[t])
        charges[:,a]=sc+cc
        trades+=(q!=0)
        trades[:,a]+=born & (order>0)
        paid+=charges
        cash-=q+np.where(q<0,charges,0)
        units+=(q-np.where(q>0,charges,0))/price
        units[q==-val]=0
        units[abs(units)<1e-18]=0
        units[:,a]=core+np.where(TREND[t],(tactical+order-sc)/price,0.)
        if born.any():
            for k in ['Scale','Protect','Exit','Reenter']:
                assert np.allclose(units[born,ids[k]],units[born,ids['B1']])
        assert cash.min()>-1e-9 and units.min()>-1e-12
        assert np.allclose(cash[active,a],.4+swing[active])
        value=units*price
        now=cash+value
        ret=now/prev-1
        s1+=ret
        s2+=ret**2
        prev=now
        peak=np.maximum(peak,now)
        depth=np.maximum(depth,1-now/peak)
        principal=np.maximum(principal,1-now)
        w_sum+=value/now
    return pd.concat(out,ignore_index=True)


def summarize(df):
    rows=[]
    for (capital,y),g in df.groupby(['capital','years']):
        by={k:a.sort_values('start').set_index('start') for k,a in g.groupby('rule')}
        for rule,a in by.items():
            base=BASE.get(rule,'B1')
            comp=by[base]
            assert a.index.equals(comp.index)
            seg={'all':np.ones(len(a),bool),'disjoint':np.arange(len(a))%(12*y)==0}
            for k,(l,h) in SEG.items():
                seg[k]=(a.index>=l)&(a.stop<=h)
            for k,mask in seg.items():
                z=a[mask]
                if z.empty:
                    continue
                med=z[COLS].median()
                delta=z[COLS]-comp.loc[z.index,COLS]
                rows.append(dict(cap=int(capital),years=int(y),rule=rule,base=base,segment=k,
                    n=len(z),win=int((delta.end>1e-10).sum()),tie=int((delta.end.abs()<=1e-10).sum()),
                    lower=int((delta.mdd< -1e-10).sum()),worst=float(z.mdd.max()),
                    over30=int((z.mdd>.30).sum()),over50=int((z.mdd>.50).sum()),
                    median=med.to_dict(),paired=delta.median().to_dict()))
    return rows


if __name__=='__main__':
    stamp=pd.Timestamp.now(tz='UTC').strftime('%Y%m%dT%H%M%S%fZ')
    path=ROOT/'results'/('management_'+stamp+'.json')
    files=[CFG,Path(__file__),ROOT/'engine/run_entry.py',ROOT/'ENTRY_REGISTRY.json',
           ROOT/'engine/data.py',ROOT/'engine/run_liquidity.py',OLD,
           DATA/'series/price.json',DATA/'series/rv_30d.json',ROOT/'data/coinbase_btcusd_daily.csv']
    hashes={p.name:sha(p) for p in files}
    old=json.loads(OLD.read_text())
    for name,val in hashes.items():
        if name in old['hashes']:
            assert old['hashes'][name]==val
    csv=OLD.with_suffix('.csv.gz')
    assert sha(csv)==old['detail_sha256']
    df=simulation()
    assert len(df)==sum([118,106,94,70,34])*3*26
    assert np.isfinite(df[COLS]).all().all()
    assert (df.mdd>=df.loss-1e-10).all() and df.weight.between(-1e-9,1+1e-9).all()
    prev=pd.read_csv(csv,parse_dates=['start','stop'])
    prev=prev[prev.block.isin([str(y)+"y" for y in C["years"]])]
    common=['start','stop','capital','rule']
    chk=df.merge(prev,on=common,suffixes=['','_old'])
    assert len(chk)==422*3*6
    for k in ['end','mdd','loss']:
        assert np.allclose(chk[k],chk[k+'_old'],atol=1e-9,rtol=1e-9),k
    detail=path.with_suffix('.csv.gz')
    df.to_csv(detail,index=False,compression='gzip',mode='x',float_format='%.12g')
    result=dict(stamp=stamp,version=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),
                hashes=hashes,detail=sha(detail),config=C,segments=SEG,trials=len(df),
                crosschecks=len(chk),rows=summarize(df))
    with path.open('x') as f:
        json.dump(result,f,allow_nan=False,ensure_ascii=False)
    print(path,len(df),len(chk))
