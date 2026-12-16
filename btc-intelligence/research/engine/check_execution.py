"""Verify first crossings with sequential OHLC paths and prior paired results."""
from pathlib import Path
import json,hashlib
import pandas as pd
import numpy as np
root=Path(__file__).resolve().parents[1]
d=json.loads((root/'results/execution_E047_E050.json').read_text())
for key,hashval in d['hashes'].items():
    path=next(p/key for p in [root,root/'data',root/'data/local_raw',root/'engine',root/'results'] if (p/key).exists())
    assert hashlib.sha256(path.read_bytes()).hexdigest()==hashval
h=pd.read_csv(root/'data/local_raw/coinbase_btcusd_hourly.csv',index_col=0,parse_dates=True)
h.index=h.index.tz_convert(None)
p=pd.read_csv(root/'data/coinbase_btcusd_daily.csv',index_col=0,parse_dates=True).close
def first(start,mode):
    peak=p[start]
    stop=start+pd.DateOffset(years=1)
    for t,l,u,o,c,v in h.loc[start+pd.Timedelta(days=1):stop+pd.Timedelta(hours=22)].itertuples(name=None):
        if mode=='daily':
            if t.hour!=23:
                continue
            path=[p[t.normalize()]]
        else:
            path=[o,l,u,c] if mode=='certain' else [o,u,l,c]
        for x in path:
            peak=max(peak,x)
            if x<=.8*peak:
                at=t+pd.Timedelta(hours=1)
                return [str(at),h.at[at,'open']]
assert len(d['signals'])==118
for row in d['signals']:
    for mode in ('daily','certain','possible'):
        assert first(pd.Timestamp(row['start']),mode)==row[mode]
assert len(d['grid'])==192 and len(d['blocks'])==48
z=pd.read_csv(root/'results/calendar_20261216T030452412963Z.csv.gz')
z=z[(z.years==5)&(z.cash=='zero')&z.start.str.endswith('-01')]
for r in d['blocks']:
    c=r['capital']
    a=z[z.capital==c].pivot(index='start',columns='rule',values=['end','mdd'])
    x=a['end']*c
    if r['metric']=='joint':
        x=((x>=c+500000)&(a['mdd']<=.3)).astype(int)
    y=x[r['rule']]-x[{'M22.5':'M20','Q1-50':'M50'}[r['rule']]]
    np.testing.assert_allclose(y.values[::60],r['sparse'],atol=.001)
    assert abs((y.mean() if r['metric']=='joint' else y.median())-r['estimate'])<.001
print('354 first crossings, 48 paired summaries OK')
