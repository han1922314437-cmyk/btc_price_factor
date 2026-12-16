"""Standalone comparison of calendar offsets, risk limits and handover times."""
from pathlib import Path
import sys
p=Path(sys.argv[1])
html="""<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BTC · 调仓月份与风险预算</title>
<style>
body{font:14px/1.7 system-ui;color:#19364b;background:#f4f7fa;max-width:1360px;margin:3% auto;padding:0 3%;font-variant-numeric:tabular-nums}
small,label{color:#4d6678}h1{font-size:clamp(22px,3vw,34px);margin:6px 0}header,section,details{padding:16px;background:white;border:1px solid #e2eaf1;border-radius:12px;margin:14px 0}
header,nav{display:flex;gap:10px;flex-wrap:wrap}button,select{border:1px solid #d5e0e7;font:inherit;color:inherit;background:white;padding:6px 10px;border-radius:6px;cursor:pointer;max-width:100%}
button[aria-pressed=true]{color:white;background:#155475}select{display:block}
article{overflow:auto;max-height:65vh}table{border-spacing:0;width:100%;white-space:nowrap;text-align:right}td,th{border-bottom:1px solid #e2eaf1;padding:9px}
td:first-child,th{position:sticky;top:0;background:#f2f6fa}td:first-child,th:first-child{text-align:left;left:0}td:first-child{top:auto}th:first-child{z-index:1}
td.bar{background:linear-gradient(to right,#c4eadf var(--w),transparent var(--w))}summary{cursor:pointer}b{color:#146654}#note{color:#92490b}
</style>
<small>BTC INTELLIGENCE　/　COINBASE BTC-USD　/　截至 2026-12-13</small>
<h1>调仓日期会改变结论吗？</h1>
<nav><button data-tab="37">037　低仓位与目标</button><button data-tab="38">038　季度调仓月份</button><button data-tab="39">039　加仓后何时切换</button></nav>
<header id="filters"></header><p id="note"></p><section id="panel"></section>
<details><summary>口径与登记规则</summary><p>净期末、回撤、本金亏损、仓位、成本和交易笔数均显示窗口中位数，最深回撤与 P5 另列。累计费用包含冲击，按初始本金计。配对差按同日起点计算后再取中位数。Calmar 为年化收益除以最大回撤。pp 表示百分点。历史窗口高度重叠，包含已见测试期。</p><div id="rules"></div></details>
<script>
const d=PAYLOAD,c=d.config,$=id=>document.getElementById(id),pct=x=>(100*x).toFixed(2)+'%';
let tab=38;
function menu(k,title,items,def){return '<label id="field-'+k+'">'+title+'<select id="'+k+'">'+items.map(([v,t])=>'<option value="'+v+'" '+(v===def?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'}
const amounts=a=>a.map(x=>[x,x/1e4+' 万 U']);
$('filters').innerHTML=menu('cap','本金',amounts(c.capital),1e6)+menu('year','期限',c.years.map(x=>[x,x+' 年']),5)+menu('seg','样本',[['all','全部起点'],['disjoint','按期限间隔取样'],...Object.entries(d.segments).map(([k,v],i)=>[k,['开发','验证','已见测试','周期 0','周期 1','周期 2','周期 3'][i]+' '+v.join(' 至 ')])])+menu('profit','净盈利目标',amounts(c.profit),500000)+menu('risk','风险口径',[['mdd','峰谷回撤'],['loss','本金亏损']],'mdd')+menu('budget','上限',c.budget.map(x=>[x,x+'%']),30)+menu('weight','目标仓位',[20,30,50,70].map(x=>[x,x+'%']),50)+menu('compare','与谁比较',[['Loss','持续亏损加仓'],['same','首日同仓同频调仓']],'Loss');
$('rules').innerHTML=Object.entries(c).map(([k,v])=>'<p><b>'+k+'</b>　'+v+'</p>').join('');
function render(){
for(const b of document.querySelectorAll('[data-tab]'))b.setAttribute('aria-pressed',+b.dataset.tab===tab);
for(const k of ['profit','risk','budget'])$('field-'+k).hidden=tab!==37;
$('field-compare').hidden=tab!==39;
$('field-weight').hidden=tab===37;
$('weight').options[3].disabled=tab===39;
if(tab===39&&$('weight').value==='70')$('weight').value='50';
let cap=+$('cap').value,y=+$('year').value,w=$('weight').value,seg=$('seg').value;
const g=d.blocks[[cap,y,seg].join('-')],a=$('panel');
$('note').textContent='';
if(!g){a.textContent='该分段没有完整窗口，试试更短的持有期。';return}
const r=g.rows,n=g.n,money=x=>(cap*x/10000).toFixed(2),ratio=x=>x+'/'+n;
$('note').textContent='本组 '+n+' 个窗口 · 全历史按期限间隔抽样仅 '+d.blocks[cap+'-'+y+'-disjoint'].n+' 个。历史频率不代表未来概率。';
function table(h,rows){return '<article><table><thead><tr>'+h.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map((x,i)=>i===1&&typeof x==='number'?'<td class="bar" style="--w:'+pct(x/n)+'">'+ratio(x)+'</td>':'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></article>'}
const shared=['净期末（万 U）','最大回撤','最深回撤','本金亏损','期末 P5','成本','交易笔数'];
const info=x=>[money(x.end),pct(x.mdd),pct(x.worst),pct(x.loss),money(x.p5),pct(x.cost),x.trades];
if(tab===37){
const t=$('profit').selectedIndex,b=$('budget').selectedIndex,m=$('risk').value;
a.innerHTML='<b>盈利和风险同时满足的窗口数</b><p>超限按所选口径计算。最深回撤始终相对账户历史峰值。</p>'+table(['月度仓位','同时达标','盈利达标','风险超限',...shared],[10,15,20,25,30].map(i=>{const x=r['M'+i];return [i+'%',x[m+'joint'][t][b],ratio(x.hits[t]),ratio(x[m+'over'][b]),...info(x)]}));
}else if(tab===38){
const h=g.robust[w];
a.innerHTML='<b>三组季度方案在同一起点都比月调终值高　'+ratio(h.all_win)+'　·　Calmar 都更高　'+ratio(h.all_cal)+'</b><p>每组在指定月份首日检查仓位。配对 Calmar 差中位数'+(h.consistent?'全部为正。':'未全部为正。')+'</p>'+table(['检查月份','胜过月调','回撤更小','Calmar 差',...shared],['每月','1 / 4 / 7 / 10','2 / 5 / 8 / 11','3 / 6 / 9 / 12'].map((name,i)=>{let x=r[i?'Q'+i+'-'+w:'M'+w],z=x.pairs['M'+w];return [name,z?z.win:'—',z?ratio(z.lower):'—',z?z.cal.toFixed(4):'—',...info(x)]}));
}else{
const loss=$('compare').value==='Loss';
a.innerHTML='<b>净终值更高且最大回撤更小</b><p>到期清仓优先。标为未切换的行只经历加仓阶段。季度组按 1、4、7、10 月调仓。</p>'+table(['切换时间','双改善','终值更高','回撤更小','终值差（万 U）','回撤差 pp',...shared],[6,12,18,24].flatMap(m=>['M','Q1-'].map(k=>{let x=r['S'+m+'-'+k+w],z=x.pairs[loss?'Loss':k+w];return [m+' 月 · '+(m>=12*y?'未切换':k==='M'?'月调':'季调'),z.both,ratio(z.win),ratio(z.lower),money(z.delta),(100*z.risk).toFixed(2),...info(x)]})));
}
a.innerHTML+='<details><summary>同区间基准</summary>'+table(['策略',...shared],['B0','B1','D36','Loss','M'+w,'Q1-'+w,'H'+w].filter(k=>r[k]).map(k=>[({B0:'现金',B1:'全仓持有',D36:'36 月定投',Loss:'本金亏损加仓'})[k]||k,...info(r[k])]))+'</details>';
}
$('filters').onchange=render;
document.querySelector('nav').onclick=e=>{if(e.target.dataset.tab){tab=+e.target.dataset.tab;render()}};
render();
</script></html>"""
p.with_suffix('').with_suffix('.html').write_text(html.replace('PAYLOAD',p.read_text()))
