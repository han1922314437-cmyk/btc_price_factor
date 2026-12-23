import csv
def read(n):return list(csv.DictReader(open(n+'.csv',encoding='utf-8-sig')))
a=read('results')
def p(v):return f'{float(v):.2%}' if v else '—'
def table(h,rows):return '<div><table><tr>'+''.join('<th>'+t+'</th>' for t in h.split())+'</tr>'+''.join('<tr>'+''.join('<td>'+str(v)+'</td>' for v in r)+'</tr>' for r in rows)+'</table></div>'
s="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>G13 回测</title><style>body{max-width:1120px;margin:4% auto;padding:0 18px;font:15px/1.85 system-ui;color:#192335}div{overflow:auto}table{border-collapse:collapse;width:100%}th,td{padding:7px;white-space:nowrap;text-align:right;border-bottom:1px solid #eee}th{background:#fff4e5}td:first-child{text-align:left}summary{cursor:pointer;font-weight:bold;padding:12px}p{max-width:880px}</style><h1>G13 · 三层仓位能否共用一个风险预算？</h1>
<p>完整组合未达到三年年化中位数 25%、最深回撤不超过 30% 的双目标。底部增强的风险调整表现更值得跟踪。追加的 90 天复苏仓方案仅作探索。</p>
<h2>复现口径</h2><p>使用仓库 2016-02-29 至 2026-12-13 回放数据。10 万美元现金，从 2016 年 3 月起按月初滚动，前收盘信号、次日收盘成交，月初及预算使用比例变化时调仓，首次以外偏差不足 1 个百分点跳过。按原引擎扣单边 0.1% 及成交冲击，期末清仓。窗口高度重叠，历史链上读数可能经过修订，未复原发布时间，非前瞻检验。</p>
<p>可用 BTC 仓位上限取 50% 与 20% 除以前日 30 日年化波动率中的较小值。日常使用其中 80%（高于 MA200）或 50%（其余）。满足条件时以下比例相加，上限 100% 的可用额度。</p>
<p>机会层在 MA200 之上相对 90 日高点回落至少 15%，从符合条件以来的最低收盘反弹至少 5% 后多使用 10% 额度，失守均线或重回滚动高点时撤销。底部同日两项、三项分别将增强提高至 15%、30% 额度，极端压力价对应 50%，样本未触发。复苏页任一正式确认额外启用 20% 额度。MVRV 过去四年分位达到 90% 后，当价格不高于 MA200 时清除底部和复苏增强，当日新触发可重新开启。</p>
<p>复苏 30、90、180 为关闭回调、保留底部且将复苏增强限制在确认后指定自然日数的追加实验，再确认重新计时。固定 10 和 15 为日常额外固定使用风险额度的比例，无周期信号。回撤减半在前日净值较历史峰值回撤至少 20% 时将目标减半。G12 沿用上轮规则。B1 为立即满仓，D12 为 12 月定投，Swing 为原底仓＋趋势仓，Cash1 为原底部＋复苏加仓。</p>
<h2>按期限查看</h2><p>收益、夏普、仓位及费用为窗口中位数，回撤与本金亏损取最差值。早期仅取 2022 年前结束的窗口，后期只取 2022 年起开始的窗口，均为历史复核。</p>"""
for n in '31258':
 q=[x for x in a if x['term']==n]
 s+='<details '+('open' if n=='3' else '')+'><summary>'+n+' 年 · '+q[0]['n']+' 个窗口</summary>'+table('策略 年化 最深回撤 本金亏损 夏普 日均仓位 费用USD 早期年化 后期年化',[[x['id'],p(x['cagr']),p(-float(x['dd'])),p(x['loss']),round(float(x['sharpe']),3),p(x['exposure']),round(float(x['fee'])),p(x['early']),p(x['late'])] for x in q])+'</details>'
s+='<h2>三年期现金与交易费用压力测试</h2><p>现金假设为固定年化每日复利，无赎回延迟，未模拟真实基金净值。双倍费同时放大手续费与冲击。</p>'
for apr in ['0','0.01','0.02','0.03']:
 s+='<details><summary>现金 '+p(apr)+'</summary>'+table('策略 成本倍数 年化 最深回撤',[[x['id'],x['cost'],p(x['cagr']),p(-float(x['dd']))] for x in read('stress') if x['apr']==apr])+'</details>'
s+='<h2>事后选取年度最高收盘日入场 · 365 天最大本金亏损</h2>'+table('策略 2017-12-16 2021-11-08 2025-10-06',[[r['id']]+[p(x['loss']) for x in read('peaks') if x['id']==r['id']] for r in q])
open('report.html','w').write(s)
