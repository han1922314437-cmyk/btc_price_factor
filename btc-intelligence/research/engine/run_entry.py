"""E-013–022. Descriptive only. Never merge private output into public results."""
import hashlib
import json
import subprocess
from pathlib import Path

import numpy as np
import pandas as pd

from data import aligned_factor, price_series
from run_liquidity import build_liquidity

ROOT = Path(__file__).resolve().parents[1]
CFG = ROOT / 'ENTRY_REGISTRY.json'
C = json.loads(CFG.read_text())
DATA = ROOT.parent / 'public/data'
CAP = np.array(C['capital'])
PRICE = price_series().loc[:C['end']]
DATES = PRICE.index
P = PRICE.to_numpy()
DD = (1 - PRICE / PRICE.cummax()).shift().to_numpy()
VOL, SIG = build_liquidity(PRICE)
IMPACT = (SIG / np.sqrt(VOL)).to_numpy()
START = DATES.get_loc(C['start'])
assert DATES.equals(pd.date_range(DATES[0], C['end']))
assert np.isfinite(IMPACT[START:]).all()
BASE = ['B0','B1','D36']
RULES = BASE + ['D3','D6','D12','D24','W10','W20','W30','W40','W50',
                'Equal','Grow','Base','Market','Loss','Market5','Loss10','Mix','Fixed90','Static30']
EXITS = BASE + ['Day7','Day30','Bracket','Trail']
COLS = 'end mdd loss spent first avg_cost fees buys exposure'.split()


