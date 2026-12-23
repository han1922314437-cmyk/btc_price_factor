import csv,json
from pathlib import Path
rows=list(csv.DictReader(open('grid.csv')))
assert len(rows)==2540
s="""<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>周期增强 G · 参数对照</title>
<style>body{font:15px/1.7 system-ui;color:#1c2432;max-width:980px;margin:5vh auto;padding:0 18px}small,p{color:#556477}h1{font-size:26px}select{padding:6px;border:1px solid #ced5de;background:white;border-radius:6px;font:inherit}label{display:inline-block;margin:4px 12px 4px 0}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;white-space:nowrap}td,th{text-align:right;padding:9px;border-bottom:1px solid #ebeff4}td:first-child,th:first-child{text-align:left}div{overflow:auto}em{color:#bd3949;font-style:normal}tr.pick{background:#e9f7f1}h2{margin-top:28px;font-size:18px}</style>
<small>BTC 研究　/　2016-03 至 2026-12</small><h1>市场周期增强 G · 参数对照</h1>
<p>本金 100 万美元。联合达标要求持有期复合年化至少 20%，且日收盘最大回撤不超过 30%。窗口按月起算，相邻窗口重叠。红色表示超过回撤限制。</p>
<label>情景 <select id="case"><option value="5,1">5 年 · 次日</option><option value="5,3">5 年 · 延迟 3 天</option><option value="5,7">5 年 · 延迟 7 天＋双倍成本</option><option value="3,1">3 年 · 次日</option><option value="1,1">1 年 · 次日</option></select></label>
<label>现金年化 <select id="apr"><option>3</option><option>2</option><option>1</option><option>0</option></select>%</label>
<label>预警分位 <select id="rank"><option>80</option><option>85</option><option>90</option><option>95</option></select></label>
<label>退出 <select id="ma"><option value="50">50 日线</option><option value="100">100 日线</option><option value="150">150 日线</option><option value="200">200 日线</option><option value="0">立即</option></select></label>
<div><table><thead><tr><th>每档增量</th><th>联合达标</th><th>年化中位数</th><th>最差回撤</th><th>最大本金亏损</th><th>超限次数</th></tr></thead><tbody></tbody></table></div>
<h2>如何读表</h2><p>前两行是相同现金和成本假设下的对照。浅绿行标记 3.75 个百分点研究候选。最大本金亏损相对初始资金计算，最大回撤相对账户此前峰值计算。</p>
<h2>规则与限制</h2><p>基础目标为 20% 除以前日 30 天年化波动率，最多 50%，未站上 200 日均线则减半。四档分别对应 MVRV 低于 1、底部两项或三项达标、已启动后出现深度熊市复苏正式确认。阶段可跳级，总目标上限 50%。月初或阶段变化时调整，首次以外偏差不足一个百分点跳过。预警后等收盘价下穿指定均线，再撤销所有额外仓位。分位使用此前约四年 MVRV 数据。</p>
<p>本地 replay.json、bottom_history.json、recovery.json 历史存档。单边 0.1% 加市场冲击，闲置现金按假设年化每日复利。延迟仅用于新增信号。没有还原发布时点、历史修订、实际赎回延迟和税费。仅两次主要底部事件，筛选结果未经过独立样本外验证。</p>
<script>const data=DATA;const val=id=>document.getElementById(id).value;const pct=v=>(100*v).toFixed(2)+'%';
function render(){const rows=data.filter(x=>x.years+','+x.delay===val('case')&&x.apr===val('apr'));const base=rows.find(x=>x.step==='0'),old=rows.find(x=>x.step==='2.5'&&x.rank==='90'&&x.ma==='200');document.querySelector('tbody').innerHTML=[base,old,...rows.filter(x=>x.rank===val('rank')&&x.ma===val('ma'))].map((x,i)=>'<tr class="'+(x.step==='3.75'?'pick':'')+'"><td>'+(['底仓＋趋势仓','原 G · 2.5 / 90 / 200'][i]||x.step+' 个百分点')+'</td><td>'+x.hits+' / '+x.n+'</td><td>'+pct(x.median)+'</td><td>'+(x.over30==='0'?pct(-x.worstDD):'<em>'+pct(-x.worstDD)+'</em>')+'</td><td>'+pct(x.maxLoss)+'</td><td>'+x.over30+'</td></tr>').join('')}
document.onchange=render;render()</script></html>"""
Path('G.html').write_text(s.replace('DATA',json.dumps(rows)))
