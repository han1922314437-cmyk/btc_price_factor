import csv,json
from pathlib import Path
rows=list(csv.DictReader(open('eight.csv')))
labels='立即满仓 回撤10%满仓 回撤20%满仓 回撤30%满仓 回撤40%满仓 回撤50%满仓 回撤60%满仓 回撤70%满仓 3月定投 6月定投 12月定投 24月定投 36月定投 每跌10点等额加仓 回撤递增加仓 30%底仓＋深跌阶梯 底仓＋每跌10点 底仓＋每跌5点 本金每亏5%加仓 本金每亏10%加仓 底仓＋定投＋回撤'.split()+['固定%d%%月调'%n for n in range(10,100,10)]+' 固定50%季调 亏损加仓转20%月调 动态波动率 底仓＋趋势仓 止盈退出 再跌20%买回 上穿50日线买回 第一代G G2·2.5 G2·3.125 G2·3.75 G2·5 底部＋复苏 高估立即退出 高估后趋势退出D'.split()
assert len(labels)==45
for i,r in enumerate(rows):
 j=i%45
 r['name']=labels[j]
 r['group']=next(v for n,v in [(8,'一次买入'),(21,'定投与加仓'),(34,'持仓管理'),(37,'止盈再入场'),(42,'周期增强研究'),(45,'联合实验室')] if j<n)
cols='name group hit annual sharpe sortino calmar win payoff sales buy vsDCA ex fees dd loss maxUnder daysAfterLow unrecovered worstUnder early late winN payoffN vsDCAN'.split()
names='策略 类别 联合达标 年化 夏普 索提诺 卡玛 卖出盈利率 盈亏比 卖出笔数 买入均价 相对日定投 平均仓位 费用美元 最差回撤 最大本金损失 最长浮亏天数 谷底修复天数 未修复数 最坏浮亏天数 早期达标 后期达标 盈利率样本 盈亏比样本 买入样本'.split()
assert len(cols)==len(names)
page="""<!doctype html><html lang=zh><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>BTC 策略八维比较</title>
<style>body{margin:3% auto;width:94%;font:15px/1.65 system-ui;color:#182234}p{color:#51647a}select{font:inherit;padding:5px;margin:0 10px 10px 0}div{overflow:auto;max-height:64vh}table{border-spacing:0;white-space:nowrap;width:100%;font-variant-numeric:tabular-nums}td,th{padding:8px 12px;text-align:right;border-bottom:1px solid #e6ecf0}th{position:sticky;top:0;background:#ecf2fa;cursor:pointer;z-index:1}td:first-child,th:first-child{position:sticky;left:0;text-align:left;background:#f4f7fa}th:first-child{z-index:2}tr:hover td{background:#e3f5ee}</style>
<h1>BTC 策略八维比较</h1><p>100 万美元 · 2016-03 至 2026-12 · 联合达标要求年化 ≥ 20% 且最大回撤 ≤ 30%。点击列名排序，横向滚动查看全部指标。</p>
<select id=y><option>5 年 · 70 个窗口</option><option>3 年 · 94 个窗口</option><option>1 年 · 118 个窗口</option><option>5 年压力 · 70 个窗口</option></select><select id=g><option value="">全部 45 组</option></select>
<div><table><thead><tr></tr></thead><tbody></tbody></table></div>
<p>常规现金年化 3%，单边 0.1% 加冲击。压力组现金零息、双倍成本、仅联合和周期新增信号延迟至第7天执行。原策略保留各自仓位上限。底仓＋趋势仓只计一次。G2 数字为每阶段增加的百分点。</p>
<p>每月首日入场，周年日卖出。按窗口取中位数，最差回撤、最大本金损失、最坏浮亏天数取各自最差值。损失以正幅度列出。夏普与索提诺用当组现金利率，卡玛按窗口计算。卖出盈利率与盈亏比按移动平均成本扣费，排除到期清仓，缺少交易或分母时留空。买入均价为累计花费除以实际买到的币数，对照为同期扣费每日等额买入，负值表示更便宜。平均仓位衡量投入程度，不能单独代表效率。</p>
<p>最长浮亏按低于初始本金的连续天数统计，包含期末尚未结束的已观察天数。谷底修复指账户最大回撤低点到恢复此前峰值，仅统计已恢复的窗口。早期为2018年12月之前入场（33个），其余为后期。历史窗口重叠，未验证逐日发布时点，非独立样本外预测。</p>
<script>const rows=ROWS,cols=COLS,names=NAMES,y=document.querySelector('#y'),g=document.querySelector('#g');let key='hit',dir=-1;
for(let x of new Set(rows.map(r=>r.group)))g.add(new Option(x,x))
names.forEach((x,i)=>{let t=document.createElement('th');t.textContent=x;t.onclick=()=>{dir=key===cols[i]?-dir:-1;key=cols[i];draw()};document.querySelector('tr').append(t)})
function fmt(k,v){if(!v)return '—';if(isNaN(+v))return v;return ['annual','win','vsDCA','ex','dd','loss'].includes(k)?(100*v).toFixed(2)+'%':(+v).toLocaleString('en-US',{maximumFractionDigits:2})}
function draw(){document.querySelector('tbody').innerHTML=rows.slice(y.selectedIndex*45,y.selectedIndex*45+45).filter(r=>!g.value||r.group===g.value).sort((a,b)=>!a[key]?1:!b[key]?-1:dir*(isNaN(+a[key])?a[key].localeCompare(b[key]):a[key]-b[key])).map(r=>'<tr>'+cols.map(k=>'<td>'+fmt(k,r[k])+'</td>').join('')+'</tr>').join('')}
document.onchange=draw;draw()</script></html>"""
Path('eight.html').write_text(page.replace('ROWS',json.dumps(rows)).replace('COLS',json.dumps(cols)).replace('NAMES',json.dumps(names)))
