import csv,json
def read(n):return list(csv.DictReader(open(n+'.csv',encoding='utf-8-sig')))
s=read('summary')
assert len(s)==390
def table(y,c,d,e):
 rows=[r for r in s if list(r.values())[:4]==list(map(str,[y,c,d,e]))]
 assert len(rows)==26
 def val(k):return f'{float(r[k]):.2f}%'
 txt=''
 for r in rows:
  txt+='<tr><td>'+r['名称']+'</td>'+''.join('<td>'+val(k)+'</td>' for k in ['年化中位','回撤中位','最差回撤','平均仓位','未入场率','亏损率'])+'<td>'+f"{float(r['配对年化差中位']):+.2f}"+'</td></tr>'
 return '<h3>'+str(y)+' 年 · '+rows[0]['窗口']+' 个滚动窗口</h3><div><table><thead><tr>'+''.join('<th>'+v+'</th>' for v in ['策略','年化中位','回撤中位','最差回撤','平均仓位','未建仓率','期末亏损率','较原策略¹'])+'</tr></thead><tbody>'+txt+'</tbody></table></div>'
h='''<!doctype html><html lang="zh"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>BTC 联合信号策略研究</title>
<style>body{font:15px/1.8 Arial,"PingFang SC",sans-serif;color:#202935;max-width:1080px;width:92%;margin:40px auto 90px}header{color:#995101;letter-spacing:2px}h1{line-height:1.35}h2{margin:36px 0 12px;border-top:1px solid #ddd;padding-top:19px}div{overflow:auto}table{font-size:14px;border-collapse:collapse;width:100%;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{text-align:right;padding:9px;border-bottom:1px solid #eee}th{color:#657080}td:first-child,th:first-child{text-align:left;position:sticky;left:0;background:white}tbody tr:nth-child(9) td{background:#fff4e4}tbody tr:hover td{background:#eff7fb}select{font:inherit;padding:6px;border-radius:6px;margin:4px;border:1px solid #ddd;background:white}small{color:#526073}b{color:#893f00}p{max-width:950px}article{border-left:3px solid #f7931a;padding:2px 16px;background:#fffbf5}summary{cursor:pointer;font-weight:bold}</style>
<header>BTC / 策略研究　2016.03 — 2026.12</header><h1>底部和复苏信号能改善建仓时机吗？</h1>
<article>保留原策略。将联合指标作为实验对照，暂不引入强制七天等待规则。回测期内只有两轮底部，多次滚动起投并没有增加独立熊市数量。</article>
<h2>三年持有期的三个判断</h2>
<p><b>比原策略好一些。</b> 从原有底仓＋趋势出发，底部出现时提高目标仓位 1.5 个百分点，深熊复苏确认再提高 1.5 个百分点。94 个窗口中 65 胜、25 平、4 负。仅经历 2018 年底部的 33 个窗口中 31 胜，仅经历 2022 年底部的 36 个窗口中 34 胜。两轮都未遇到的 25 个窗口没有变化。</p>
<p><b>增加仓位解释了部分收益。</b> 七天版平均持仓 29.03%，固定提高 1 个百分点的方案为 29.02%。与后者配对，七天版 46 胜、48 负，年化差中位数 −0.02 个百分点。固定加仓对照在初测后选定，仅用于解释仓位差异。</p>
<p><b>七天等待没有改善历史收益。</b> 统一采用底部首次触发日，仅替换第二笔加仓的时间。七天版对首次达标版 0 胜、28 平、66 负，年化差中位数 −0.21 个百分点，最差回撤均为 27.59%。首次达标版对固定加 1 个百分点为 55 胜、39 负。此处等待还包含观察前提、冷却和重启限制，不能把差异全部归因于七天。</p>
<h2>切换期限和压力情景</h2><select id="y" aria-label="持有期"><option value="3">3 年</option><option value="1">1 年</option><option value="5">5 年</option></select><select id="sc" aria-label="情景"><option>次日执行</option><option>双倍交易成本</option><option>信号后第 7 天执行</option><option>信号后第 14 天执行</option><option>过滤确认周含补录的事件</option></select>
<section id="results"></section><small>¹ 单位为百分点。先算每个相同起点的年化收益差，再取中位数。回撤为从净值高点到低点的损失幅度，越小越好。未建仓的现金账户收益为零，保留在全部统计中。</small>
<h2>风险与可执行性</h2>
<p>三年期 30/30/40 分批买入有 25 个窗口未建仓，最差回撤 62.43%。12 月定投年化中位数 35.27%，最差回撤 83.80%。20/35/50/40 事件加仓在 94 个窗口里有 77 个跑赢原策略，但最差回撤达到 37.59%，超过 30% 警戒线。若过滤确认周含补录的事件，该策略年化中位数降到 17.52%，低于原策略 17.96%。</p>
<p>七天版在双倍成本、信号延迟至第 7 天、第 14 天执行时，相对原策略三年配对年化差中位数分别为 +0.88、+0.94、+1.15 个百分点。延迟试验只改变信号执行日，未复原当时的数据发布时间。回看历史不能证明实盘可获得同样结果。</p>
<h2>规则与复核</h2>
<p>每月 1 日以 10 万美元独立开始，1、3、5 年期分别 118、94、70 个窗口，最晚 2026-12-01 收盘清仓。BTC 收盘、前日波动率、趋势和成交冲击取 replay.json，信号取本地 bottom_history.json、recovery.json。UTC 日期对齐，数据交集从 2016-02-29 至 2026-12-13。最后十二天的新行情不改变完整月初窗口。信号于次日收盘执行，现金零息，单边 0.1% 加项目成交冲击，成本双倍同时放大两项。未计税。</p>
<p>底部采用看板事件去重，亏损供应至少 50%、SOPR 七日均值低于 0.98、MVRV 低于 0.8。深熊确认要求近 180 天曾低于实现价格，回调确认要求近 90 天曾比滚动 90 日高点低至少 20%。均需至少 5/8 连续 7 天、间隔超过 30 天并重新满足观察前提。仅取非缺项确认。2016 年 3 月以来窗口覆盖 2 次底部、4 次深熊确认、20 次回调确认，深熊确认与回调确认有重合。</p>
<p>底部后首个 5/8 达标日为 2019-03-17 和 2023-01-13，深熊确认分别为 2019-04-07 和 2023-01-26。2022 年 7 月的早期迹象不倒算。使用截至当前修订的历史而非过去各日实际已发布版本。交集中有 968 天至少一项复苏指标使用了后续补录的历史值。过滤情景排除确认日及此前六天含补录的确认，首次达标也过滤当日补录，未从头重建所有因子及冷却状态。缺测不补值，2022-07-18 和 2026-12-13 有缺项。</p>
<details open><summary>策略定义与研究边界</summary>
<p>原策略每月按 20% ÷ 前日年化波动率确定基础仓位，上限 50%，未站上 200 日均线减半。加仓版延续 50% 上限、1 个百分点调仓容差，月初或增量变化时调整。每个窗口从零开始处理前一日及以后的信号，不继承窗口前仓位。增量一经释放即保留至期末。</p>
<p>旧联合采用窗口内首次三项同时达标及之后首次单日 5/8。七天版与同底部单日版均先取看板底部事件，再分别等待深熊确认和首次 5/8。固定等 30 天方案以底部后 30 日代替复苏。复苏后才加 3 个百分点需先出现底部。回调确认加 3 个百分点仅需一次回调确认。</p>
<p>三种单信号买入均为首次事件一次投入全部本金。30/30/40 依次投入底部、之后首次达标、深熊确认，若后两者同日则合并。增强定投按月初前一天的底部三项达标、MVRV 低于 0.8、低于 1、其他情况，依次买 5、3、2、1 份，每份为本金的 1/12，用完即止。36 月定投在短期窗口中剩余资金留现金。</p>
<p>事件加仓以 20% 为常态，底部、深熊确认、回调确认分别改为 35%、50%、40%，保持 90 自然日后回到常态，新事件覆盖旧事件，同日优先深熊。仅底部、仅深熊、仅回调为单独启用该事件的对照。自然年首季方案和月调固定仓位为探索性对照。所有规则均为研究假设。时间窗口重叠，规则及补充对照已接触历史，未构成独立样本外检验。</p>
<p>逐窗口文件的最长低于本金天数从首次买入起逐日计，直到净值回到本金或窗口结束，未回本的持续期受截尾。买入均价为累计现金买入额除以累计净获得 BTC，不扣除已卖出的数量。胜率为全部起点中严格胜出的比例。报告为历史模拟，未改变看板。</p></details>
<script>const tables=TABLES;function show(){document.querySelector('#results').innerHTML=tables[document.querySelector('#y').value][document.querySelector('#sc').selectedIndex]}document.querySelectorAll('select').forEach(el=>el.onchange=show);show()</script></html>'''
print(sum(int(r['回调确认']) for r in read('events')))
h=h.replace('最后十二天的新行情不改变完整月初窗口','12 月 1 日之后的行情未纳入已满期窗口').replace('20 次回调确认',str(sum(int(r['回调确认']) for r in read('events')))+' 次回调确认')
open('report.html','w').write(h.replace('TABLES',json.dumps({y:[table(y,*args) for args in [(1,1,0),(2,1,0),(1,7,0),(1,14,0),(1,1,1)]] for y in (1,3,5)},ensure_ascii=False)))
