"""Aggregate E-040..046 using matched observations, no in-sample optimization."""
from pathlib import Path
import json,sys
import numpy as np
import pandas as pd
from run_management import sha,PRICE

src=Path(sys.argv[1])
d=json.loads(src.read_text())
csv=src.with_suffix('.csv.gz')
assert sha(csv)==d['hashes'][csv.name]
df=pd.read_csv(csv)
C=d['config']
daily=d['daily']
monthly=d['monthly']
blocks={}
for (cap,y),g in df.groupby(['capital','years']):
    for period in ['daily','monthly']:
        if period=='daily':
            a=g[(g.cash=='zero')&g.rule.isin(daily)].copy()
            keys=daily
        else:
            a=g[g.start.str.endswith('-01')].copy()
            a.loc[a.cash=='rate','rule']+='R'
            keys=monthly+d['offset']+[k+'R' for k in monthly]
        starts=sorted(a.start.unique())
        z=a.set_index(['rule','start']).loc[pd.MultiIndex.from_product([keys,starts])]
        assert len(z)==len(a)
        stops=z.stop.to_numpy()[:len(starts)]
        disjoint=[]
        nxt=''
        for st,en in zip(starts,stops):
            disjoint.append(st>=nxt)
            if st>=nxt:
                nxt=en
        masks={'all':np.ones(len(starts),bool),'disjoint':np.array(disjoint)}
        for seg,(lo,hi) in d['segments'].items():
            masks[seg]=(np.array(starts)>=lo)&(stops<=hi)
        if period=='daily':
            ma=(PRICE/PRICE.rolling(200).mean()).shift().loc[starts].to_numpy()
            trend=PRICE.pct_change(180).shift().loc[starts].to_numpy()
            assert np.isfinite(ma+trend).all()
            masks.update(low=ma<.8,mid=(ma>=.8)&(ma<1.2),high=ma>=1.2,
                         down=trend<-.2,flat=(trend>=-.2)&(trend<=.2),up=trend>.2)
        for seg,mask in masks.items():
            n=int(mask.sum())
            if not n:
                continue
            x={k:z[k].to_numpy().reshape(len(keys),-1)[:,mask] for k in ['end','loss','mdd','cost','trades']}
            end=x['end']
            risk=x['mdd']
            cal=np.divide(end**(1/y)-1,risk,out=np.full_like(end,np.nan),where=risk>0)
            rows={}
            for i,k in enumerate(keys):
                r={name:round(float(np.median(v[i])),8) for name,v in x.items()}
                r.update(worst=round(float(risk[i].max()),8),p5=round(float(np.percentile(end[i],5)),8),pairs={})
                refs=['B1']
                if k.endswith('R'):
                    refs=[k[:-1]]
                elif k.startswith('Q'):
                    refs.append('M50'+k[5:])
                elif '@' in k:
                    refs.append(k.split('@')[0])
                for ref in refs:
                    j=keys.index(ref)
                    delta=end[i]-end[j]
                    valid=(risk[i]>0)&(risk[j]>0)
                    dc=cal[i,valid]-cal[j,valid]
                    r['pairs'][ref]=dict(win=int((delta>1e-9).sum()),tie=int((abs(delta)<=1e-9).sum()),
                        lower=int((risk[i]<risk[j]-1e-9).sum()),delta=round(float(np.median(delta)),8),
                        cal=round(float(np.median(dc)),8) if len(dc) else None,valid=len(dc))
                hit=(end[i,:,None]-1)*cap>=np.array(C['profit'])
                r['profit']=hit.sum(0).tolist()
                for name in ['mdd','loss']:
                    ok=x[name][i,:,None]<=np.array(C['budget'])/100
                    r[name+'joint']=(hit.astype(int).T@ok.astype(int)).tolist()
                    r[name+'over']=(~ok).sum(0).tolist()
                rows[k]=r
            blocks[f'{cap}-{y}-{period}-{seg}']=dict(n=n,rows=rows)
with src.with_suffix('.summary.json').open('x') as f:
    json.dump(dict(config=C,monthly=monthly,segments=d['segments'],blocks=blocks),f,ensure_ascii=False,allow_nan=False,separators=(',',':'))
print(len(blocks))
