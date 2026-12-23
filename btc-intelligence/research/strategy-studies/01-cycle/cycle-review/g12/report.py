import csv
def read(n):return list(csv.DictReader(open(n+'.csv',encoding='utf-8-sig')))
def p(v):return f'{float(v):.2%}' if v else '—'
def table(cols,rows):
 return '<table><thead><tr>'+''.join('<th>'+k+'</th>' for k in cols.split())+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+str(v)+'</td>' for v in row)+'</tr>' for row in rows)+'</tbody></table>'
a=read('results')
s='''<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>三层配置研究</title><style>body{font:15px/1.8 system-ui;color:#182437;max-width:1100px;margin:5% auto;padding:0 16px}table{display:block;overflow:auto;border-collapse:collapse}td,th{white-space:nowrap;border-bottom:1px solid #eee;text-align:right;padding:6px 11px}td:first-child,th:first-child{text-align:left}th{background:#fff5e8}h2{margin-top:38px}summary{cursor:pointer}p{max-width:860px}</style><small>BTC 研究　/　独立实验　·　2016-03 至 2026-12</small><h1>日常持有、回调增强与极端周期</h1>
<p>三年期内，日常策略加 15% 回调仓提高了收益中位数，但也扩大了亏损。完整 G12 去掉回调仓后年化更高、回撤更浅。没有足够证据把回调加仓作为默认动作。</p>
<h2>执行规则</h2><p>日常层保持 20% 底仓，前收盘高于 MA200 时再配 20%。机会层要求仍高于 MA200 且相对近 90 日最高收盘回撤达阈值，增加 15 个百分点，回到滚动高点或失守均线撤销。上斜版本还要求 MA200 高于 30 天前。持续上涨版本在连续站上 MA200 满 90 天后启用同一笔额度。等上穿版本要求触发后再上穿 MA50。</p>
<p>G12 使用 20% 回调阈值。底部同日两项、三项分别将周期仓提高至 10%、20%，低于或等于当日极端压力价时提高至 35%。复苏页任一确认事件独立增加 10 个百分点。MVRV 前四年分位达到 90% 后，价格在 MA200 下方时清除周期与复苏仓，随后可重新触发。阶段变化或月初调整，初次后偏差不足 1 个百分点跳过。上限限制目标，持仓随价格漂移。压力价按当日实现价格 × 0.63 与已完成 200 周均线取低，样本内没有触发。</p>
<p>原底仓系列沿用波动预算与趋势仓及 50% 上限。回调阈值 15%，增量 5 个百分点，周期与复苏增量缩至 G12 的四分之一。此组在观察第一轮结果后追加，属于探索性结果。波动控制 1、2、3 分别对应日常、机会、完整组合，目标上限为 20% 除以前日年化波动率。</p>
<h2>各期限对照</h2><p>10 万美元现金，每月 1 日独立启动，前日信号次日收盘执行。使用仓库回放存档至 2026-12-13，最晚完整窗口在 12 月 1 日清仓。默认现金零息，单边 0.1% 加成交冲击。年化、夏普、仓位按窗口中位数，回撤与本金亏损取最差值，胜基准为期末资产严格超过底仓＋趋势仓的窗口比例。</p>'''
for n in ['3','1','2','5','8']:
 q=[x for x in a if x['years']==n]
 s+='<details '+('open' if n=='3' else '')+'><summary>'+n+' 年 · '+q[0]['n']+' 个窗口</summary>'+table('策略 年化 最深回撤 最大本金亏损 夏普 日均仓位 胜基准',[[x['name'],p(x['cagr']),p(-float(x['dd'])),p(x['loss']),round(float(x['sharpe']),2),p(x['exposure']),p(x['winSwing'])] for x in q[50:]+q[:50]])+'</details>'
s+='<h2>牛市高点当天开始 · 一年内本金最大亏损</h2><p>事后选择各年最高收盘日，仅作压力测试。</p>'+table('策略 2017-12-16 2021-11-08 2025-10-06',[[k]+[p(x['loss']) for x in read('peaks') if x['id']==k] for k in ['B1','Swing','Cash1','日常','回调15','G12','原底仓加两层']])
s+='<h2>现金收益与延迟</h2><p>假设所有闲置现金按年化 3% 每日复利。买单延后周一至周五计数，不扣节假日，金额取原订单与届时目标缺口较低者，新检查覆盖旧指令。未模拟实际基金收益、税费与真实到账时间。</p>'+table('策略 延迟工作日 三年年化 最深回撤',[[x['id'],x['lag'],p(x['cagr']),p(-float(x['dd']))] for x in read('delay')])
s+='<p>历史链上数据存在修订，2022-07-18 亏损供应缺失，缺项不推定底部。未还原每个历史发布日期。滚动窗口高度重叠，不能将其当作独立样本。未完成前瞻样本外验证。所有结果仅用于策略研究。</p>'
open('report.html','w').write(s)
