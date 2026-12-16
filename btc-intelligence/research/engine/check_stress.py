"""Read-only v1 data integrity, timing and accounting checks."""
from pathlib import Path
import hashlib,json
import pandas as pd
import numpy as np
root=Path(__file__).resolve().parents[1]
def digest(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()
d=json.loads((root/'results/stress_v1.json').read_text())
for key,value in d['hashes'].items():
    p=next(x/key for x in [root,root/'engine',root/'results',root/'data',root.parent/'public/data/series'] if (x/key).is_file())
    assert digest(p)==value,key
manifest=root/'FREEZE_V1.json'
if manifest.exists():
    for name,h in json.loads(manifest.read_text())['files'].items():
        assert digest(root/name)==h,name
s,h,a,f,m=[pd.DataFrame(d[k]) for k in ['stress','history','annual','folds','models']]
assert list(map(len,[s,h,a,f,m]))==[216,840,1416,18,48]
for z in [h,s,a]:
    assert not z.duplicated(['case','capital','rule']).any()
    assert ((z.mdd>=z.loss)&(z.loss>=0)&(z.mdd<=1)&(z.end>0)&(z.fees>0)).all()
for r in f.itertuples():
    cut=pd.Timestamp(r.year,1,1)
    b=a[a.capital==r.capital]
    train=b[pd.to_datetime(b.case)+pd.DateOffset(years=1)<cut]
    scores=train[(train.end>=1.1)&(train.mdd<=.30)].rule.value_counts()
    assert all(v==scores.get(k,0) for k,v in r.score.items())
    assert r.pick==max(['M20','M50','Vol','Swing'],key=r.score.get)
    x=b[(b.case==str(cut.date()))&(b.rule==r.pick)].iloc[0]
    assert abs(r.gain+1-x.end)<1e-10 and r.passed==(x.end>=1.1 and x.mdd<=.30)
for r in s.itertuples():
    if r.case=='static0':
        assert r.recovery==-1 and abs(r.end+r.fees/r.capital-1)<1e-10
    if r.case.startswith('day1_'):
        drop=float(r.case.split('_')[1][4:])/100
        # Immediate jump, then flat. No capital gain other than day-one loss.
        if r.rule in ('M20','M50'):
            w=float(r.rule[1:])/100
            data=pd.read_csv(root/'data/coinbase_btcusd_daily.csv',index_col=0)
            rv=pd.Series(dict(json.loads((root.parent/'public/data/series/rv_30d.json').read_text())['points']))
            volume=(data.close*data.btc_volume).rolling(30).median().shift()
            impact=(rv.shift()/100/np.sqrt(365)/np.sqrt(volume)).loc[:'2026-12-13'].tail(365).median()
            size=w*(1-.001-impact*np.sqrt(w*r.capital))
            assert abs(r.end+r.fees/r.capital+drop*size-1)<1e-8
assert np.allclose(m.hit*512,np.rint(m.hit*512))
assert (m.hit+m.breach<=1).all()
print('v1 OK')
