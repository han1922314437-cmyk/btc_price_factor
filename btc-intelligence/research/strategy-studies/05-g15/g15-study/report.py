import pandas as p,numpy as np
d=p.read_csv('windows.csv')
d.loc[d.scenario=="double","trades"]=np.nan
d=d[~(d.scenario.str.startswith("lag")& (d.start=="2016-03-01"))].copy()
d["beat"]=d.CAGR>d.scenario.map({"zero":0,"one":.01,"two":.02}).fillna(.03)+1e-10
b=d[d.scenario=='base'].copy()
m=d[d.start.str.endswith('-01')].copy()
t=m[m.scenario=='base'].copy()
assert not d.duplicated(['start','months','mode','scenario']).any()
def report(data,keys,file):
 g=data.groupby(keys+['mode'])
 r=g.agg(n=('CAGR','size'),annual=('CAGR','median'),positive=('CAGR',lambda x:(x>0).mean()),beatCash=("beat","mean"),worstDD=('DD','max'),principalLoss=('loss','max'),sharpe=('Sharpe','median'),sortino=('Sortino','median'),calmar=('Calmar','median'),underwaterDays=('duration','median'),buyDiscount=('entryDiscount','median'),exposure=('exposure','mean'),win=('win','median'),profitShare=('profitShare','median'),fees=('fees','median'),orders=('trades','median'))
 r.round(6).to_csv(file+'.csv',encoding='utf-8-sig')
 return r
r=report(b,['months'],'daily')
q=report(t,['months'],'monthly')
report(b[b.stage!='预热不足'],['months','stage'],'stage')
report(m,['months','scenario'],'stress')
indexes=[]
for n,v in t[t['mode']=='G13'].groupby('months'):
 end=''
 for x in v.itertuples():
  if x.start>=end:indexes.append((n,x.start));end=x.endDate
report(t.merge(p.DataFrame(indexes,columns=['months','start'])),['months'],'independent')
print((r.annual.unstack()*100).round(2).to_string());print((r.worstDD.unstack()*100).round(2).to_string());print(q.loc[12,['annual','sharpe','worstDD','principalLoss']])
mm=p.read_csv('matched.csv')
print(mm.expGap.abs().max())
mm.groupby(['months','mode']).agg(gap=('expGap',lambda x:x.abs().max()),diff=('CAGRdiff','median'),dd=('DDdiff','median'),win=('CAGRdiff',lambda x:(x>0).mean())).to_csv('equal.csv')
v=m[(m.scenario.str.startswith('size')|m.scenario.eq('base')) & m['mode'].isin(['G13','A','F','G'])].copy()
v['rule']=v['mode']+'-'+v.scenario
walk=[]
for n,sub in v.groupby('months'):
 for start,cur in sub.groupby('start'):
  history=sub[sub.endDate<start]
  if history.start.nunique()<12:continue
  eligible=history.groupby('rule').agg(s=('Sharpe','median'),dd=('DD','max'),loss=('loss','max'))
  best=eligible[(eligible.dd<=.28)&(eligible.loss<=.20)].s.sort_values(ascending=False)
  pick=best.index[0] if len(best) else 'G13-base'
  assert history.endDate.max()<start
  for label,rule in [('滚动',pick),('固定','G13-base'),('F20','F-base')]:
   rec=cur[cur.rule==rule].iloc[0].to_dict()
   rec.update(mode=label,trainEnd=history.endDate.max());walk.append(rec)
w=p.DataFrame(walk);w.to_csv('walkDetail.csv',index=False)
print(report(w,['months'],'walk')[['n','annual','worstDD']])
print(r.loc[(slice(None),'F'),['n','principalLoss','sharpe','exposure']])
u=b.pivot(index=['months','start'],columns='mode',values='CAGR')
print((u.F-u.G13).groupby(level=0).agg(['median',lambda x:(x>0).mean()]))