def plans(start, stop, rules, signal=None):
    """Fractions of initial capital. Last date reserved for liquidation."""
    length = stop-start
    orders = np.zeros((len(rules),length+1))
    dates = DATES[start:stop]
    dd = DD[start:stop]
    peak = np.maximum.accumulate(dd)
    months = np.flatnonzero(dates.day == 1)
    for r, order in zip(rules, orders):
        def ladder(levels, sizes):
            slots = np.searchsorted(peak+1e-12, np.array(levels)/100)
            for slot, size in zip(slots, sizes):
                if slot < length:
                    order[slot] += size/100
        if r in ('B1','Day7','Day30','Bracket','Trail'):
            order[0] = 1
        elif r == 'Split':
            np.add.at(order, np.arange(3)*length//9, 1/3)
        elif r == 'Gate':
            idx = np.flatnonzero(signal[start:start+length//3])
            if len(idx):
                order[idx[0]] = 1
        elif r.startswith('D'):
            k = int(r[1:])
            # Calendar-month anniversaries, including non-first-of-month starts.
            slots = months if dates[0].day == 1 else [
                (dates[0]+pd.DateOffset(months=i)-dates[0]).days
                for i in range(min(k,length//28+1))]
            order[[x for x in slots[:k] if x < length]] = 1/k
        elif r.startswith('W'):
            ladder([int(r[1:])],[100])
        elif r == 'Equal':
            ladder(range(10,100,10),[10]*9)
        elif r == 'Grow':
            ladder(range(10,90,10),[5,5,10,10,15,15,20,20])
        elif r != 'B0':
            order[0] = .3
            if r == 'Base':
                ladder(range(20,80,10),[10,10,10,10,15,15])
            elif r in ('Market','Market5'):
                step = 5 if r == 'Market5' else 10
                ladder(np.arange(1,6)*step,[10,10,15,15,20])
            elif r in ('Mix','Fixed90'):
                order[months[:12]] += (.3 if r == 'Mix' else .6)/12
                if r == 'Mix':
                    ladder(range(20,80,10),[5]*6)
            else:
                assert r in ('Loss','Loss10','Static30')
    return orders


def simulate(start, stop, rules, signal=None):
    p = P[start:stop+1]
    cost = IMPACT[start:stop+1]
    a = np.repeat(plans(start,stop,rules,signal),len(CAP),axis=0)
    cap = np.tile(CAP,len(rules))
    # First crossing of each principal-loss level. Recompute only after fills.
    for name,step in [('Loss',.05),('Loss10',.10)]:
        if name not in rules:
            continue
        for j,capital in enumerate(CAP):
            order = a[rules.index(name)*len(CAP)+j]
            cash, btc, t, level = 1.,0.,0,0
            amounts = [.10,.10,.15,.15,.20]
            while True:
                q = order[t]
                cash -= q
                btc += q*(.999-cost[t]*np.sqrt(q*capital))/p[t]
                if level == 5:
                    break
                below = np.flatnonzero(1-cash-btc*p[t:-2]+1e-12 >= (level+1)*step)
                if not len(below):
                    break
                t += int(below[0])+1
                draw = 1-cash-btc*p[t-1]
                while level < 5 and draw+1e-12 >= (level+1)*step:
                    order[t] += amounts[level]
                    level += 1
    assert (a>=0).all() and a.sum(1).max() <= 1+1e-10 and not a[:,-1].any()
    fee = a*(.001+cost*np.sqrt(a*cap[:,None]))
    assert (fee<=a).all()
    units = ((a-fee)/p).cumsum(1)
    wealth = 1-a.cumsum(1)+units*p
    exit_at = np.full(len(a),len(p)-1)
    if 'Trail' in rules:
        def trigger(cond):
            return int(np.flatnonzero(cond)[0])+1 if cond[:-1].any() else len(p)-1
        for name,t in [('Day7',7),('Day30',30),('Bracket',trigger((p>=1.2*p[0])|(p<=.9*p[0]))),
                       ('Trail',trigger(p<=.9*np.maximum.accumulate(p)))]:
            i = rules.index(name)*len(CAP)
            exit_at[i:i+len(CAP)] = t
    idx = np.arange(len(a))
    sale = units[idx,exit_at]*p[exit_at]
    sell_fee = sale*(.001+cost[exit_at]*np.sqrt(sale*cap))
    end = wealth[idx,exit_at]-sell_fee
    wealth[:,-1] = end
    for i in np.flatnonzero(exit_at<len(p)-1):
        wealth[i,exit_at[i]:] = end[i]
    peaks = np.maximum.accumulate(wealth,axis=1)
    np.maximum(peaks,1,out=peaks)
    spent = a.sum(1)
    first = np.where(spent>0,(a>0).argmax(1),-1)
    avg = np.divide(spent,units[:,-1]*p[0],out=np.zeros(len(a)),where=spent>0)
    return np.column_stack([end,(1-wealth/peaks).max(1),1-np.minimum(1,wealth.min(1)),
        spent,first,avg,fee.sum(1)+sell_fee,(a>0).sum(1),
        np.where(first>=0,(exit_at-first)/(len(p)-1),0)])


def batch(pairs,rules,signal=None):
    chunks=[]
    for start,stop in pairs:
        out=simulate(start,stop,rules,signal)
        assert np.isfinite(out).all() and (out[:3,0]==1).all()
        chunks.append(out)
    frame=pd.DataFrame(np.vstack(chunks),columns=COLS)
    frame['start']=np.repeat([DATES[i] for i,j in pairs],len(rules)*3)
    frame['stop']=np.repeat([DATES[j] for i,j in pairs],len(rules)*3)
    frame['rule']=np.tile(np.repeat(rules,3),len(pairs))
    frame['capital']=np.tile(CAP,len(pairs)*len(rules))
    return frame


def run(private=False):
    stamp=pd.Timestamp.now(tz='UTC').strftime('%Y%m%dT%H%M%S%fZ')
    folder=ROOT/'results'
    if private:
        folder=folder/'private'
    target=folder/('entry_'+stamp+'.json')
    files=[CFG,Path(__file__),ROOT/'engine/data.py',ROOT/'engine/run_liquidity.py',
           ROOT/'engine/data_lags.json',ROOT/'data/coinbase_btcusd_daily.csv',
           DATA/'series/price.json',DATA/'series/rv_30d.json']
    blocks={}
    if not private:
        dates=pd.date_range(C['start'],DATES[-1],freq='MS')
        for y in C['years']:
            pairs=[(DATES.get_loc(d),DATES.get_loc(d+pd.DateOffset(years=y))) for d in dates
                   if d+pd.DateOffset(years=y)<=DATES[-1]]
            blocks[str(y)+'y']=batch(pairs,RULES)
        blocks['exit90']=batch([(i,i+90) for i in DATES.get_indexer(dates) if i+90<len(P)],EXITS)
    coverage={}
    keys=['mvrv','sopr','funding_7d','open_interest'] if private else ['us_m2_yoy','real_yield_10y']
    for k in keys:
        path=DATA/('local/series' if private else 'series')/(k+'.json')
        files.append(path)
        if private:
            pts=json.loads(path.read_text())['points']
            x=pd.Series({pd.Timestamp(d):v for d,v in pts},dtype=float).reindex(DATES).shift()
        else:
            x=aligned_factor(k,DATES)
        if k in ('open_interest','real_yield_10y'):
            x=x.diff(7 if private else 30)
        x=x.shift() # next-close execution
        valid=x.notna().to_numpy()
        gate=(x>0 if k=='us_m2_yoy' else x<(1 if k in ('mvrv','sopr') else 0)).to_numpy()
        for h in [30,90,365]:
            key=k+'_'+str(h)
            pairs=[(i,i+h) for i in range(START,len(P)-h) if valid[i:i+h//3].all()]
            coverage[key]=len(pairs)
            if pairs:
                blocks[key]=batch(pairs,BASE+['Split','Gate'],gate)
    result=dict(version=subprocess.check_output(['git','rev-parse','HEAD'],cwd=ROOT,text=True).strip(),
        hashes={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in files},
        private=private,coverage=coverage,blocks={},trials=0)
    detail=[]
    for key,df in blocks.items():
        result['trials']+=len(df)
        df['block']=key
        detail.append(df)
        result['blocks'][key]=summarize(df,key)
    csv=target.with_suffix('.csv.gz')
    pd.concat(detail).to_csv(csv,index=False,compression='gzip',mode='x',float_format='%.12g')
    result['detail_sha256']=hashlib.sha256(csv.read_bytes()).hexdigest()
    with target.open('x') as f:
        json.dump(result,f,ensure_ascii=False,allow_nan=False)
    print(target,result['trials'],coverage,flush=True)


def summarize(df,key):
    ref=df[df.rule=='B1'].set_index(['start','capital']).end
    df['delta']=df.end-ref.reindex(pd.MultiIndex.from_frame(df[['start','capital']])).to_numpy()
    d36=df[df.rule=='D36'].set_index(['start','capital']).end
    df['vs36']=df.end-d36.reindex(pd.MultiIndex.from_frame(df[['start','capital']])).to_numpy()
    out=[]
    for (cap,r),g in df.groupby(['capital','rule']):
        traded=g[g.spent>0]
        row=dict(cap=int(cap),rule=r,n=len(g),win=int((g.delta>1e-10).sum()),tie=int((g.delta.abs()<=1e-10).sum()),
            beat36=int((g.vs36>1e-10).sum()),cash_loss=int((g.end<1).sum()),miss=len(g)-len(traded),
            wait=float(traded['first'].median()) if len(traded) else None,
            cheaper=int((traded.avg_cost<1).sum()),end=np.percentile(g.end,[5,50,95]).tolist(),
            delta=float(g.delta.median()),mdd=float(g.mdd.median()),worst=float(g.mdd.max()),
            loss=float(g.loss.median()),spent=float(g.spent.mean()),cost=float(g.fees.mean()),
            exposure=float(g.exposure.mean()),segments={})
        if key.endswith('y'):
            hit=((g.end.to_numpy()[:,None]-1)*cap>=np.array(C['profit'])).astype(int)
            row['profit']=hit.sum(0).tolist()
            for field in ['loss','mdd']:
                row[field+'_joint']=(hit.T@(g[field].to_numpy()[:,None]<=np.array(C['budgets'])/100)).tolist()
        nxt=pd.Timestamp('1900-01-01')
        disjoint=[]
        for a,b in zip(g.start,g.stop):
            disjoint.append(a>=nxt)
            if a>=nxt:
                nxt=b
        masks={'disjoint':disjoint}
        if key.endswith('y'):
            masks['common8']=g.start<='2018-12-01'
        for a,b in [('2015-07-20','2019-12-31'),('2020-01-01','2022-12-31'),('2023-01-01',C['end']),
                    ('2015-07-20','2016-07-08'),('2016-07-09','2020-05-10'),('2020-05-11','2024-04-19'),('2024-04-20',C['end'])]:
            masks[a+'/'+b]=(g.start>=a)&(g.stop<=b)
        for tag,mask in masks.items():
            part=g[mask]
            row['segments'][tag]=[len(part),int((part.delta>1e-10).sum()),
                                   float(part.end.median()) if len(part) else None]
        out.append(row)
    return out


if __name__=='__main__':
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument('--private',action='store_true')
    run(parser.parse_args().private)
