"""Single-file offline report. No remote assets or data."""
import sys
from pathlib import Path

file=Path(sys.argv[1])
template="""<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>BTC · 建仓与持仓管理</title>
<style>
body{background:#f2f5f8;color:#182f45;margin:3% auto;padding:0 3%;max-width:1450px;font:14px/1.65 system-ui;font-variant-numeric:tabular-nums}
small,label{color:#50647c}h1{font-size:clamp(22px,3vw,34px);margin:6px 0}section,header,details{padding:16px;border-radius:12px;background:white;margin:12px 0}
header,nav,aside{display:flex;flex-wrap:wrap;align-items:center;gap:9px}
select,button{font:inherit;padding:7px 10px;color:inherit;border:1px solid #d6dfe7;background:white;border-radius:7px;cursor:pointer;max-width:100%}
select{display:block}button[aria-pressed=true]{background:#164c68;color:white}strong{color:#067060}
aside div{flex:1;min-width:135px;padding:12px;background:white;border-radius:8px}aside b{display:block;font-size:21px}
article{overflow:auto;max-height:64vh}table{border-spacing:0;text-align:right;white-space:nowrap;width:100%}
td,th{padding:9px;border-bottom:1px solid #e6ecf2}
th,td:first-child{position:sticky;top:0;background:#f0f5f9}td:first-child,th:first-child{text-align:left;left:0}
td:first-child{top:auto}th:first-child{z-index:1}tr:hover td{background:#eef8f5}
summary{cursor:pointer}#warning{color:#8b5016}svg{width:100%;max-height:320px}
</style>
<small>BTC INTELLIGENCE　 /　COINBASE BTC-USD　 /　E-030 – E-036</small>
<h1>建仓之后，如何管理持仓？</h1>
<p>2016-03 至 2026-12-13 · 零息现金 · 买卖双边计费与模拟冲击 · 期末清仓。样本含已见测试期，以下均为历史描述。</p>
<nav id="tabs"></nav><header id="params"></header><aside id="stats"></aside><p id="warning"></p><section id="panel"></section>
<details><summary>计算口径与研究登记</summary>
<p>金额单位为万 U。期末、回撤、亏损、成本等连续指标为跨窗口中位数，P5 和最差值另列。胜平负按净终值比较。配对差先在同一窗口相减再取中位数，负的风险差表示改善。交易次数含首末笔，双向成交额、手续费及冲击占初始本金的比例均为全期累计。最长恢复仅统计回到前高的回撤，期末未恢复另列。零回撤不算 Calmar。按期限抽样允许共用端点。</p><div id="method"></div></details>
<script>
const d=DATA,c=d.config,$=id=>document.getElementById(id),pct=x=>(100*x).toFixed(1)+'%',pp=x=>(100*x).toFixed(2)+' pp';
let page='036';
const labels=['加仓后再平衡','浮盈保护','仓位前沿','调仓频率','偏离与成本','底仓与波段','目标筛选'];
$('tabs').innerHTML=Object.keys(d.groups).map((id,i)=>'<button data-id="'+id+'">'+id+' '+labels[i]+'</button>').join('');
function menu(id,label,items,def){return '<label id="field-'+id+'">'+label+'<select id="'+id+'">'+items.map(([v,t])=>'<option value="'+v+'" '+(v===def?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'}
const amounts=a=>a.map(x=>[x,x/10000+' 万 U']);
$('params').innerHTML=menu('cap','初始本金',amounts(c.capital),1000000)+menu('year','持有期',c.years.map(x=>[x,x+' 年']),5)+menu('seg','样本',[['all','全部起点'],['disjoint','按期限间隔抽样'],...Object.entries(d.segments).map(([k,v],i)=>[k,['开发','验证','已见测试','周期 0','周期 1','周期 2','周期 3'][i]+' '+v.join(' 至 ')])])+menu('profit','净盈利目标',amounts(c.profit),500000)+menu('budget','风险预算',c.budget.map(x=>[x,x+'%']),30)+menu('mode','风险口径',[['mdd','峰谷回撤'],['loss','本金亏损']],'mdd')+'<label id="field-strict"><input type="checkbox" id="strict">仅看历史从未超限</label>';
$('method').innerHTML=Object.entries(c).map(([k,v])=>'<p><b>'+k+'</b>　'+v+'</p>').join('');
function name(k){
const names={B0:'现金',B1:'全仓持有',D36:'36 月定投',Base:'回撤建仓',Guard:'回撤建仓＋保护',FullGuard:'全仓＋保护',Loss:'本金亏损加仓',Switch:'加仓后月度再平衡',Once:'加仓后只调一次'};
if(names[k])return names[k];
if(k.startsWith('C')){let [a,b]=k.slice(1).split('-').map(Number);return a+' / '+b+' / '+(100-a-b)}
let [w,b]=k.slice(1).split('c')[0].split('b');
return {M:'月调',W:'周调',Q:'季调',H:'持有'}[k[0]]+' '+w+'%'+(page==='034'?' · '+(b||1)+'pp · ×'+(k.split('c')[1]||1):'');
}
function table(head,rows){return '<article><table><thead><tr>'+head.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></article>'}
function plot(a){
const max=Math.max(...a.map(r=>r.end));
const x=r=>50+620*r.mdd,y=r=>225-190*r.end/max;
return '<svg viewBox="0 0 720 260" role="img" aria-label="仓位前沿，横轴最大回撤，纵轴净期末倍数">'+[0,.25,.5,.75,1].map(t=>'<path stroke="#e1e8ef" d="M50 '+(225-190*t)+'h620"/><text x="2" y="'+(229-190*t)+'">'+(t*max).toFixed(1)+'×</text><text x="'+(38+620*t)+'" y="250">'+Math.round(t*100)+'%</text>').join('')+'<polyline fill="none" stroke="#138477" points="'+a.filter(r=>r.front).sort((a,b)=>a.mdd-b.mdd).map(r=>x(r)+','+y(r)).join(' ')+'"/>'+a.map(r=>'<circle cx="'+x(r)+'" cy="'+y(r)+'" r="5" fill="'+(r.front?'#138477':'#9bafc2')+'"><title>'+name(r.k)+' · '+pct(r.mdd)+' · '+r.end.toFixed(2)+'×</title></circle>').join('')+'</svg>';
}
function render(){
const goal=page==='036',cap=+$('cap').value,yr=$('year').value,seg=$('seg').value,mode=$('mode').value,t=$('profit').selectedIndex,b=$('budget').selectedIndex;
document.querySelectorAll('[data-id]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.id===page));
for(const field of ['profit','budget','mode','strict'])$('field-'+field).hidden=!goal;
const data=d.blocks[[cap,yr,seg].join('-')],cash=x=>(cap*x/10000).toFixed(2);
$('stats').innerHTML='';$('warning').textContent='';
if(!data){$('panel').textContent='该区间内没有完整持有窗口，请缩短期限或切换样本。';return}
const n=data.n,fmt=v=>v+'/'+n,card=(k,v)=>'<div><small>'+k+'</small><b>'+v+'</b></div>';
let a=d.groups[page].map(k=>({k,...data.rows[k]}));
$('stats').innerHTML=card('本组完整窗口',n)+card('全历史按期限间隔抽样',d.blocks[cap+'-'+yr+'-disjoint'].n);
$('warning').textContent=(n<5?'本组样本很少。':'')+(seg==='disjoint'?'按持有期间隔取样。':'相邻起点重叠。')+'历史频率不能解释为未来概率。';
if(goal){
const joint=r=>r[mode+'joint'][t][b],breach=r=>r[mode+'breach'][b];
if($('strict').checked)a=a.filter(r=>!breach(r));
a.sort((x,y)=>joint(y)-joint(x)||breach(x)-breach(y)||x.mdd-y.mdd);
$('stats').innerHTML+=card('保留方案',a.length+' / 52')+card('最高联合达标',a.length?fmt(joint(a[0])):'—');
$('panel').innerHTML='<b>净盈利达标且风险未超限</b><p>按联合达标次数排序，同分优先显示超限次数较少的配置。三项比例依次为底仓、波段仓、现金。pp 表示偏离百分点。</p>'+(!a.length?'无符合筛选的方案。':(!joint(a[0])?'<p>没有任何窗口同时达标。</p>':'')+table(['方案','同时达标','盈利达标','回撤超限','本金超限','净期末','期末 P5','最差期末 / 起点','最深回撤 / 起点','最长已恢复','未恢复','最长未恢复'],a.map(r=>[name(r.k)+(r.k.includes('b')?' · '+r.k.split('b')[1]+'pp':''),'<strong>'+fmt(joint(r))+'</strong>',fmt(r.profit[t]),fmt(r.mddbreach[b]),fmt(r.lossbreach[b]),cash(r.end),cash(r.p5),cash(r.low)+' / '+r.low_start,pct(r.worst)+' / '+r.worst_start,r.longest+' 天',fmt(r.unresolved),r.max_open+' 天'])));
return;
}
const extra={'030':['切换净买入 / 本金','切换成本 / 本金'],'031':['未启动','提前卖出','启动前本金亏损'],'032':['前沿'],'033':['平均偏离'],'034':['平均偏离'],'035':['现金储备']};
const vals=r=>({'030':['Switch','Once'].includes(r.k)&&yr!=='1'?[pct(r.shift),pct(r.shift_cost)]:['—','—'],'031':r.k.includes('Guard')?[n-r.protected,r.sold,pct(r.preloss)]:['—','—'],'032':[r.front?'是':'否'],'033':[r.k.startsWith('H')?'—':pp(r.deviation)],'034':[pp(r.deviation)],'035':[100-r.k.slice(1).split('-').reduce((s,x)=>s+Number(x),0)+'%']})[page];
const pairs=a.flatMap(r=>Object.entries(r.pairs).map(([k,v])=>[name(r.k),name(k),[v.win,v.tie,n-v.win-v.tie].join(' / '),cash(v.end),fmt(v.lower),pp(v.mdd),pp(v.giveback),v.cal===null?'—':v.cal.toFixed(3)+' ('+v.cal_n+')']));
$('panel').innerHTML='<b>'+page+' · '+labels[Number(page)-30]+'</b><p>'+c['E-'+page]+'</p>'+(page==='032'?'<small>横轴为最大回撤中位数，纵轴为净期末倍数中位数。绿色点表示有效前沿。</small>'+plot(a):'')+table(['策略','净期末','最大回撤','本金亏损',...extra[page],'期末回吐','期末 P5','最深回撤','平均仓位','成交额 / 本金','手续费 / 本金','冲击 / 本金','交易笔数'],a.map(r=>[name(r.k),cash(r.end),pct(r.mdd),pct(r.loss),...vals(r),pct(r.giveback),cash(r.p5),pct(r.worst),pct(r.weight),r.turnover.toFixed(2)+'×',pct(r.fee),pct(r.impact),r.trades]))+'<h3>同日起点配对 · 策略减对照</h3>'+table(['策略','对照','终值胜 / 平 / 负','净期末差','回撤较小','回撤差','回吐差','Calmar 差 (有效数)'],pairs);
}
$('tabs').onclick=e=>{if(e.target.dataset.id){page=e.target.dataset.id;render()}};
$('params').onchange=render;render();
</script></html>"""
file.with_suffix('').with_suffix('.html').write_text(template.replace('DATA,',file.read_text()+','))
