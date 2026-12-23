import csv
from pathlib import Path
rs=list(csv.DictReader(open('results.csv')))
assert len(rs)==960
def block(y,apr,c):
 return {x['rule']:x for x in rs if (int(x['years']),int(x['apr']),int(x['cost']))==(y,apr,c)}
a=block(5,3,1); d=block(5,0,2)
for k in ['1_0_0_50_0.9','1_0_0_50_0.925','3_1_1_50_1','6_1_1_50_1','3_1_1_100_1']:
 print(k,*[a[k][j]for j in ['early','late','hit28','worstUnder','win','payoff']],d[k]['hit'])
print('All full',len([k for k in a if k.startswith(('3_1_1','6_1_1')) and float(a[k]['pairedCost'])<0 and float(a[k]['sharpe'])>=float(a['1_0_0_50_1']['sharpe']) and float(d[k]['dd'])<=.28 and float(a[k]['pairedUnder'])<0 and float(a[k]['pairedRepair'])<0]))
with open('对比.csv','w',encoding='utf-8-sig') as f:
 w=csv.writer(f)
 w.writerow('建仓月数 亏损阶梯 持仓成本过滤 退出均线 仓位系数 年化% 最差回撤% 本金最大亏损% 夏普 索提诺 卡玛 卖出盈利率% 盈亏比 买入成本相对G2变化% 买得更低窗口数 平均BTC仓位% 最长本金浮亏天数 谷底修复天数 未修复窗口数 1年达标数共118 3年达标数共94 5年达标数共70 5年压力最差回撤% 5年压力达标数共70'.split())
 for k,x in a.items():
  ramp,l,g,ma,scale=k.split('_')
  v=lambda s:round(float(x[s]),3)
  p=lambda s:round(float(x[s])*100,2)
  w.writerow([ramp,['关','开'][int(l)],['关','开'][int(g)],ma,scale,p('annual'),p('dd'),p('loss'),v('sharpe'),v('sortino'),v('calmar'),p('win'),v('payoff'),p('pairedCost'),x['cheap'],p('ex'),x['maxUnder'],x['daysAfterLow'],x['unrecovered'],*[block(y,3,1)[k]['hit28']for y in (1,3,5)],round(100*float(d[k]['dd']),2),d[k]['hit28']])
