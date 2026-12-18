(() => {
const reports=[
  {
    "org": "CryptoQuant",
    "date": "2026-12-16",
    "question": "跌破市场平均成本后，通常会持续多久？",
    "purpose": "把币价和实现价格放在一起，看跌破成本的深度、累计天数，以及有多少币处于亏损。",
    "finding": "在报告研究的三轮熊市中，币价在成本线下累计停留了 296、134 和 179 天。三轮的最低收盘价都出现在首次跌破成本线之后。",
    "note": "本机按连续 30 天站上成本线结束一轮。起点未知时累计天数留空。",
    "ids": [
      "btc",
      "realized_price",
      "duration_below_rp",
      "supply_in_loss"
    ],
    "title": "Bitcoin's Realized Price: How Deep Past Bear Markets Bottomed",
    "url": "https://cryptoquant.com/blog/6b22ac892c933f7607100f02-Bitcoins-Realized-Price-How-Deep-Past-Bear-Markets-Bottomed"
  },
  {
    "org": "Galaxy Research",
    "date": "2026-06-12",
    "question": "不同角度的信号，有多少同时指向底部？",
    "purpose": "用价格相对长期均价的位置、持币成本、转账盈亏和矿工算力交叉检查市场状态。",
    "finding": "发布时，13 项条件中有 4 项达到、2 项接近、7 项尚未达到。算力和部分价格趋势信号已出现，亏损转移等证据仍然有限。",
    "note": "下图展示看板已接入的指标。算力带用 30 日与 60 日均线的差幅表示；差幅穿过零线对应两线交叉。",
    "ids": [
      "btc",
      "mvrv",
      "realized_price",
      "mayer_multiple",
      "sopr",
      "hash_ribbons"
    ],
    "title": "Bitcoin May Not Have Bottomed Yet. Here’s Where the Data Says it Could.",
    "url": "https://www.galaxy.com/insights/research/bitcoin-four-year-cycle-where-is-the-bottom"
  },
  {
    "org": "ARK Invest",
    "date": "2021-10-30",
    "question": "币价偏离了持币成本吗？卖出压力有没有减弱？",
    "purpose": "用 MVRV 看价格相对成本的位置，再把盈利的币占比与 30 天波动率相乘，观察很多币被套时价格是否趋稳。",
    "finding": "ARK 提出，当盈利的币较少、价格波动也较小时，卖方可能逐渐减少。这是估值框架中的一种观察方法。",
    "note": "报告讨论了七项链上指标。此处展示普通 MVRV 和卖方衰竭；ARK 还讨论了波动率调整后的 MVRV。",
    "ids": [
      "btc",
      "mvrv",
      "seller_exhaustion"
    ],
    "title": "A Framework for Valuing Bitcoin",
    "url": "https://www.ark-invest.com/articles/analyst-research/valuing-bitcoin"
  },
  {
    "org": "Glassnode",
    "date": "2023-02-22",
    "question": "币价创新高时，持币人的盈利也创新高了吗？",
    "purpose": "对照价格、实现价格和 MVRV，看价格上涨时，市场平均成本是否也在上升。",
    "finding": "在对 2021 年双顶的分析中，价格走高而 MVRV 高点降低。持币成本上升，使整体盈利倍数低于前一次高点。",
    "note": "MVRV 约等于币价除以实现价格。三条线共同解释价格与成本的关系。",
    "ids": [
      "btc",
      "mvrv",
      "realized_price"
    ],
    "title": "Mastering the MVRV Ratio",
    "url": "https://research.glassnode.com/mastering-the-mvrv-ratio/"
  }
];

  const labels={btc:"BTC 价格",realized_price:"实现价格",duration_below_rp:"低于成本的累计天数",supply_in_loss:"亏损供应占比",mvrv:"MVRV 成本倍数",mayer_multiple:"梅耶倍数",sopr:"SOPR 转账盈亏倍数",hash_ribbons:"算力带差幅",seller_exhaustion:"卖方衰竭指标"};
  window.showCryptoQuant=async function(root,seriesFor){
    const report=reports.find(item=>item.org==="CryptoQuant");
    root.innerHTML='<a href="#studies">← 机构报告目录</a><header class="page-head"><div><small>CryptoQuant · '+report.date+'</small><h1>'+report.question+'</h1></div></header><section class="card study-card"><h2>报告发表时的研究结论</h2><p>2014–2015 年、2018–2019 年和 2022–2023 年三轮熊市中，BTC 收盘价低于实现价格的天数分别为 <b>296 天、134 天和 179 天</b>。三次都是先跌破成本线，后来才出现当轮最低收盘价。</p><a target="_blank" rel="noopener noreferrer" href="'+report.url+'">阅读 CryptoQuant 原报告 ↗</a></section><h2>用本机历史数据对照</h2><p>实现价格按每枚币上次转账时的价格估算成本。只有收盘低于成本的日子才累计；连续 30 天站上成本线才结束一轮。点击图中某一天，可在图下注解中查看当日情况。</p><p class="study-status"></p><div class="chart-box">正在加载图表…</div>';
    const chart=root.querySelector(".chart-box");
    const [price,cost,loss]=await Promise.all([DataStore.loadSeries("price"),seriesFor("realized_price"),seriesFor("supply_in_loss")]);
    if(location.hash!=="#studies/cryptoquant" || !chart.isConnected)return;
    if(!price?.points?.length||!cost?.points?.length||!loss?.points?.length){chart.textContent="数据暂未加载，请刷新重试。";return;}
    const priceDates=new Set(price.points.filter(([,value])=>value>0).map(([date])=>date));
    const lossDates=new Set(loss.points.filter(([,value])=>Number.isFinite(value)).map(([date])=>date));
    const lastCommon=cost.points.findLast(([date,value])=>value>0 && priceDates.has(date) && lossDates.has(date));
    root.querySelector(".study-status").textContent=lastCommon ? "看板同日数据截至 "+lastCommon[0]+"（UTC）" : "暂无共同观测日期。";
    Charts.renderOverlay(chart,price.points,cost.points,{id:"realized_price",name_zh:"实现价格",unit:"usd",reportLoss:loss.points},"onchain","both");
  };
  const slugs={"CryptoQuant":"cryptoquant","Galaxy Research":"galaxy","ARK Invest":"ark","Glassnode":"glassnode"};
  const fields={
    mayer_multiple:["梅耶倍数","ratio","#245ca1"],
    sopr:["SOPR 转账盈亏倍数","ratio","#835ca6"],
    hash_ribbons:["算力带差幅","percent","#167e70"],
    seller_exhaustion:["卖方衰竭指标","coefficient","#167e70"]
  };
  window.showInstitutionReport=async function(root,seriesFor,slug){
    if(slug==="cryptoquant")return window.showCryptoQuant(root,seriesFor);
    const report=reports.find(item=>slugs[item.org]===slug);
    root.innerHTML='<a href="#studies">← 机构报告目录</a><header class="page-head"><div><small>'+report.org+' · '+report.date+'</small><h1>'+report.question+'</h1></div></header><section class="card study-card"><h2>报告发表时的研究结论</h2><p>'+report.purpose+'</p><p>'+report.finding+'</p><a target="_blank" rel="noopener noreferrer" href="'+report.url+'">阅读 '+report.org+' 原报告 ↗</a></section><h2>用本机历史数据对照</h2><p>'+report.note+' 图下标注解读对应的日期。点击图中任一天可切换解读。</p><p class="study-status"></p><div class="chart-box">正在加载图表…</div>';
    const chart=root.querySelector(".chart-box");
    try{
      const data=Object.fromEntries(await Promise.all(report.ids.map(async id=>{
        const result=await (id==="btc"?DataStore.loadSeries("price"):seriesFor(id));
        return [id,(result?.points||[]).filter(([day,v])=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(v))];
      })));
      if(!chart.isConnected || location.hash!=="#studies/"+slug)return;
      const calendars=Object.values(data).map(rows=>new Set(rows.map(([day])=>day)));
      const common=data.mvrv.filter(([day])=>calendars.every(dates=>dates.has(day)));
      if(!common.length){chart.textContent="暂无同日可对照的数据。";return;}
      const extra=report.ids.filter(id=>fields[id]).map(key=>{
        const [label,unit,color]=fields[key];return {key,label,unit,color,points:data[key]};
      });
      root.querySelector(".study-status").textContent="看板同日数据截至 "+common.at(-1)[0]+"（UTC）";
      Charts.renderOverlay(chart,data.btc,common,{id:"mvrv",name_zh:"MVRV 成本倍数",unit:"ratio",thresholds:[{value:1,axisLabel:"1 倍 · 成本线"}],costPoints:data.realized_price,studySlug:slug,studySeries:extra},"onchain","both");
    }catch(error){chart.textContent="图表数据读取失败，请刷新重试。";}
  };
  window.showStudies=function(root){
    if(root.children.length)return;
    for(const report of reports){
      const link=document.createElement("a");
      link.className="card study-card study-report-link";
      link.href="#studies/"+slugs[report.org];
      link.innerHTML='<small>'+report.org+' · '+report.date+'</small><h2>'+report.question+'</h2><p>'+report.purpose+'</p><p><b>报告结论　</b>'+report.finding+'</p><strong>阅读报告与指标对照 →</strong>';
      root.append(link);
    }
  };
})();
