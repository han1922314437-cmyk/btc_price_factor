"""Render the E-040–046 offline explorer."""
from pathlib import Path
import sys
src=Path(sys.argv[1])
page="""<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BTC 配置研究 · 日期与现金</title>
<style>
body{margin:4vw auto;padding:0 4vw;max-width:1180px;font:15px/1.65 system-ui;color:#172843;background:#f5f8fa}
small,b{color:#006e65}h1{margin:.3em 0}section,article{background:white;border:1px solid #dde5ec;border-radius:14px;padding:18px;overflow:auto}
section{display:flex;flex-wrap:wrap;gap:16px;align-items:center}select{display:block;background:white;border:1px solid #ced9e5;border-radius:7px;padding:9px;font:inherit;color:inherit}
table{border-collapse:collapse;width:100%;white-space:nowrap;text-align:right;font-variant-numeric:tabular-nums}
td,th{padding:10px;border-bottom:1px solid #edf1f4}th{background:#eff5f8}td:first-child,th:first-child{text-align:left}td:nth-child(3){color:#007269;font-weight:600}
</style>
<small>BTC INTELLIGENCE　/　E-040 — 046　·　COINBASE BTC-USD</small>
<h1>调仓日期与闲置现金</h1>
<p>2016.03.01 — 2026.12.13　·　历史模拟，窗口重叠。联合达标要求期末净利润达到目标，且期间风险未超限。</p>
<section id="controls"></section><p id="note"></p><article id="grid"></article>
<p>M 为月调，数字为 BTC 目标百分比。Q1、Q2、Q3 分别从 1、2、3 月起每三个月检查一次。默认月初检查。金额按万 U 等值显示，终值和回撤取中位数，最深回撤取最大值。胜出按净终值严格高于对照计算，Δ Calmar 为有效窗口配对差的中位数。</p>
<script>
const d=PAYLOAD,c=d.config,$=id=>document.getElementById(id),s={};
function add(id,label,opts,i=0){
 let l=document.createElement('label');l.textContent=label;let e=s[id]=document.createElement('select');e.id=id;
 opts.forEach(v=>e.add(new Option(v)));e.selectedIndex=i;l.append(e);$('controls').append(l);e.onchange=render
}
add('view','研究问题',['046 联合达标','040 入场日','041 调仓日','042 现金利息','043 均线位置','044 低仓位','045 半年趋势'])
add('cap','本金',c.capital.map(x=>x/1e4+' 万'),2);add('year','持有',c.years.map(x=>x+' 年'),3)
add('goal','净赚',c.profit.map(x=>x/1e4+' 万'),3);add('risk','风险',['峰值回撤','本金亏损']);add('limit','上限',c.budget.map(x=>x+'%'),4)
const seg=['all','disjoint',...Object.keys(d.segments)]
add('period','样本',['全部','按期限间隔',...Object.entries(d.segments).map(([k,v])=>k+' '+v.join(' 至 '))])
add('cash','闲置现金',['零息','短债近似']);add('strict','历史超限',['允许','只看零次'])
const ix=k=>s[k].selectedIndex,pct=x=>(100*x).toFixed(2)+'%'
function render(){
 let v=ix('view'),cohort=v===4||v===6,cap=c.capital[ix('cap')],y=c.years[ix('year')],mode=ix('risk')?'loss':'mdd',a=ix('goal'),b=ix('limit'),rows=[]
 s.period.parentNode.hidden=cohort;s.cash.parentNode.hidden=v!==0&&v!==5;s.strict.parentNode.hidden=v!==0
 function line(period,key,label,ref='B1',group=seg[ix('period')]){
 let g=d.blocks[[cap,y,period,group].join('-')];if(!g)return
 let r=g.rows[key],n=g.n,j=r[mode+'joint'][a][b],o=r[mode+'over'][b],p=r.pairs[ref]
 if(!v&&ix('strict')&&o)return
 rows.push([label,n,j, (100*j/n).toFixed(1)+'%',o,(r.end*cap/1e4).toFixed(2),pct(r.mdd),pct(r.worst),pct(r.loss),key===ref?'—':p.win,key===ref||p.cal===null?'—':p.cal.toFixed(4)])
 }
 if(v===1)for(let k of ['B0','B1','D36','M20','M30','M50','M70','Q1-50','Q2-50','Q3-50']){
 line('daily',k,k+' · 每日');line('monthly',k,k+' · 月初')}
 else if(v===2)for(let day of [1,5,10,15,20,25])for(let k of ['M50','Q1-50','Q2-50','Q3-50']){
 let tag=day===1?'':'@'+day;line('monthly',k+tag,day+' 日 · '+k,'M50'+tag)}
 else if(cohort)for(let [g,t] of Object.entries(v===4?{low:'<0.8',mid:'0.8 至 <1.2',high:'≥1.2'}:{down:'低于 −20%',flat:'±20% 内',up:'高于 20%'}))
 for(let k of ['B1','M20','M30','M50','M70'])line('daily',k,t+' · '+k,'B1',g)
 else for(let k of d.monthly){
 if(v===5&&!(k.startsWith('M')&&Number(k.slice(1))<=30))continue
 if(v===3||!ix('cash'))line('monthly',k,k+' · 零息',v===3?k:'B1')
 if(v===3||ix('cash'))line('monthly',k+'R',k+' · 计息',k)
 }
 if(!v)rows.sort((a,b)=>b[2]-a[2])
 $('note').textContent=(cohort?'全期每日入场，按前日状态分组。':v===1?'每日与月初入场对照。':'月初入场。')+' 胜出及 Δ Calmar 对照为'+(v===2?'同日月调 50%。':v===3||((!v||v===5)&&ix('cash'))?'同策略零息。短债按 DGS3MO 近似，未模拟实际债券交易。':'一次全仓买入。')+(!v&&rows.length&&!rows[0][2]?' 没有任何达标窗口。':'')
 $('grid').innerHTML=rows.length?'<table><thead><tr>'+['方案','窗口','联合达标','占比','超限','终值','回撤','最深回撤','本金亏损','胜出','Δ Calmar'].map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>':'没有完整窗口或没有符合筛选的方案。'
}
render()
</script></html>"""
src.with_suffix('').with_suffix('.html').write_text(page.replace('PAYLOAD',src.read_text()))
