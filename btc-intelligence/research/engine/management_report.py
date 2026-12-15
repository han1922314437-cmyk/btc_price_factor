"""Render standalone historical scenario comparisons from verified summaries."""
import json
import sys
from pathlib import Path
from hashlib import sha256

path=Path(sys.argv[1])
data=json.loads(path.read_text())
assert sha256(path.with_suffix('.csv.gz').read_bytes()).hexdigest()==data['detail']
assert data['hashes']['run_management.py']==sha256(Path(__file__).with_name('run_management.py').read_bytes()).hexdigest()
html="""<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BTC 资金管理研究 · E-023–029</title>
<style>
body{background:#f2f6f8;color:#182f42;margin:3% auto;padding:0 3%;max-width:1400px;font:14px/1.65 system-ui;font-variant-numeric:tabular-nums}
h1{font-size:clamp(21px,3vw,34px);margin:.3em 0}header,section,details{background:white;border:1px solid #dde6eb;border-radius:13px;padding:16px;margin:14px 0}
header{display:flex;flex-wrap:wrap;gap:14px}select{display:block;border:1px solid #cddbe4;border-radius:6px;padding:7px;color:inherit;background:white;font:inherit}label,small{color:#476176}
article{overflow:auto;max-height:70vh}table{width:100%;border-spacing:0;text-align:right;white-space:nowrap}
th,td{border-bottom:1px solid #e8eef2;padding:9px}th,td:first-child{background:#f4f7fa;position:sticky;top:0}
td:first-child,th:first-child{left:0;text-align:left}td:first-child{top:auto}th:first-child{z-index:1}
td.bar{background:linear-gradient(to right,#c7e9e1 var(--x),transparent var(--x))}b{color:#116653}summary{cursor:pointer}#note{color:#9b530e}
</style>
<small>BTC INTELLIGENCE　 /　E-023 – E-029　 /　截至 2026-12-13</small>
<h1>控制回撤需要付出多少收益？</h1>
<p>同一日起算，周年日卖出。净期末、本金亏损、回撤和其他连续指标均为各窗口中位数，最深回撤单列。金额为万 U。</p>
<header id="filters"></header><div id="note"></div>
<section><article id="table"></article>
<p>胜 / 平 / 负按净期末相对该行对照计算。回撤更小只统计严格改善的次数。峰谷回撤从账户最高值计算，本金亏损从起始本金计算。成本为全期费用和模拟冲击除以初始本金。</p>
<small>资金匹配 A、B 使用事后信息，不可实际执行。回测使用历史收盘价，含已见测试期，未扣税，不代表未来。目标仓位或目标波动率均不保证最大回撤。</small></section>
<details><summary>策略与对照规则</summary><div id="rules"></div></details>
<script>
const d=REPORT,c=d.config,$=id=>document.getElementById(id);
const names={B0:'现金',B1:'立即全投',D36:'36 月定投',Scale:'分三次止盈',Protect:'浮盈保护',Exit:'退出不回补',Reenter:'退出后再入',Core:'底仓＋均线波段',Loss:'本金亏损加仓',Market:'市场回撤加仓',Mix:'混合建仓'};
for(const r of ['Loss','Market','Mix'])for(const s of ['A','B']) names[r+s]=names[r]+' · 匹配 '+s;
for(const v of [30,50,60,70]){names['H'+v]=v+'% 初始持有';names['M'+v]=v+'% 月度再平衡'}
for(const v of [20,40])names['V'+v]='目标波动率 '+v+'%';
const groups={'全部':Object.keys(names),'023 · 资金匹配':['Loss','LossA','LossB','Market','MarketA','MarketB','Mix','MixA','MixB'],'024 · 再平衡':['H30','M30','H50','M50','H70','M70'],'025 · 浮盈保护':['B1','Scale','Protect'],'026 · 底仓与波段':['H30','H60','Core'],'027 · 重新入场':['B1','Exit','Reenter'],'028 · 波动率':['H50','M50','V20','V40']};
function menu(id,title,items,key){return '<label>'+title+'<select id="'+id+'">'+items.map(([v,t])=>'<option value="'+v+'" '+(v===key?'selected':'')+'>'+t+'</option>').join('')+'</select></label>'}
$('filters').innerHTML=menu('cap','本金',c.capital.map(x=>[x,x/10000+' 万 U']),1000000)+menu('year','持有期限',c.years.map(y=>[y,y+' 年']),5)+menu('group','实验',Object.keys(groups).map(x=>[x,x]),'024 · 再平衡')+menu('seg','029 · 分段',[['all','全部起点'],['disjoint','按期限间隔抽样'],...Object.entries(d.segments).map(([k,v],i)=>[k,['开发','验证','已见测试','周期 0','周期 1','周期 2','周期 3'][i]+' '+v.join(' 至 ')])]);
$('rules').innerHTML=Object.entries(c).map(([k,v])=>'<p><b>'+k+'</b>　'+v+'</p>').join('');
const pct=x=>(100*x).toFixed(1)+'%';
function show(){
const rows=d.rows.filter(r=>r.cap===+$('cap').value&&r.years===+$('year').value&&r.segment===$('seg').value);
if(!rows.length){$('note').textContent='当前分段没有完整窗口，请缩短期限或切换分段。';$('table').innerHTML='';return}
const n=rows[0].n;
$('note').textContent='每种方案 '+n+' 个窗口 · '+($('seg').value==='disjoint'?'仅共用起止端点':'按月滚动，窗口可重叠')+(n<5?' · 样本很少':'');
const headings=['策略','净期末','最大回撤','最深回撤','本金最大亏损','对照','胜 / 平 / 负','回撤更小','回撤超 30%','期末回吐','平均仓位','年化波动','累计成本','交易次数'];
$('table').innerHTML='<table><thead><tr>'+headings.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+groups[$('group').value].map(k=>{
const r=rows.find(x=>x.rule===k);if(!r)return '';
const m=r.median,base=r.rule===r.base;
return '<tr>'+[names[k],(m.end*r.cap/10000).toFixed(2),pct(m.mdd),pct(r.worst),pct(m.loss),base?'—':names[r.base],base?'—':[r.win,r.tie,n-r.win-r.tie].join(' / '),base?'—':r.lower+'/'+n,r.over30+'/'+n,pct(m.giveback),pct(m.weight),pct(m.vol),pct(m.cost),m.trades].map((x,i)=>i===2?'<td class="bar" style="--x:'+x+'">'+x+'</td>':'<td>'+x+'</td>').join('')+'</tr>';
}).join('')+'</tbody></table>';
}
$('filters').onchange=show;show();
</script></html>"""
path.with_suffix('.html').write_text(html.replace('REPORT',json.dumps(data,ensure_ascii=False)))
