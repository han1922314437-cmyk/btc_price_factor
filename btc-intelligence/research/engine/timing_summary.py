"""All start-matched results, including empty segments via the segment index."""
from pathlib import Path
import json,sys,hashlib
import pandas as pd
import numpy as np

src=Path(sys.argv[1])
d=json.loads(src.read_text())
p=src.with_suffix('.csv.gz')
assert hashlib.sha256(p.read_bytes()).hexdigest()==d['hashes'][p.name]
f=pd.read_csv(p)
c=d['config']
blocks={}
for (cap,y),g in f.groupby(['capital','years']):
    starts=np.array(sorted(g.start.unique()))
    keys=sorted(g.rule.unique())
    aligned=g.set_index(['rule','start']).loc[pd.MultiIndex.from_product([keys,starts])]
    stops=aligned.stop.to_numpy()[:len(starts)]
    masks=dict(all=np.ones(len(starts),bool),disjoint=np.arange(len(starts))%(12*y)==0)
    for seg,(a,b) in d['segments'].items():
        masks[seg]=(starts>=a)&(stops<=b)
    for seg,mask in masks.items():
        n=int(mask.sum())
        if not n:
            continue
        x={k:aligned[k].to_numpy().reshape(len(keys),-1)[:,mask] for k in ('end','mdd','loss','cost','weight','trades')}
        end=x['end']
        mdd=x['mdd']
        cal=np.divide(end**(1/y)-1,mdd,out=np.full_like(end,np.nan),where=mdd>0)
        rows={}
        for i,k in enumerate(keys):
            r={field:float(np.median(v[i])) for field,v in x.items()}
            r.update(worst=float(mdd[i].max()),worst_start=starts[mask][mdd[i].argmax()],
                p5=float(np.percentile(end[i],5)),pairs={})
            met=(end[i,:,None]-1)*cap>=np.array(c['profit'])
            r['hits']=met.sum(0).tolist()
            for risk in ('mdd','loss'):
                ok=x[risk][i,:,None]<=np.array(c['budget'])/100
                r[risk+'joint']=(met.astype(int).T@ok.astype(int)).tolist()
                r[risk+'over']=(~ok).sum(0).tolist()
            refs=['B1']
            if k.startswith('S'):
                refs=['Loss',k.split('-',1)[1]]
            if k.startswith('Q'):
                w=k.split('-')[1]
                refs=['M'+w]+(['H'+w] if w!='20' else [])
            for ref in refs:
                j=keys.index(ref)
                diff=end[i]-end[j]
                dc=cal[i]-cal[j]
                below=mdd[i]<mdd[j]-1e-9
                win=diff>1e-9
                r['pairs'][ref]=dict(win=int(win.sum()),tie=int((abs(diff)<=1e-9).sum()),
                    lower=int(below.sum()),both=int((win&below).sum()),
                    delta=float(np.median(diff)),risk=float(np.median(mdd[i]-mdd[j])),
                    cal=float(np.median(dc)) if np.isfinite(dc).all() else None)
            rows[k]=r
        robust={}
        for w in ['20','30','50','70']:
            idx=[keys.index(f'Q{phase}-{w}') for phase in [1,2,3]]
            j=keys.index('M'+w)
            robust[w]=dict(all_win=int((end[idx]>end[j]+1e-9).all(0).sum()),
                all_cal=int((cal[idx]>cal[j]+1e-9).all(0).sum()),
                consistent=all(rows[keys[i]]['pairs']['M'+w]['cal']>0 for i in idx))
        blocks[f'{cap}-{y}-{seg}']=dict(n=n,rows=rows,robust=robust)
with src.with_suffix('.summary.json').open('x') as out:
    json.dump(dict(config=c,segments=d['segments'],blocks=blocks),out,ensure_ascii=False,allow_nan=False,separators=(',',':'))
