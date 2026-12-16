"""Export only public v1 outcomes and monthly portfolio observations."""
import json
import numpy as np
import pandas as pd
from run_management import ROOT,P,DATES,IMPACT,RV,TREND,sha
dest=ROOT.parent/'public/research'
src=ROOT/'results/stress_v1.json'
assert sha(src)==json.loads((ROOT/'FREEZE_V1.json').read_text())['files']['results/stress_v1.json']
d=json.loads(src.read_text())
for key in ('history','annual'):
    for r in d[key]:
        c=r['capital']
        s=pd.Timestamp(r['case'])
        e=s+pd.DateOffset(years=5 if key=='history' else 1)
        timeline=DATES.get_indexer(pd.date_range(s,e,freq='MS'))
        cash=peak=1.
        units=0.
        points=[]
        for i,t in enumerate(timeline):
            if i:
                peak=max(peak,cash+units*P[timeline[i-1]:t].max())
            v=units*P[t]
            prev=units*P[t-1]
            w=min(.5,.2/RV[t])
            if r['rule']=='Swing' and not TREND[t]:
                w/=2
            w={'M20':.2,'M50':.5}.get(r['rule'],w)
            q=(cash+v)*w-v if abs(prev/(cash+prev)-w)>=.01 else 0.
            if t==timeline[-1]:
                q=-v
            fee=abs(q)*(.001+IMPACT[t]*np.sqrt(abs(q)*c))
            units+=(q-(fee if q>0 else 0))/P[t]
            cash-=q+(fee if q<0 else 0)
            nav=cash+units*P[t]
            peak=max(peak,nav)
            points.append([round(float(x),6) for x in (nav,nav/peak-1,units*c,units*P[t]/nav)])
        assert abs(nav-r['end'])<1e-7
        r['path']=points
with (dest/'strategy-v1.json').open('w') as f:
    json.dump({k:d[k] for k in ['history','annual','stress','models']},f,separators=(',',':'))
# Publish allowlisted narrative only. Strip local artifact links from downloads.
import re
for topic in ['ENTRY','MANAGEMENT','COMBINATION','TIMING','CALENDAR','EXECUTION','SIGNAL','STRESS','RESEARCH_SUMMARY']:
    name=topic+('_V1.md' if topic=='RESEARCH_SUMMARY' else '_FINDINGS.md')
    text=(ROOT/name).read_text()
    (dest/name).write_text(re.sub(r'\[([^\]]+)\]\((?!https?://)[^)]+\)',r'\1',text))
