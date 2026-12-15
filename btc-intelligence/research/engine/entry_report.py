"""Build local standalone reports from recorded results without rerunning strategies."""
import json
import hashlib
from pathlib import Path
import pandas as pd
import sys

root=Path(__file__).resolve().parents[1]
cfg=json.loads((root/'ENTRY_REGISTRY.json').read_text())
template="""<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>BTC 建仓与退出研究</title>
<style>
body{font:14px/1.7 system-ui;color:#163047;background:#f3f6f9;margin:3% auto;padding:0 3%;max-width:1320px;font-variant-numeric:tabular-nums}
h1{font-size:clamp(22px,4vw,34px);margin:6px 0}small,label{color:#496078}section,header,details{background:white;padding:18px;border-radius:12px;margin:16px 0}header{display:flex;flex-wrap:wrap;gap:16px}select{display:block;background:white;font:inherit;padding:6px;border:1px solid #d3dce5;border-radius:6px;color:inherit}
article{overflow:auto;max-height:75vh}table{border-spacing:0;width:100%;text-align:right;white-space:nowrap}td,th{padding:8px;border-bottom:1px solid #e5eaf0}th,td:first-child{position:sticky;background:#f3f6fa;top:0}td:first-child,th:first-child{text-align:left;left:0}td:first-child{top:auto}th:first-child{z-index:1}tr:hover td{background:#ebf6f2}b{color:#086654}summary{cursor:pointer}#msg{color:#984210}
</style>
<small>BTC INTELLIGENCE　 /　2026-12-15　 /　数据截至 2026-12-13</small>
<h1 id="title"></h1><p>每次比较均从同一日开始，按同一终点清仓后的美元净额比较。窗口重叠且包含已见测试期，历史占比不能预测未来。</p>
<header id="filters"></header><div id="msg"></div>
<section id="panel"></section><details><summary>指标口径与规则登记</summary>
<p>胜 / 平 / 负相对立即买入，净值倍数差容差 10⁻¹⁰。金额单位为万美元。利润门槛按期末净利润计算，两个联合达标列分别要求全程日收盘峰谷回撤或相对初始本金亏损未超限。投入为平均累计投入占本金比例。分段与不重叠列均为胜出次数 / 完整窗口。分段要求起止均在段内。非重叠抽样允许共用端点。</p><div id="rules"></div></details>
<script>
const d=DATA,c=CONFIG, $=id=>document.getElementById(id);
const names={B0:"持有现金",B1:"立即全投",Equal:"等阶加仓",Grow:"递增加仓",Base:"底仓＋深跌",Market:"市场 10% 阶梯",Market5:"市场 5% 阶梯",Loss:"本金 5% 阶梯",Loss10:"本金 10% 阶梯",Mix:"混合建仓",Fixed90:"等预算定投",Static30:"仅底仓",Bracket:"止盈止损",Trail:"移动退出",Day7:"第 7 日退出",Day30:"第 30 日退出",Split:"分三笔",Gate:"条件触发"};
const titles={us_m2_yoy:"M2 同比",real_yield_10y:"实际利率",funding_7d:"资金费率",open_interest:"未平仓量",mvrv:"MVRV",sopr:"SOPR"};
const blocks=[...new Set([...Object.keys(d.blocks),...Object.keys(d.coverage)])];
const blockName=k=>k.endsWith("y")?k.slice(0,-1)+" 年建仓比较":k==="exit90"?"90 天退出比较":titles[k.slice(0,k.lastIndexOf("_"))]+" · "+k.split("_").pop()+" 天";
const segments=Object.keys(Object.values(d.blocks)[0][0].segments).filter(x=>x.includes("/"));
$("title").textContent=d.private?"本机私有 · E-020 / 021 因子探索":"E-013 – E-022 · BTC 建仓与退出";
const opt=(key,label,items,def)=>'<label>'+label+'<select id="'+key+'">'+items.map(([v,n])=>'<option value="'+v+'" '+(v===def?'selected':'')+'>'+n+'</option>').join("")+'</select></label>';
$("filters").innerHTML=opt("group","实验与期限",blocks.map(k=>[k,blockName(k)]),"5y")+opt("capital","本金",c.capital.map(v=>[v,v/1e4+" 万 U"]),1e6)+opt("target","净利润目标",c.profit.map((v,i)=>[i,v/1e4+" 万 U"]),3)+opt("budget","风险上限",c.budgets.map((v,i)=>[i,v+"%"]),2)+opt("segment","分段对照",segments.map(v=>[v,v]));
$("rules").innerHTML=Object.entries(c).map(([k,v])=>'<p><b>'+k+'</b>　'+v+'</p>').join("");
const pct=v=>(v*100).toFixed(1)+"%";
function render(){
const k=$("group").value,cap=+$("capital").value,t=+$("target").value,b=+$("budget").value,year=k.endsWith('y');
$("target").disabled=$("budget").disabled=!year;
const a=(d.blocks[k]||[]).filter(r=>r.cap===cap);
$("msg").textContent="";
if(!a.length){$("panel").textContent="没有符合覆盖条件的完整窗口，证据不足。";return}
const n=a[0].n,ind=a[0].segments.disjoint[0];
$("msg").textContent=n+" 个"+(k.includes("_")?"日":"月")+"度起点 · 按期限间隔抽样仅 "+ind+" 个窗口"+(ind<3?" · 样本不足":"")+(k.includes("_")?" · 发布时点与修订未验证，仅作代理分析":"");
const headings=["方案","胜 / 平 / 负","净期末中位数","最大回撤中位数","本金最大亏损中位数",...(year?["利润达标","且回撤合规","且本金合规"]:[]),"首日 / 延迟 / 未买","延迟后胜出","平均投入","最深回撤","期末亏损","胜过 D36","不重叠胜出","分段胜出",...(year?["同起点胜出"]:[])];
const ratio=z=>z[0]?z[1]+"/"+z[0]:"—";
const rows=a.map(r=>{
const name=names[r.rule]||(r.rule[0]==="W"?"等待回撤 "+r.rule.slice(1)+"%":r.rule.slice(1)+" 月定投");
const cells=[name,r.win+" / "+r.tie+" / "+(n-r.win-r.tie),(cap*r.end[1]/1e4).toFixed(2),pct(r.mdd),pct(r.loss),...(year?[r.profit[t],r.mdd_joint[t][b],r.loss_joint[t][b]].map(x=>x+"/"+n):[]),[n-r.late-r.miss,r.late,r.miss].join(" / "),r.late?r.lateWin+"/"+r.late:"—",pct(r.spent),pct(r.worst),r.cash_loss,r.beat36,ratio(r.segments.disjoint),ratio(r.segments[$("segment").value]),...(year?[ratio(r.segments.common8)]:[])];
return "<tr>"+cells.map(x=>"<td>"+x+"</td>").join("")+"</tr>";
});
$("panel").innerHTML="<b>"+blockName(k)+" · 金额单位为万 U</b><p>向右滚动查看成交、历史分段和稀疏抽样。"+(year?"同起点列固定使用全部期限均可完成的 34 个起点。":"")+"</p><article><table><thead><tr>"+headings.map(x=>"<th>"+x+"</th>").join("")+"</tr></thead><tbody>"+rows.join("")+"</tbody></table></article>";
}
$("filters").onchange=render;render();
</script></html>"""
for filename in sys.argv[1:]:
    path=Path(filename)
    d=json.loads(path.read_text())
    assert d['private']==(path.parent.name=='private')
    csv=path.with_suffix('.csv.gz')
    assert hashlib.sha256(csv.read_bytes()).hexdigest()==d['detail_sha256']
    data=pd.read_csv(csv)
    assert len(data)==d['trials'] and data.spent.between(0,1).all()
    groups=data.groupby(['block','capital','rule'])
    for k,rows in d['blocks'].items():
        for r in rows:
            g=groups.get_group((k,r['cap'],r['rule']))
            assert len(g)==r['n'] and int((g['first']==-1).sum())==r['miss']
            assert (g.mdd+1e-9>=g.loss).all() and int((g.delta>1e-10).sum())==r['win']
            r.update(late=int((g['first']>0).sum()),lateWin=int(((g['first']>0)&(g.delta>1e-10)).sum()))
    path.with_suffix('.html').write_text(template.replace('DATA,',json.dumps(d)+',').replace('CONFIG,',json.dumps(cfg,ensure_ascii=False)+','))
