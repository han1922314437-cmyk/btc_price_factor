"""Summaries and descriptive paired comparisons for all historical windows."""
import json
from pathlib import Path
import sys
import numpy as np
import pandas as pd
from run_combinations import CFG, SEG, RULES, MAIN, CORE, REBAL, FRONT, code, sha, IDX

src=Path(sys.argv[1])
d=json.loads(src.read_text())
csv=src.with_suffix('.csv.gz')
assert sha(csv)==d['hashes'][csv.name]
assert sha(Path(__file__).with_name('run_combinations.py'))==d['hashes']['run_combinations.py']
f=pd.read_csv(csv)
groups={'030':['Switch','Once','Loss','M50'],'031':['Guard','Base','FullGuard','B1'],
        '032':FRONT,'033':[k+str(w) for w in [30,50,70] for k in 'WMQH'],
        '034':[code(w,b,c) for w in [30,50,70] for c in [1,.5,2] for b in [1,3,5,10]],
        '035':list(CORE),'036':MAIN}
ref={'Switch':['Loss','Once','M50'],'Once':['Loss'],'Guard':['Base'],'FullGuard':['B1']}
for k,(w,b,c) in REBAL.items():
    if k not in ref:
        ref[k]=[code(w,1,c),'H'+str(w)]
for k,(a,s) in CORE.items():
    ref[k]=['H'+str(a+s),'C0-'+str(a+s),'C30-30']
result=dict(groups=groups,segments=SEG,config=CFG,blocks={},source=src.name)
for (cap,y),g in f.groupby(['capital','years']):
    starts=sorted(g.start.unique())
    z=g.set_index(['rule','start']).loc[pd.MultiIndex.from_product([RULES,starts])]
    stop=z.stop.values[:len(starts)]
    masks={'all':np.ones(len(starts),bool),'disjoint':np.arange(len(starts))%(12*y)==0}
    masks.update({k:(np.array(starts)>=lo)&(stop<=hi) for k,(lo,hi) in SEG.items()})
    for seg,mask in masks.items():
        n=int(mask.sum())
        if not n:
            continue
        dates=np.array(starts)[mask]
        v={k:z[k].to_numpy(dtype=float).reshape(len(RULES),-1)[:,mask] for k in z.columns if k!='stop'}
        rows={}
        end=v['end']
        risk=v['mdd']
        for idx,k in enumerate(RULES):
            r={col:round(float(np.median(x[idx])),8) for col,x in v.items()
               if col not in ['capital','years','calmar','armed','exited','open_days','recovered']}
            r.update(protected=int(v['armed'][idx].sum()),sold=int(v['exited'][idx].sum()),
                     unresolved=int((v['open_days'][idx]>0).sum()),longest=int(v['recovered'][idx].max()),
                     max_open=int(v['open_days'][idx].max()),p5=float(np.percentile(end[idx],5)),
                     worst=float(risk[idx].max()),worst_start=dates[risk[idx].argmax()],
                     low=float(end[idx].min()),low_start=dates[end[idx].argmin()],pairs={})
            if k in MAIN:
                profit=(end[idx][:,None]-1)*cap>=np.array(CFG['profit'])
                r['profit']=profit.sum(0).tolist()
                for key in ('loss','mdd'):
                    ok=v[key][idx][:,None]<=np.array(CFG['budget'])/100
                    r[key+'joint']=(profit.astype(int).T@ok.astype(int)).tolist()
                    r[key+'breach']=(~ok).sum(0).tolist()
            for other in dict.fromkeys(ref.get(k,['B1'])):
                if other==k:
                    continue
                j=IDX[other]
                delta=end[idx]-end[j]
                cal=v['calmar'][idx]-v['calmar'][j]
                cal=cal[np.isfinite(cal)]
                r['pairs'][other]=dict(win=int((delta>1e-9).sum()),tie=int((abs(delta)<=1e-9).sum()),
                    lower=int((risk[idx]<risk[j]-1e-9).sum()),cal=float(np.median(cal)) if len(cal) else None,
                    cal_n=len(cal),**{field:float(np.median(v[field][idx]-v[field][j]))
                    for field in ['end','giveback','mdd','weight','fee','impact']})
            rows[k]=r
        for k in FRONT:
            r=rows[k]
            r['front']=not any(rows[h]['end']>=r['end'] and rows[h]['mdd']<=r['mdd'] and
                                (rows[h]['end']>r['end'] or rows[h]['mdd']<r['mdd']) for h in FRONT)
        result['blocks'][f'{cap}-{y}-{seg}']=dict(n=n,rows=rows)
out=src.with_suffix('.summary.json')
with out.open('x') as file:
    json.dump(result,file,allow_nan=False,ensure_ascii=False,separators=(',',':'))
print(out,len(result['blocks']))
