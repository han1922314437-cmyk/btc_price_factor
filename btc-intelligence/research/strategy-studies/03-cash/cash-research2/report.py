import json,csv
data=list(csv.reader(open('summary.csv',encoding='utf-8-sig')))[1:]
open('report.html','w').write('''<!doctype html><html lang=zh><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>BTC 联合信号与现金管理</title>
<style>body{margin:4% auto;padding:0 4%;max-width:1040px;font:15px/1.7 system-ui;color:#263047}small,h2{color:#087963}h1{line-height:1.25}h2{font-size:19px;margin-top:32px}select{font:inherit;padding:6px;border:1px solid #ccc;background:white;border-radius:6px;margin:4px}section{overflow:auto}table{border-collapse:collapse;width:100%;white-space:nowrap;font-variant-numeric:tabular-nums}td,th{padding:7px;text-align:right;border-bottom:1px solid #eee}td:first-child,th:first-child{text-align:left}th{color:#667085;font-size:13px}tr.focus{background:#e4f7ef}p{max-width:850px}summary{cursor:pointer;margin:20px 0}</style>
<small>BTC 研究　 /　2016.03 — 2026.12　 /　10 万美元</small><h1>现金计息后，分两次加仓还有价值吗？</h1>
<p>常规三年回测中，固定多配 1.75 个百分点与分两次各加 2.5 个百分点，平均 BTC 仓位都约为 29.67%。分批方案在 94 个窗口中胜出 57 次，逐窗年化差的中位数为 +0.61 个百分点。固定比例按样本平均仓位事后匹配，仅供归因。</p>
<p>常规五年回测中，MVRV 进入历史最高的 10% 后撤掉加仓，年化中位数从 23.25% 降至 22.97%，最差回撤从 28.51% 缩小至 26.37%。样本仅涉及两轮底部，参数仍需前瞻验证。</p>
<label>持有期<select id=y><option value=1>一年</option><option selected value=3>三年</option><option value=5>五年</option></select></label> <label>现金与执行<select id=c></select></label> <label>对照组<select id=g><option>重点方案</option><option>加仓比例</option><option>复苏门槛</option><option>退出规则</option><option>所有设置</option></select></label>
<h2 id=head></h2><section><table><thead><tr><th>策略</th><th>年化中位</th><th>最差回撤</th><th>平均仓位</th><th>利息中位 $</th><th>回撤超30%</th><th>胜 / 平 / 负</th></tr></thead><tbody id=rows></tbody></table></section>
<p>胜平负与同情景原策略逐窗比较。利息为实际累计入账金额，不含利息再投资的后续损益。回撤按损失幅度列示。表格上方两段总结固定引用常规情景。</p>
<h2>如何复现</h2><p>每月初独立投入，1、3、5 年分别覆盖 118、94、70 个重叠窗口。底仓＋趋势策略按 20% 除以 30 天年化波动率，最多 50%，未站上 200 日均线时减半。月初或信号变化时调仓，偏差小于 1 个百分点跳过，首次建仓除外。前日信号次日收盘执行，单边 0.1% 加市场冲击，期末清仓。</p>
<p>加号前后分别为底部首次触发、其后首次至少 5 项达标时增加的仓位百分点，总目标上限 50%。底部沿用亏损供应 ≥ 50%、七日 SOPR &lt; 0.98 和 MVRV &lt; 0.8 的看板事件。每个窗口只做一轮。复苏门槛组仅改变第二笔的项数与连续天数，默认各加 1.5。看板深熊确认使用完整确认事件。缺项不算通过。</p>
<p>退出组在第二笔后撤销全部增量，保留底仓与趋势仓。数字为等待天数，加5代表各加2.5，其他退出方案各加1.5。高分位指超过或等于此前样本第 90 百分位，样本自 2016 年回放开始，至少 365 条。前15% 与前5% 为敏感性检查。</p>
<p>常规按现金有效年化 3% 每日复利，全年按365天，假定立即可用。仅模拟 Cash Plus，未计税费、基金净值波动和实际到账限制。赎回延迟从原执行日向后数工作日，仅跳周末，含首次买入，等待时计息，新指令替换旧指令。组合压力采用 1% 年化、买入延迟两个工作日、双倍交易成本、联合信号第七天执行。</p>
<p>数据来自本地 replay、bottom_history、recovery 快照。2018 和 2022 年底部主导资金回测，2023 年复苏读数含补录。早期事件单列于 events.csv，仅展示信号后币价表现。历史修订和多参数筛选可能高估效果。</p>
<script>const data='''+json.dumps(data,ensure_ascii=False)+'''
const [y,c,g,h,b]=['y','c','g','head','rows'].map(id=>document.getElementById(id))
for(let s of new Set(data.map(r=>r[0])))c.add(new Option(s==='常规'?'常规 · 3%':s,s))
function draw(){
let a=data.filter(r=>r[0]===c.value&&r[1]===y.value)
h.textContent=a[0][3]+' 个滚动窗口 · '+g.value
b.innerHTML=a.filter(r=>{let k=r[2];return k==='原策略'||[ ['固定加1.75','看板深熊确认','1.5+1.5','2.5+2.5','5+5','10+5','加5退出MVRV高分位'].includes(k),!/项|退出/.test(k),k.includes('项'),k.includes('退出')||['1.5+1.5','2.5+2.5'].includes(k),true][g.selectedIndex]}).map(r=>'<tr class="'+(r[2]==='加5退出MVRV高分位'?'focus':'')+'">'+[r[2],...[4,5,7].map(i=>(+r[i]).toFixed(2)+'%'),Math.round(r[8]).toLocaleString(),r[10],r[2]==='原策略'?'—':[r[13],r[14],r[3]-r[13]-r[14]].join(' / ')].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}
for(let s of [y,c,g])s.onchange=draw
draw()</script></html>''')
