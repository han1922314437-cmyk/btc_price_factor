import React from "react";
import { createRoot } from "react-dom/client";
import { Area, Bar, Brush, Curve, LineChart, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip } from "./chart";

const axes = window.ChartAxes;

// Only omit calendar padding when drawing a segment. Tooltip values remain the source observations.
function observationCurve({points, pathRef, ...props}) {
  return <Curve {...props} pathRef={pathRef} points={points.filter(p => !p.payload?.betweenObservations)}/>;
}

const businessDayFactors = new Set(["usd_broad", "real_yield_10y", "etf_flow_20d"]);

// Additional non-quotation dates for the Treasury series within the local history.
const treasurySpecialClosures = new Set([
  "2016-03-25", "2017-04-14", "2018-03-30", "2018-12-05", "2019-04-19",
  "2020-04-10", "2022-04-15", "2024-03-29", "2025-04-18"
]);

function isTreasuryClosure(date) {
  const d = new Date(date);
  const weekday = d.getUTCDay(), day = d.getUTCDate(), month = d.getUTCMonth() + 1;
  if (weekday === 0 || weekday === 6 || treasurySpecialClosures.has(date)) return true;
  const monday = weekday === 1;
  if (monday && (([1, 2].includes(month) && day >= 15 && day <= 21)
    || (month === 5 && day >= 25) || (month === 9 && day <= 7)
    || (month === 10 && day >= 8 && day <= 14))) return true;
  if (month === 11 && weekday === 4 && day >= 22 && day <= 28) return true;
  const observed = (holiday, friday = true) => day === holiday
    || (monday && day === holiday + 1) || (friday && weekday === 5 && day === holiday - 1);
  return (month === 1 && observed(1, false)) || (month === 7 && observed(4))
    || (month === 11 && observed(11, false)) || (month === 12 && observed(25))
    || (month === 6 && d.getUTCFullYear() >= 2022 && observed(19));
}

function isScheduledGap(from, to, factor) {
  const a = new Date(from), b = new Date(to);
  const days = (b - a) / axes.day;
  if (factor.frequency === "monthly") {
    return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth() === 1;
  }
  if (factor.frequency === "weekly") return days <= 7;
  if (!businessDayFactors.has(factor.id)) return false;
  // Weekends have no observation. Keep a break for an absent weekday unless the source supplies it.
  for (let t = +a + axes.day; t < +b; t += axes.day) {
    if (factor.id === "real_yield_10y" && isTreasuryClosure(new Date(t).toISOString().slice(0, 10))) continue;
    const weekday = new Date(t).getUTCDay();
    if (weekday !== 0 && weekday !== 6) return false;
  }
  return true;
}

// NYSE Group 2024–2026 full-day closures, including the January 2025 national day of mourning.
const nyseHolidays = new Set((
  "2024-01-01 2024-01-15 2024-02-19 2024-03-29 2024-05-27 2024-06-19 2024-07-04 2024-09-02 2024-11-28 2024-12-25 " +
  "2025-01-01 2025-01-09 2025-01-20 2025-02-17 2025-04-18 2025-05-26 2025-06-19 2025-07-04 2025-09-01 2025-11-27 2025-12-25 " +
  "2026-01-01 2026-01-19 2026-02-16 2026-04-03 2026-05-25 2026-06-19 2026-07-03 2026-09-07 2026-11-26 2026-12-25"
).split(" "));
function isEquityClosure(date) {
  const day = new Date(date).getUTCDay();
  return day === 0 || day === 6 || nyseHolidays.has(date);
}

function markCrosses(rows, fast, slow, days) {
  let side = 0, previous = 0;
  for (const row of rows) {
    if (![row[fast], row[slow]].every(Number.isFinite)) {
      side = 0;
      continue;
    }
    const diff = row[fast] - row[slow];
    const next = Math.abs(diff) < 1e-9 ? 0 : Math.sign(diff);
    if (side && next && side !== next) {
      const up = next > 0;
      row[slow + "Cross"] = {
        date: row.date, up, fraction: previous / (previous - diff),
        title: up ? "算力金叉" : "算力死叉",
        text: days + " 日均线从" + (up ? "下方穿到" : "上方穿到") + " " + days * 2 + " 日均线" +
          (up ? "上方" : "下方") + "。最近 " + days + " 天的平均算力" +
          (up ? "高于" : "低于") + "此前 " + days + " 天，" + (days === 30 ? "短期" : "长期") +
          "算力趋势转" + (up ? "强" : "弱") + "。这不代表 BTC 价格一定会" + (up ? "涨" : "跌") + "。"
      };
    }
    if (next) side = next;
    previous = next ? diff : 0;
  }
}

function crossingCurve({points, ...props}, key, show) {
  const placed = [];
  return <g><Curve {...props} points={points}/>
    {points.map((point, i) => {
      const event = point.payload?.[key + "Cross"];
      if (!event || !i) return null;
      const prev = points[i-1];
      const x = prev.x + event.fraction * (point.x - prev.x);
      const y = prev.y + event.fraction * (point.y - prev.y);
      let offset = event.up ? -8 : 8;
      while (placed.some(p => Math.abs(p.x-x)<14 && Math.abs(p.y-y-offset)<14)) offset += event.up ? -15 : 15;
      placed.push({x,y:y+offset});
      const reveal = () => show(old => old?.key === key && old.date === event.date ? old : {...event, key, right: x < points.at(-1).x / 2});
      return <g key={event.date} className="ribbon-cross" transform={`translate(${x},${y})`}
        tabIndex={0} role="img" aria-label={event.date + " " + event.title + " " + event.text}
        style={{cursor:"help", pointerEvents:"all"}} onPointerEnter={reveal} onPointerLeave={() => show(null)}
        onFocus={reveal} onBlur={() => show(null)}>
        <g transform={`translate(0,${offset})`}>
        {Math.abs(offset)>8 && <line x1={0} x2={0} y1={-offset} y2={0} stroke="#888" strokeDasharray="2 2" pointerEvents="none"/>}
        <circle r={7} fill="transparent"/>
        <path d="M0 -6 L6 5 H-6 Z" transform={event.up ? undefined : "rotate(180)"}
          fill={event.up ? "#15803d" : "#dc2626"} stroke="white" strokeWidth={1.2}/></g>
      </g>;
    })}
  </g>;
}

function Readout({ active, label, payload, series, format }) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return <div className="detail-readout"><b>{label ?? row.date}</b>
    {series.map(({ key, label, color, unit }) => <div key={key}>
      <i style={{ background: color }} />{label}
      <strong>{row[key] == null ? (key === "factor" && row.closed ? "休市" : "缺数") : format(row[key], unit)}</strong>
    </div>)}
    {row.days !== undefined && <div>累计低于成本<strong>{row.partial?"至少 ":""}{row.days==null?"未知":row.days+" 天"}</strong></div>}
  </div>;
}

const signalTypes = [
  ["顶背离","#dc2626","▼"], ["底背离","#15803d","▲"],
  ["跌破成本线","#c45b08","◆"], ["收复成本线","#2563eb","◆"]
];
const costLine = {key:"rp",label:"实现价格（美元）",color:"#08918c",unit:"usd"};

const rpTypes = [
  ["跌破成本线","#c65d0a","▼"], ["重新站上","#2563eb","▲"],
  ["站稳 30 天","#15803d","◆"], ["最大折价","#dc2626","◆"]
];

function costHistory(rows) {
  let episode=null, side=0;
  const daily = window.CostHistory.build(rows.map(r=>[r.date,r.btc]),rows.map(r=>[r.date,r.factor]));
  const events=[], rounds=[];
  for (const [index,r] of rows.entries()) {
    const day = daily[index];
    r.rp=r.factor;
    r.factor=null;
    r.days=null;
    if (!(r.btc>0 && r.rp>0)) {
      if (episode) episode.incomplete=true;
      episode=null;
      side=0;
      continue;
    }
    r.factor=100*(day.ratio-1);
    r.band=[Math.min(r.btc,r.rp),r.rp];
    const next=Math.sign(r.factor);
    if (next && side && next!==side) events.push({r,type:next<0?0:1,text:next<0?
      "收盘价跌到市场平均成本下方，今天计入折价天数。":"收盘价重新高于市场平均成本。连续站上 30 天才结束本轮。"});
    if (next) side=next;
    if (next<0) {
      if (!episode) {
        episode={start:r.date,days:0,low:r,partial:day.days===null};
        rounds.push(episode);
      }
      episode.days++;
      if (r.factor<episode.low.factor) episode.low=r;
    }
    r.days=day.days ?? day.visibleDays;
    r.partial=day.days===null && day.visibleDays!==null;
    if (day.endedDays!==null) {
      if (episode) {
        episode.end=r.date;
        events.push({r,type:2,text:"连续 30 天收在实现价格上方，本轮结束。"+(episode.partial?"可见区间内至少累计 ":"本轮最终累计 ")+day.endedDays+" 天低于成本。当天的当前轮次计数归零。"});
      }
      episode=null;
    }
  }
  for (const e of rounds) if (!e.partial && !e.incomplete) {
    events.push({r:e.low,type:3,text:(e.end?"本轮最大折价。":"截至目前本轮最大折价，后续可能更新。")+"该标记按整轮数据回看确定。"});
  }
  events.forEach(e=>{e.cost=true;});
  return {events,rounds};
}

const cryptoQuantReturnRows = [
  ["所有日期（基线）","5,463","+3.0%","+9.9%","+83.6%","70%"],
  ["高于实现价格","4,786","+2.7%","+9.6%","+76.5%","66%"],
  ["低于实现价格 0% 至 10%","263","−1.0%","−2.7%","+53.6%","98%"],
  ["低于实现价格 10% 至 20%","313","+3.8%","+26.9%","+130.6%","100%"],
  ["低于实现价格超过 20%","101","+10.6%","+10.1%","+96.3%","100%"]
];

function CryptoQuantReturns() {
  return <section aria-labelledby="cq-realized-returns">
    <h3 id="cq-realized-returns">不同成本折价下，BTC 后来涨了多少？</h3>
    <p>CryptoQuant 研究统计 · 2012-01-01 至 2026-12-15</p>
    <div className="pct-scroll">
      <table className="pct-table">
        <thead><tr>{["收盘价相对实现价格","天数","30 天收益中位数","90 天收益中位数","365 天收益中位数","365 天后上涨的比例"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{cryptoQuantReturnRows.map(([band,...values])=><tr key={band}>
          <th scope="row">{band}</th>{values.map((value,index)=><td key={index}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <small>天数是落在该区间的日线数。各列收益只统计后续数据满 30、90 或 365 天的样本。相邻样本的观察期会重叠。 <a href="https://cryptoquant.com/blog/6b22ac892c933f7607100f02-Bitcoins-Realized-Price-How-Deep-Past-Bear-Markets-Bottomed" target="_blank" rel="noopener noreferrer">CryptoQuant 原报告 ↗</a></small>
  </section>;
}

function CostSummary({data,rounds}) {
  const last=data.findLast(r=>Number.isFinite(r.factor));
  if (!last) return null;
  const past=data[data.indexOf(last)-30];
  const change=(x,y)=>x===y?"持平":(x>y?"上涨":"下跌")+Math.abs(100*(x/y-1)).toFixed(2)+"%";
  const local=rounds.filter(e=>!e.partial && !e.incomplete);
  const records=[["2014–2015","−41.6%",296],["2018–2019","−30.6%",134],["2022–2023","−24.0%",179],
    ...local.map(e=>[(e.end?e.start+" 至 "+e.end:"本轮 · "+e.start+" 起"),e.low.factor.toFixed(2)+"%",e.days])];
  return <section className="cost-summary" style={{fontSize:14,lineHeight:1.7,userSelect:"text"}} onPointerDown={e=>e.stopPropagation()}>
    <h3>历轮跌破成本线对照</h3>
    <table style={{width:"100%",fontVariantNumeric:"tabular-nums",borderCollapse:"collapse"}}>
      <thead><tr>{["周期","最大折价","累计低于成本"].map((x,i)=><th key={x} style={{textAlign:i?"right":"left"}}>{x}</th>)}</tr></thead>
      <tbody>{records.map(([name,low,days],i)=><tr key={name} style={{borderTop:"1px solid var(--border)",background:i>=3?"#0d948810":undefined}}>
        <td style={{padding:"6px 0"}}>{name}</td><td align="right">{low}</td><td align="right">{days} 天</td></tr>)}</tbody>
    </table>
    <small>前三轮来自 <a href="https://cryptoquant.com/blog/6b22ac892c933f7607100f02-Bitcoins-Realized-Price-How-Deep-Past-Bear-Markets-Bottomed" target="_blank" rel="noopener noreferrer">CryptoQuant 原报告 ↗</a>。本机按同日 BTC 收盘价和实现价格计算，只列起点可确认的轮次。连续 30 天高于成本线才结束一轮。</small>
    <CryptoQuantReturns/>
    <h3>截至 {last.date}</h3>
    <p>{past?.btc>0 && past.rp>0 && <>过去 30 天，BTC 价格{change(last.btc,past.btc)}，市场平均成本{change(last.rp,past.rp)}。</>}
      BTC 收盘价为 ${last.btc.toLocaleString("en-US")}，市场平均成本为 ${last.rp.toLocaleString("en-US")}。
      <b>{last.factor===0?"币价与成本持平。":"币价比成本"+(last.factor<0?"低":"高")+Math.abs(last.factor).toFixed(2)+"%。"}</b>
      {local.at(-1) && !local.at(-1).end && <>本轮累计有 {local.at(-1).days} 天收在成本线下，最大折价出现在 {local.at(-1).low.date}。</>}
    </p>
  </section>;
}

function mvrvEvents(rows) {
  const events = [];
  const previous = [null,null];
  let side = 0, run = 0;
  rows.forEach((r,i) => {
    if (!(r.factor > 0)) side = 0;
    else if (r.factor !== 1) {
      const next = Math.sign(r.factor - 1);
      if (side && next !== side) events.push({r,type:next < 0 ? 2 : 3,
        text:next < 0 ? "MVRV 跌到 1 以下，市场整体转为账面亏损。" : "MVRV 回到 1 以上，市场整体恢复账面盈利。"});
      side = next;
    }
    if (!(r.btc > 0 && r.factor > 0)) {
      run = 0;
      previous.fill(null);
      return;
    }
    if (++run < 61) return;
    const pivot = rows[i-30];
    const window = rows.slice(i-60,i+1);
    [1,-1].forEach((sign,type) => {
      if (!window.every(x => x === pivot || sign*(pivot.btc-x.btc)>0)) return;
      const old = previous[type];
      previous[type] = pivot;
      if (!old || sign*(pivot.btc-old.btc)<=0 || sign*(pivot.factor-old.factor)>0) return;
      events.push({r:pivot,type,text:"相比 " + old.date + (type ?
        " 的低点，币价更低，MVRV 却没有更低。价格相对成本的比值没有继续下降。" :
        " 的高点，币价更高，MVRV 却没有更高。市场平均成本也在上升。") + "确认于 " + r.date + "。"});
    });
  });
  return events;
}

const lossTypes = [["被套占比最高","#b43c36","▲"],["被套占比最低","#18786b","▼"],["被套占比持平","#475569","◆"]];
function lossAnnotations(rows) {
  const paired=rows.filter(r=>r.btc>0 && Number.isFinite(r.factor));
  if (!paired.length) return [];
  const start=paired[0];
  const high=paired.reduce((a,b)=>a.factor>=b.factor?a:b);
  const low=paired.reduce((a,b)=>a.factor<=b.factor?a:b);
  const selected=high.factor===low.factor?[[high,2]]:[[high,0],[low,1]];
  return selected.map(([r,type])=>{
    const priceChange=100*(r.btc/start.btc-1);
    const lossChange=r.factor-start.factor;
    const comparison=r===start?"这天也是区间内第一天有两项数据的日期。":
      "与 "+start.date+" 相比，币价"+(priceChange===0?"持平":(priceChange>0?"上涨 ":"下跌 ")+Math.abs(priceChange).toFixed(2)+"%")+
      "。每 100 枚 BTC 中，被套的币"+(lossChange===0?"数量持平":(lossChange>0?"多了约 ":"少了约 ")+Math.abs(lossChange).toFixed(1)+" 枚")+"。";
    return {r,type,loss:true,text:"当天每 100 枚 BTC 中，约 "+Math.round(r.factor)+" 枚比各自上次转账时便宜。"+comparison};
  });
}
const oiTypes = [["币价跌 · 持仓量增","#6d28d9","▲"],["币价跌 · 持仓量减","#b45309","▼"]];
const oiValues = [
  {key:"oiUsd",label:"未平仓金额（美元）",unit:"usd",color:"#667085"},
  {key:"oiBtc",label:"折合 BTC 的未平仓量",unit:"btc",color:"#6d28d9"}
];
const pctMove = (before,after)=>100*(after/before-1);
const changeWords = (change, noun = "变动") => Math.abs(change)<0.005 ? "基本持平"
  : (change>0 ? (noun==="数量"?"增加 ":"上涨 ") : (noun==="数量"?"减少 ":"下跌 ")) + Math.abs(change).toFixed(2)+"%";

function oiAnnotations(rows) {
  const markers = [null,null];
  for (let i=1;i<rows.length;i++) {
    const prior=rows[i-1], row=rows[i];
    if (!(prior.oiBtc>0 && row.oiBtc>0) || prior.oiSource!==row.oiSource || row.btc>=prior.btc) continue;
    const priceMove=pctMove(prior.btc,row.btc);
    const amountMove=pctMove(prior.oiUsd,row.oiUsd);
    const positionMove=pctMove(prior.oiBtc,row.oiBtc);
    if (Math.abs(positionMove)<1) continue;
    const type=positionMove>0?0:1;
    if (markers[type] && markers[type].priceMove<=priceMove) continue;
    markers[type]={r:row,type,oi:true,priceMove,text:
      "相比 "+prior.date+"，币价"+changeWords(priceMove)+"，美元持仓"+changeWords(amountMove,"数量")+
      "，折合 BTC 的持仓量"+changeWords(positionMove,"数量")+"。"};
  }
  return markers.filter(Boolean);
}

function OiReading({rows}) {
  const valid=rows.filter(row=>row.oiBtc>0);
  if(!valid.length) return <aside className="chart-reading">所选区间没有可对齐的价格与持仓金额。</aside>;
  const first=valid[0],last=valid.at(-1);
  const start=first.date, end=last.date;
  const sameDay=start===end;
  const price= pctMove(first.btc,last.btc);
  const amount= pctMove(first.oiUsd,last.oiUsd);
  const position= pctMove(first.oiBtc,last.oiBtc);
  const divergence=amount*position<0
    ? "美元金额和折合 BTC 的数量走向相反，币价变化会改变同一笔持仓折算成美元的大小。"
    : "想看还有多少合约开着，可以先看折合 BTC 的数量，再对照美元金额。";
  return <aside className="chart-reading window-reading">
    <b>价格和持仓一起怎么看？</b>
    <p><strong>{sameDay ? end+"，未平仓合约折合约 "+Math.round(last.oiBtc).toLocaleString("zh-CN")+" 枚 BTC。"
      : start+" 至 "+end+"，币价"+changeWords(price)+"，未平仓金额"+changeWords(amount,"数量")+"，折合 BTC 的持仓量"+changeWords(position,"数量")+"。"}</strong></p>
    <p>{sameDay ? "把美元持仓金额除以同一时点的币价，就能估算持仓折合多少枚 BTC。" : divergence} 范围为 OKX BTC-USDT 永续合约。</p>
  </aside>;
}

function chartSignalTypes(event) {
  if(event.minimum) return [["MVRV 历史最低","#7c3aed","●"]];
  if(event.loss) return lossTypes;
  if(event.oi) return oiTypes;
  return event.cost ? rpTypes : signalTypes;
}

function SignalDot({cx,cy,event,panel,show,labelOnLeft}) {
  const [label,color,symbol] = chartSignalTypes(event)[event.type];
  const reveal = () => show(old => old?.event === event && old.panel === panel ? old : {event,panel});
  return <g className={event.oi?"oi-event":event.loss?"loss-event":event.cost?"rp-event":"mvrv-event"} tabIndex={0} role="img" aria-label={event.r.date+" "+label+" "+event.text}
    transform={`translate(${cx},${cy+(event.cost && event.type===0?-12:0)})`} style={{cursor:"help",pointerEvents:"all"}}
    onPointerEnter={reveal} onPointerLeave={()=>show(null)} onFocus={reveal} onBlur={()=>show(null)}>
    <circle r={9} fill="transparent"/>
    {event.minimum ? <>
      <circle r={5} fill={color} stroke="white" strokeWidth={1.5}/>
      {panel==="factor" && <text x={labelOnLeft?-10:10} y={-9} textAnchor={labelOnLeft?"end":"start"}
        fill={color} fontSize={12} fontWeight={600} stroke="white" strokeWidth={3} paintOrder="stroke" pointerEvents="none">
        最低 {event.r.factor.toFixed(3)} 倍
      </text>}
    </> : <path d={event.type>1 ? "M0 -7 L7 0 L0 7 L-7 0 Z" : "M0 -7 L7 6 H-7 Z"}
      transform={symbol==="▼" ? "rotate(180)" : undefined} stroke="white" strokeWidth={1.5} fill={color}/>}
    {event.oi && panel==="factor" && <text x={labelOnLeft?-10:10} y={-10} textAnchor={labelOnLeft?"end":"start"}
      fill={color} fontSize={11} fontWeight={600} stroke="white" strokeWidth={3} paintOrder="stroke" pointerEvents="none">{label}</text>}
  </g>;
}

function SignalInfo({event,right}) {
  const {r,type,text}=event;
  const [label,color,symbol]=chartSignalTypes(event)[type];
  const money=n=>n>0 ? "$"+n.toLocaleString("en-US",{maximumFractionDigits:2}) : "缺数";
  return <div role="tooltip" className="detail-readout" style={{position:"absolute",top:28,[right?"right":"left"]:3,
    width:"min(275px, 80%)",zIndex:8,pointerEvents:"none",lineHeight:1.55}}>
    <b style={{color}}>{symbol} {label} · {r.date}</b>
    <div>BTC 价格<strong>{money(r.btc)}</strong></div>
    {!event.loss && !event.oi && <div>市场平均成本（实现价格）<strong>{money(r.rp)}</strong></div>}
    {event.oi ? <>
      <div>合约持仓<strong>{money(r.oiUsd)}</strong></div>
      <div>折合 BTC<strong>{r.oiBtc.toLocaleString("zh-CN",{maximumFractionDigits:2})} BTC</strong></div>
      <div>持仓占市值比<strong>{r.factor.toFixed(4)}%</strong></div>
    </> : event.loss ? <div>被套占比<strong>{r.factor.toFixed(2)}%</strong></div> : event.cost ? <div>累计低于成本<strong>{r.partial?"至少 ":""}{r.days??"—"} 天</strong></div> : <div>MVRV<strong>{r.factor} 倍</strong></div>}
    {r.rp>0 && r.btc>0 && <div>币价比成本{r.btc>=r.rp?"高":"低"} {Math.abs(100*(r.btc/r.rp-1)).toFixed(2)}%</div>}
    {text}
  </div>;
}

function StudyReading({slug,rows,data,date}) {
  const row=rows.find(r=>r.date===date) || rows.findLast(r=>Number.isFinite(r.factor));
  if(!row || !Number.isFinite(row.factor)) return <aside className="chart-reading">这一天缺少共同观测数据。</aside>;
  const weekAgo=new Date(Date.parse(row.date)-7*86400000).toISOString().slice(0,10);
  const prior=data.find(r=>r.date===weekAgo && Number.isFinite(r.factor));
  const move=(a,b)=>a>b?"上升":a<b?"下降":"持平";
  return <aside className="chart-reading"><b>截至 {row.date} 的市场情况</b>
    <p>按全网平均链上成本折算，成本为 100 美元的 BTC，当天值 {(100*row.factor).toFixed(2)} 美元。</p>
    {slug==="galaxy" && <p>币价相当于过去 200 天均价的 {(row.mayer_multiple*100).toFixed(1)}%。当天转账的币，上次转账时每值 100 美元，这次值 {(row.sopr*100).toFixed(2)} 美元。
    {row.hash_ribbons<0?"近期矿机投入的算力也比前一个月少。":row.hash_ribbons>0?"近期矿机投入的算力比前一个月多。":"最近两个 30 天的算力均值持平。"}
    {row.factor<1 && row.sopr<1?"整体持币成本和转账数据都显示亏损。":(row.factor-1)*(row.sopr-1)<0?"持有的币和当天转手的币，整体盈亏方向不同。":""}</p>}
    {slug==="ark" && <p>卖方衰竭读数是 {row.seller_exhaustion.toFixed(5)}。{prior && Number.isFinite(prior.seller_exhaustion) && "比一周前"+move(row.seller_exhaustion,prior.seller_exhaustion)+"。"}ARK 把赚钱的币占比和价格波动相乘。读数下降时，要结合这两个数看，才能分清是被套的币变多了，还是币价变稳了。</p>}
    {slug==="glassnode" && <p>当天一枚 BTC 的收盘价为 ${row.btc.toLocaleString("en-US")}，平均成本约为 ${row.rp.toLocaleString("en-US")}。
    {prior && Number.isFinite(prior.rp) && "与一周前相比，币价"+move(row.btc,prior.btc)+"，平均成本"+move(row.rp,prior.rp)+"，每单位成本对应的币值"+move(row.factor,prior.factor)+"。"}
    </p>}
  </aside>;
}

function WindowReading({factor, rows, cost}) {
  let valid = rows.filter(r => Number.isFinite(r.factor));
  if (factor.archiveCvd && valid.length) {
    const lastIndex = rows.lastIndexOf(valid.at(-1));
    const gap = rows.slice(0,lastIndex).findLastIndex(r => !Number.isFinite(r.factor));
    valid = rows.slice(gap+1,lastIndex+1);
  }
  if (!valid.length) return <aside className="chart-reading">所选区间暂无有效读数。</aside>;
  const first = valid[0], last = valid.at(-1);
  const value = last.factor, change = value - first.factor;
  const n = (x, digits=2) => x.toLocaleString("zh-CN",{maximumFractionDigits:digits});
  const relative = (a,b) => a>b?"高于":a<b?"低于":"等于";
  const direction = x => x>0?"增加":x<0?"减少":"变化";
  const daysUnder = x => valid.filter(r=>r.factor<x).length;
  let meaning, message;
  switch(factor.id) {
    case "mvrv":
      meaning="把每枚币上次转账时的价格当作它的成本。合起来看，当时值 100 美元的币，到 "+last.date+" 值 "+n(value*100)+" 美元。"+(value<1?"按这个算法，持币的人整体还在亏钱。":value>1?"按这个算法，持币的人整体还有赚头。":"整体刚好回到成本价。");
      message = "共有 "+daysUnder(1)+" 天 MVRV 低于 1。期末为 "+n(value,4)+" 倍，BTC "+relative(value,1)+"市场平均成本"+(value===1?"":"约 "+n(Math.abs(value-1)*100)+"%")+"。";
      break;
    case "realized_price":
      if (cost) {
        const position=value<0?"低于":value>0?"高于":"等于";
        const balance=value<0?"浮亏":value>0?"浮盈":"盈亏平衡";
      meaning="这条成本线，是用每枚币上次转账时的价格算出的平均数。"+last.date+"，一枚 BTC 的价格与这条成本线相比，"+(value<0?"便宜 "+n(last.rp-last.btc)+" 美元。":value>0?"贵 "+n(last.btc-last.rp)+" 美元。":"刚好持平。")+"按平均水平算，成本为 100 美元的币，当天值 "+(100+value).toFixed(2)+" 美元。";
      } else meaning="按每枚币上次转账时的价格估算，全网平均成本"+(change>0?"抬升，意味着币上次转账时的平均价格更高了。":change<0?"下降，意味着币上次转账时的平均价格更低了。":"在区间两端持平。");
      message = cost ? "共有 "+daysUnder(0)+" 天币价低于实现价格。"+last.date+" 收盘价为 $"+n(last.btc)+"，平均成本为 $"+n(last.rp)+"，平均每枚相差 $"+n(Math.abs(last.btc-last.rp))+"。" : "全网平均成本从 $"+n(first.factor)+" 变为 $"+n(value)+"。";
      break;
    case "mayer_multiple":
      meaning="把过去 200 天每天的收盘价加起来取平均。按这个均价原本值 100 美元的 BTC，到 "+last.date+" 值 "+n(value*100)+" 美元。"+(value<1?"买同样多的币，比过去大半年的平均价便宜。":value>1?"买同样多的币，比过去大半年的平均价贵。":"当天价格正好等于这段时间的均价。");
      message = "共有 "+daysUnder(1)+" 天币价低于 200 日均价。期末倍数为 "+n(value,3)+"，币价"+relative(value,1)+"同期均价"+(value===1?"":"约 "+n(100*Math.abs(value-1))+"%")+"。";
      break;
    case "sopr": {
      const difference=100*(value-1);
      meaning=difference===0
        ? last.date+" 转账的那批 BTC，合起来和上次转账时一样值钱。"
        : last.date+" 转账的那批 BTC，合起来比各自上次转账时"+(difference<0?"少值 ":"多值 ")+n(Math.abs(difference))+"%。上次每值 100 美元，这次转账时约值 "+(100*value).toFixed(2)+" 美元。";
      message="下图的 1 倍线表示两次转账时一样值钱。线下表示这批币更便宜，线上表示更值钱。比如把 BTC 转到自己的另一个钱包，即使一枚都没卖，这次转账也会计入。所选区间有 "+daysUnder(1)+" 天，转账的币整体比上次更便宜。";
      break;
    }
    case "supply_in_loss":
      meaning="假设把流通中的 BTC 按每 100 枚来数。区间开始时，约 "+Math.round(first.factor)+" 枚比各自上次转账时便宜，到 "+last.date+" 约有 "+Math.round(value)+" 枚。"+(change>0?"跟开始时相比，被套的币占比变大了。":change<0?"处于账面亏损的币占比变小了。":"开始和结束时，被套的币占比相同。");
      message = "浮亏供应从 "+n(first.factor)+"% 变为 "+n(value)+"%，"+direction(change)+" "+n(Math.abs(change))+" 个百分点。期末每 100 枚流通 BTC 中，约 "+Math.round(value)+" 枚处于浮亏。";
      break;
    case "seller_exhaustion": {
      meaning="这张图想看的是：很多币已经被套，币价有没有慢慢稳下来？";
      message="要回答这个问题，需要同时看到被套的币有多少，以及币价每天的涨跌有多大。";
      if (last.vol>0) {
        const endShare=value/last.vol;
        const inLoss=Math.round(100*(1-endShare));
        const priceMove="最后一天往前看 30 天，价格每天的涨跌幅度用一个数来衡量，约为 "+n(100*last.vol)+"%。";
        if (first.date===last.date || !(first.vol>0)) {
          message="每 100 枚 BTC，约有 "+inLoss+" 枚被套。"+priceMove+"选一段时间，就能比较币价有没有变稳。";
        } else {
          meaning=last.vol>first.vol ? "币价比区间开始时更容易大涨大跌，还没看到价格变稳。" :
            last.vol<first.vol ? "币价比区间开始时稳了一些。"+(endShare<0.5?"这时超过一半的币仍被套，值得继续观察卖压是否减弱。":"") :
            "区间开始和结束时，币价每天的涨跌幅度差不多。";
          const startLoss=Math.round(100*(1-first.factor/first.vol));
          message="按每 100 枚 BTC 算，被套的币从约 "+startLoss+" 枚变为 "+inLoss+" 枚。同期，衡量每天涨跌大小的数字从 "+n(100*first.vol)+"% 变为 "+n(100*last.vol)+"%。这里的“被套”，指币价比这枚币上次转账时低。";
        }
      }
      break;
    }
    case "hash_ribbons":
      meaning="算力是全网矿机挖 BTC 时合起来能做多少计算。最近 30 天，矿机平均每天完成的计算量"+(last.fast<last.slow?"比前一个月少，挖矿用的总算力在减弱。":last.fast>last.slow?"比前一个月多，挖矿用的总算力在增强。":"和前一个月一样。");
      message = "期末 30 日算力为 "+n(last.fast)+" EH/s，"+relative(last.fast,last.slow)+" 60 日均值 "+n(last.slow)+" EH/s。区间内短周期均线发生 "+valid.filter(r=>r.slowCross).length+" 次交叉。";
      if(Number.isFinite(last.ma180)&&Number.isFinite(last.ma90))message+="同期 90 日均线"+relative(last.ma90,last.ma180)+" 180 日均线。";
      break;
    case "oi_market_cap_ratio":
      meaning="把所有流通 BTC 的总价值按每 1 万美元折算。在 OKX 这份合约里，还开着、没结束的合约金额从约 "+n(first.factor*100)+" 美元变成 "+n(value*100)+" 美元。"+(change>0?"跟 BTC 市场的规模相比，合约交易占的分量更大了。":change<0?"跟 BTC 市场的规模相比，合约交易占的分量变小了。":"合约金额占整个 BTC 市场的比例和开始时一样。");
      message = "OKX 合约持仓占 BTC 市值的比例从 "+n(first.factor,4)+"% 变为 "+n(value,4)+"%。期末每 1 万美元 BTC 市值对应约 "+n(value*100)+" 美元未平仓合约。";
      break;
    case "spot_cvd":
      meaning=valid.length===1?"这一天的数字是一路累加出来的。选择两个日期，就能看出这期间哪一边更急着成交。":change===0?"这段时间，主动买入和主动卖出的币一样多。":change>0?"从区间开始到结束，买家直接按卖家报价买走的币，超过了卖家直接按买家报价卖出的币。":"从区间开始到结束，卖家直接按买家报价卖出的币，超过了买家直接按卖家报价买走的币。";
      if(valid.length>1 && first.btc>0 && last.btc>0) meaning+="同期 BTC 价格"+(last.btc>first.btc?"上涨":last.btc<first.btc?"下跌":"持平")+"。"+(change>0&&last.btc<first.btc?"主动买走的币更多，但到最后，币价还是低于开始时。":change<0&&last.btc>first.btc?"价格在主动卖出占优时仍然上涨。":"");
      message = "CVD 从 "+n(first.factor)+" BTC 变为 "+n(value)+" BTC。";
      if(valid.length>1)message+=change===0?"两次读数间主动买卖量持平。":"两次读数间，主动"+(change>0?"买入比主动卖出":"卖出比主动买入")+"多 "+n(Math.abs(change))+" BTC。";
      break;
    case "long_liquidation_intensity": {
      const peak=valid.reduce((a,b)=>a.factor>=b.factor?a:b);
      meaning="看涨 BTC 的人，如果账户里的钱不够维持这笔合约，交易所就会替他把仓位关掉，这叫多头爆仓。最后一天，每 1 万美元当天开始时还开着的合约中，有相当于 "+n(value*100)+" 美元的看涨仓位被迫关掉。"+(value<peak.factor?"相对区间峰值，当天被迫平仓的相对规模比区间峰值小。":"期末处于区间最高强平强度。");
      message="多头爆仓最集中的一天是 "+peak.date+"，爆仓金额相当于日初总持仓的 "+n(peak.factor,4)+"%。期末强度为 "+n(value,4)+"%。";
      break;
    }
    default:return null;
  }
  return <aside className="chart-reading window-reading">
    <b>怎么看这张图？</b>
    <p><strong>{meaning}</strong></p><p>{first.date} 至 {last.date}，共有 {valid.length} 天有效读数。{message}</p>
  </aside>;
}

function CostDistanceGuide({rows}) {
  const runs = [];
  for (const row of rows) {
    if (!Number.isFinite(row.factor)) continue;
    const side = Math.sign(row.factor);
    const last = runs.at(-1);
    if (last && last.side === side && Date.parse(row.date)-Date.parse(last.end) === 86400000) {
      last.end = row.date;
      last.days++;
      last.minimum = Math.min(last.minimum,row.factor);
    } else {
      runs.push({side,start:row.date,end:row.date,days:1,minimum:row.factor});
    }
  }
  return <aside className="chart-reading cost-distance-guide">
    <b>怎么看这张图？</b>
    {runs.length>0 && <p><strong>截至 {runs.at(-1).end}，{runs.at(-1).side<0?"币价仍低于大家手里这些币的平均成本，到这一天，图中已经连续 ":"市场整体"+(runs.at(-1).side>0?"处于浮盈":"盈亏平衡")+"，所选区间末尾已连续 "}{runs.at(-1).days} 天{runs.at(-1).side<0?"低于":runs.at(-1).side>0?"高于":"等于"}成本线。</strong></p>}
    <p>把每枚币上次转账时的价格当作成本，取平均，就是这里的成本线。当天收盘价低于这条线，就多算一天。短暂涨回线上时暂停计数，之前的天数保留；连续 30 天高于成本线才结束这一轮。比如曲线从 +100% 降到 +50%，币价仍比成本高一半。</p>
    <ul>{runs.map(run=><li key={run.start}>{run.start} 至 {run.end}，连续 <b>{run.days} 天</b>{run.side<0?"低于":run.side>0?"高于":"等于"}成本线。{run.side>0 && "最接近时仍高出 "+run.minimum.toFixed(2)+"%。"}</li>)}</ul>
    {runs[0]?.start==="2022-12-14" && runs[0]?.end==="2023-01-12" && <p>CryptoQuant 统计的 179 天覆盖 2022–2023 年整轮熊市。这张图从 2022 年 12 月 14 日开始，只覆盖那一轮最后 30 个低于成本线的日子。</p>}
  </aside>;
}

function DetailHistory({ points, price, factor, mode, color, format, monthly = factor.monthlyCvd ?? false }) {
  const cost = factor.id==="realized_price" && mode==="both";
  const mvrv = factor.id === "mvrv" && factor.studySlug !== "ark";
  const ribbons = factor.id === "hash_ribbons";
  const oi = factor.id === "oi_market_cap_ratio";
  const {data,history} = React.useMemo(() => {
    const prices = new Map(price);
    const factors = new Map(points.filter(([d]) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
    const dates = [...factors.keys()].sort();
    const rows = (monthly ? dates : axes.calendar(dates[0], dates.at(-1))).map(date => ({
      date, closed: factor.id === "real_yield_10y" ? isTreasuryClosure(date) : factor.id === "etf_flow_20d" && isEquityClosure(date), factor: factors.get(date) ?? null, btc: prices.get(date) ?? null
    }));
    if (oi) {
      const snapshotByDay=new Map(points.map(([day,,usd,btc,source])=>[day,{usd,btc,source}]));
      for(const row of rows){
        const snapshot=snapshotByDay.get(row.date);
        if(!snapshot) continue;
        if(snapshot.btc>0) row.btc=snapshot.btc;
        row.oiSource=snapshot.source;
        row.oiUsd=snapshot.usd;
        if(Number.isFinite(row.factor) && snapshot.usd>0 && row.btc>0) row.oiBtc=snapshot.usd/row.btc;
      }
    }
    if (factor.monthlyCvd) {
      const netByMonth=new Map(points.map(([date,,net])=>[date,net]));
      rows.forEach(row=>{row.monthlyNet=netByMonth.get(row.date);});
    }
    if (factor.id==="seller_exhaustion") {
      rows.forEach(row=>{
        const end=Date.parse(row.date), returns=[];
        for(let i=0;i<30;i++){
          const close=prices.get(new Date(end-i*86400000).toISOString().slice(0,10));
          const previous=prices.get(new Date(end-(i+1)*86400000).toISOString().slice(0,10));
          if(!(close>0 && previous>0)) return;
          returns.push(Math.log(close/previous));
        }
        const mean=returns.reduce((a,b)=>a+b,0)/30;
        row.vol=Math.sqrt(returns.reduce((sum,x)=>sum+(x-mean)**2,0)/29);
      });
    }
    if (mvrv) {
      const costs = new Map(factor.costPoints);
      rows.forEach(r => { r.rp = costs.get(r.date) ?? null; });
    }
    if (ribbons) {
      const averages = new Map(points.map(([day, , fast, slow]) => [day, {fast, slow}]));
      rows.forEach((row, i) => {
        Object.assign(row, averages.get(row.date));
        // Combine disjoint daily windows. Missing history leaves a gap.
        const prior = days => rows[i - days]?.slow;
        row.ma90 = [row.fast, prior(30)].every(Number.isFinite)
          ? (row.fast + 2 * prior(30)) / 3 : null;
        row.ma180 = [row.slow, prior(60), prior(120)].every(Number.isFinite)
          ? (row.slow + prior(60) + prior(120)) / 3 : null;
      });
      markCrosses(rows, "fast", "slow", 30);
      markCrosses(rows, "ma90", "ma180", 90);
    }
    let previous = null;
    rows.forEach((row, i) => {
      if (!factors.has(row.date)) return;
      if (row.factor == null) { previous = null; return; }
      if (previous !== null && i > previous + 1 && isScheduledGap(rows[previous].date, row.date, factor)) {
        for (let j = previous + 1; j < i; j++) rows[j].betweenObservations = true;
      }
      previous = i;
    });
    for(const series of factor.studySeries || []){
      const values=new Map(series.points);
      rows.forEach(row=>{row[series.key]=values.get(row.date)??null;});
    }
    if(factor.reportLoss){
      const lossByDay=new Map(factor.reportLoss);
      rows.forEach(row=>{row.supplyLoss=lossByDay.get(row.date)??null;});
    }
    return {data:rows,history:cost ? costHistory(rows) : null};
  }, [points, price, factor, ribbons,cost,monthly,oi]);
  const last = data.length - 1;
  const stablecoin = factor.id === "stablecoin_growth";
  const spotCvd = factor.id === "spot_cvd" && !factor.externalCvdRange;
  const recentStart = Math.max(0, last - 179);
  const [cvdRange, setCvdRange] = React.useState("recent");
  const yearStart = Math.max(0, last - 364);
  const [range, setRange] = React.useState(() => ({ startIndex: stablecoin ? yearStart : spotCvd ? recentStart : 0, endIndex: last }));
  const syncId = React.useId();
  const events = React.useMemo(()=>history?.events || (mvrv ? mvrvEvents(data) : []),[data,mvrv,history]);
  const [signal,setSignal] = React.useState(null);
  React.useEffect(()=>setSignal(null),[range,mode]);
  const [cross, setCross] = React.useState(null);
  React.useEffect(() => setCross(null), [range, mode]);
  const shortCurve = React.useCallback(props => crossingCurve(props, "slow", setCross), []);
  const longCurve = React.useCallback(props => crossingCurve(props, "ma180", setCross), []);
  const [hoverPanel, setHoverPanel] = React.useState(null);
  const surface = React.useRef(null);
  const drag = React.useRef(null);
  const moveWindow = (start, span) => {
    const startIndex = Math.max(0, Math.min(last - span, Math.round(start)));
    return { startIndex, endIndex: startIndex + span };
  };
  React.useEffect(() => {
    const host = surface.current;
    if (!host || last < 1) return;
    function wheel(event) {
      if (event.target.closest(".cost-summary")) return;
      if (event.target.closest(".recharts-brush") || !event.deltaY) return;
      event.preventDefault();
      const box = host.getBoundingClientRect();
      const anchor = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
      setRange(prev => {
        const span = prev.endIndex - prev.startIndex;
        const next = Math.max(1, Math.min(last, span + Math.sign(event.deltaY) * Math.max(1, Math.round(span / 6))));
        return moveWindow(prev.startIndex + (span - next) * anchor, next);
      });
    }
    host.addEventListener("wheel", wheel, { passive: false });
    return () => host.removeEventListener("wheel", wheel);
  }, [last]);
  function beginPan(event) {
    if (event.button !== 0 || event.pointerType !== "mouse" || event.target.closest(".recharts-brush")) return;
    const span = range.endIndex - range.startIndex;
    if (span === last) return;
    drag.current = { x: event.clientX, start: range.startIndex, span };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function pan(event) {
    if (!drag.current) return;
    const { x, start, span } = drag.current;
    setRange(moveWindow(start - (event.clientX - x) * span / event.currentTarget.clientWidth, span));
  }
  const showPrice = mode === "both" || mode === "btc";
  const showFactor = mode !== "btc";
  const etf = factor.id === "etf_flow_20d";
  const bars = etf || factor.id === "long_liquidation_intensity";
  const [reportDate,setReportDate]=React.useState(null);
  const win = data.slice(range.startIndex, range.endIndex + 1);
  const observed=factor.reportLoss && (win.find(r=>r.date===reportDate) || win.findLast(r=>Number.isFinite(r.factor)&&Number.isFinite(r.supplyLoss)));
  const dates = win.map(row => row.date);
  const loss = factor.id==="supply_in_loss";
  const lossMarks = React.useMemo(()=>loss ? lossAnnotations(data.slice(range.startIndex,range.endIndex+1)) : [],[loss,data,range.startIndex,range.endIndex]);
  const minimumMvrv = React.useMemo(() => {
    if (!mvrv || factor.studySlug) return null;
    return data.reduce((lowest,row)=>Number.isFinite(row.factor) && (!lowest || row.factor<lowest.factor) ? row : lowest,null);
  }, [data,mvrv,factor.studySlug]);
  const oiMarks = React.useMemo(()=>oi ? oiAnnotations(data.slice(range.startIndex,range.endIndex+1)) : [],[oi,data,range.startIndex,range.endIndex]);
  const visibleEvents = oi ? [...oiMarks] : loss ? lossMarks : events.filter(e=>e.r.date>=dates[0] && e.r.date<=dates.at(-1));
  const minimumEvent = React.useMemo(()=>minimumMvrv ? {r:minimumMvrv,type:0,minimum:true,text:"这是看板全部有效 MVRV 数据中的最低读数。"} : null,[minimumMvrv]);
  if (minimumEvent && minimumMvrv.date>=dates[0] && minimumMvrv.date<=dates.at(-1)) visibleEvents.push(minimumEvent);
  const factorBase = cost ? 0 : mvrv || ["mayer_multiple","sopr"].includes(factor.id) ? 1 : bars || factor.id === "real_yield_10y" ? 0 : undefined;
  const series = [];
  if (showPrice) series.push({ key: "btc", label: monthly ? "BTC 月末收盘价（美元）" : "BTC 价格（美元）", color: "#E8780A", unit: "usd" });
  if (showFactor) series.push({ key: "factor", label: (stablecoin ? "稳定币供应量较 30 天前的变化" : etf ? "美国现货 BTC ETF 滚动 20 个交易日净流量" : monthly ? (factor.monthlyCvd ? "月末现货 CVD" : "SOPR 日度读数月均值") : factor.name_zh) + (axes.units[factor.unit] ? "（"+axes.units[factor.unit]+"）" : ""), color, unit: factor.unit });
  if (cost) Object.assign(series[1],{label:"相对实现价格的溢价 / 折价（%）",unit:"percent"});
  if(factor.reportLoss) series.push(
    {key:"days",label:"本轮累计低于成本（天）",unit:"days",color:"#8054ad"},
    {key:"supplyLoss",label:"亏损供应占比（%）",unit:"percent",color:"#2462af"}
  );
  if(factor.studySeries) series.push(...factor.studySeries);
  const ribbonLines = [
    {key:"fast", label:"30 日均线（EH/s）", unit:"eh_s", color:"#2563eb"},
    {key:"slow", label:"60 日均线（EH/s）", unit:"eh_s", color:"#8054ad"},
    {key:"ma90", label:"90 日均线（EH/s）", unit:"eh_s", color:"#0d9488"},
    {key:"ma180", label:"180 日均线（EH/s）", unit:"eh_s", color:"#d97706"}
  ];
  if (ribbons && showFactor) {
    const short = series.find(s => s.key === "factor");
    short.lines = ribbonLines.slice(0, 2);
    series.push({key: "longRibbons", lines: ribbonLines.slice(2), color: ribbonLines[2].color, unit: "eh_s"});
  }
  for (const s of series) {
    if (s.lines) {
      const values = win.flatMap(row => s.lines.map(line => row[line.key])).filter(Number.isFinite);
      s.axis = axes.scale(values.length ? values : [0, 1], "eh_s");
      s.noHistory = !values.length;
      continue;
    }
    const values = (mvrv || cost) && s.key==="btc" ? win.flatMap(d=>[d.btc,d.rp]).filter(Number.isFinite) : win.map(d => d[s.key]);
    s.axis = axes.scale(values, s.unit, s.key === "factor" ? factorBase : undefined, s.key === "factor" && factor.id === "etf_flow_20d");
    if (stablecoin && s.key === "factor" && values.some(v => v >= 1000)) {
      const observations = values.filter(Number.isFinite);
      const powers = maximum => Array.from({length: Math.max(0, Math.ceil(Math.log10(maximum || 1)))}, (_, i) => 10 ** (i + 1));
      const below = powers(Math.max(0, -Math.min(...observations))).reverse().map(v => -v);
      if (!below.length && observations.some(v => v < 0)) below.push(-1);
      const ticks = [...below, 0, ...powers(Math.max(...observations))];
      s.axis = {ticks, domain:[ticks[0], ticks.at(-1)], label:axes.percent, scale:"symlog"};
    }
  }
  const thresholds = cost ? [{value:0,axisLabel:"0% · 成本线"}] : [...(factor.thresholds || [])];
  if (factor.id === "sopr") {
    const baseline=thresholds.find(t=>t.value===1);
    if(baseline) thresholds[thresholds.indexOf(baseline)]={...baseline,axisLabel:monthly ? "1 倍 · 月均分界" : "1 倍 · 和上次转账时一样值钱"};
    else thresholds.push({value:1,axisLabel:monthly ? "1 倍 · 月均分界" : "1 倍 · 和上次转账时一样值钱"});
  }
  if (factor.id === "etf_flow_20d" && !thresholds.some(t => t.value === 0)) thresholds.push({value:0});
  if (factor.id === "real_yield_10y") thresholds.push({value:0, axisLabel:"0% · 购买力持平"});
  const config = Object.fromEntries(series.map(s => [s.key, s]));
  const tick = { fontSize: 11, fill: "#71717a" };
  if (!data.some(row => series.some(s => Number.isFinite(row[s.key])))) {
    return <div className="empty-state">所选区间暂无可比数据</div>;
  }
  const ticks = axes.dateTicks(dates, 7);
  const margin = { top: 8, right: 12, left: 0, bottom: 0 };
  // Identical margins, band scales and axis widths keep bars and lines on the same date.
  return <div className="detail-history detail-panels" ref={surface} onPointerDown={beginPan} onPointerMove={pan}
    onLostPointerCapture={() => { drag.current = null; }}>
    {spotCvd && <div className="overlay-mode" role="group" aria-label="现货 CVD 时间范围" onPointerDown={e=>e.stopPropagation()}>
      {[["recent","近 180 天",recentStart],["all","全部历史",0]].map(([key,label,start])=><button key={key} type="button"
        aria-pressed={cvdRange===key && range.startIndex===start && range.endIndex===last}
        onClick={()=>{setCvdRange(key);setRange({startIndex:start,endIndex:last});}}>{label}</button>)}
      <small>已接入 {data[0]?.date} 至 {data.at(-1)?.date}（UTC）。{recentStart===0 ? "当前两个选项覆盖同一段数据。" : ""}</small>
    </div>}
    {stablecoin && <div className="overlay-mode" role="group" aria-label="走势时间范围" onPointerDown={e => e.stopPropagation()}>
      {[[yearStart, "近一年"], [0, "全部历史"]].map(([start, label]) => <button key={label} type="button"
        aria-pressed={range.startIndex === start && range.endIndex === last} onClick={() => setRange({startIndex:start, endIndex:last})}>{label}</button>)}
    </div>}
    {oi && <div className="detail-chart-key">
      {oiMarks.map(event=><span key={event.type} style={{color:oiTypes[event.type][1]}}>
        {oiTypes[event.type][2]} {oiTypes[event.type][0]} · {event.r.date}</span>)}
      <span>每类标出区间内币价跌幅最大的一天，折合 BTC 持仓量需较前一天变化至少 1%。</span>
    </div>}
    {loss && <div className="detail-chart-key">{lossMarks.map(e=><span key={e.type} style={{color:lossTypes[e.type][1]}}>{lossTypes[e.type][2]} {lossTypes[e.type][0]} · {e.r.date}</span>)}<span>仅比较两图都有数据的日期，悬停标记查看币价与被套占比。</span></div>}
    {cost && <div className="detail-chart-key">{rpTypes.map(([name,c,icon])=><span key={name} style={{color:c}}>{icon} {name}</span>)}<span>浅红色表示币价低于成本</span></div>}
    {mvrv && <div style={{fontSize:12,lineHeight:1.65,color:"var(--muted)"}}>
      <div className="detail-chart-key">{signalTypes.map(([name,color,symbol])=><span key={name} style={{color}}>{symbol} {name}</span>)}</div>
      MVRV 穿过 1 时标记跌破或收复成本线。比较相邻两个高点或低点，若币价创新高或新低而 MVRV 没有同步创高或创低，就标记背离。高低点取前后各 30 天内的最高或最低收盘价，需等 30 天后确认。悬停标记查看详情。
    </div>}
    {series.map((s, index) => <section key={s.key} className="detail-panel" style={{position:"relative"}}
      onPointerEnter={() => setHoverPanel(s.key)} onFocus={() => setHoverPanel(s.key)}>
      <div className="detail-chart-key">{s.lines ? <>{s.lines.map(line => <span key={line.key}><i style={{background:line.color}}/>{line.label}</span>)}<span style={{color:"#15803d"}}>▲ 金叉</span><span style={{color:"#dc2626"}}>▼ 死叉</span></> : <span><i style={{background:s.color}}/>{s.label}{s.axis.scale === "symlog" && " · 非线性刻度（放大零附近变化）"}</span>}{(mvrv || cost) && s.key==="btc" && <span><i style={{background:costLine.color}}/>{costLine.label}</span>}</div>
      {s.key==="factor" && !factor.reportLoss && !factor.studySlug && !monthly && !oi && <WindowReading factor={factor} rows={win} cost={cost}/>}
      {oi && s.key==="factor" && <OiReading rows={win}/>}
      {monthly && s.key==="factor" && (factor.monthlyCvd ? <MonthlyCvdReading rows={win}/> : <MonthlySoprReading rows={win}/>)}
      {factor.id==="cost_distance" && s.key==="factor" && <CostDistanceGuide rows={win}/>}
      {signal?.panel===s.key && <SignalInfo event={signal.event} right={signal.event.r.date < dates[Math.floor(dates.length/2)]}/>}
      {cross && cross.key === s.lines?.[1].key && <div role="tooltip" className="detail-readout"
        style={{position:"absolute",top:32,[cross.right ? "right" : "left"]:8,width:"min(245px, 72%)",zIndex:5,pointerEvents:"none",lineHeight:1.6}}>
        <b style={{color:cross.up ? "#15803d" : "#dc2626"}}>{cross.title} · {cross.date}</b><br/>{cross.text}
      </div>}
      {s.noHistory && <div className="detail-chart-key">所选时间段尚无足够历史数据计算长期均线</div>}
      <ChartContainer config={config} className="detail-chart-canvas">
        <ComposedChart data={win} syncId={syncId} syncMethod="index" margin={margin} accessibilityLayer onClick={factor.reportLoss || factor.studySlug ? state=>{if(state?.activeLabel)setReportDate(state.activeLabel);} : undefined}>
          <CartesianGrid vertical={false} stroke={axes.grid} strokeDasharray="3 4"/>
          <XAxis dataKey="date" scale="band" hide={index < series.length - 1} ticks={ticks}
            tickFormatter={d=>monthly ? d.slice(0,7) : axes.dateLabel(d, dates.length)} minTickGap={16} tick={tick} tickLine={false} axisLine={false}/>
          <YAxis width={76} scale={s.axis.scale || "linear"} domain={s.axis.domain} ticks={s.axis.ticks} tickFormatter={s.axis.label}
            tick={{...tick,fill:s.color}} tickLine={false} tickMargin={8} axisLine={false}/>
          {cost && s.key==="btc" && <Area dataKey="band" stroke="none" fill="#ef4444" fillOpacity={0.28} isAnimationActive={false} activeDot={false}/>}
          <ChartTooltip filterNull={false} cursor={{stroke:"#a1a1aa",strokeDasharray:"3 3",fill:"transparent"}}
            content={!signal && !cross && hoverPanel === s.key ? <Readout series={oi ? [...series,...oiValues] : mvrv || cost ? [series[0],costLine,...series.slice(1)] : ribbons ? (s.lines || [s]) : series} format={format}/> : () => null}/>
          {stablecoin && s.key === "factor" && <ReferenceLine y={0} stroke="#71717a"/>}
          {s.key === "factor" && thresholds.map(t => <ReferenceLine key={t.value} y={t.value} stroke="#a1a1aa" strokeDasharray="4 4"
            label={{value:t.axisLabel ?? String(t.value),position:"insideTopRight",...tick}}/>)}
          {s.lines ? s.lines.map(line => <Line key={line.key} dataKey={line.key} stroke={line.color} strokeWidth={1.7} activeDot={false}
            shape={line.key === "slow" ? shortCurve : line.key === "ma180" ? longCurve : undefined} dot={false} isAnimationActive={false}/>) : s.key === "factor" && bars
            ? <Bar dataKey="factor" fill={s.color} maxBarSize={32} isAnimationActive={false}/>
            : <Line dataKey={s.key} stroke={s.color} strokeWidth={1.7} shape={s.key === "factor" ? observationCurve : undefined}
                dot={({cx,cy,index:i,payload}) => {
                  const isolated = Number.isFinite(payload?.[s.key]) && win[i-1]?.[s.key] == null && win[i+1]?.[s.key] == null;
                  return isolated ? <circle key={payload.date} cx={cx} cy={cy} r={2} fill={s.color}/> : <React.Fragment key={i}/>;
                }} activeDot={oi || loss || mvrv || cost ? false : {r:3}} connectNulls={false} isAnimationActive={false}/>}
          {(mvrv || cost) && s.key==="btc" && <Line dataKey="rp" activeDot={false} stroke={costLine.color} strokeWidth={1.8} dot={false} isAnimationActive={false}/>}
          {visibleEvents.map(e=><ReferenceLine key={"v"+e.r.date+(e.minimum?"minimum":e.type)} x={e.r.date} stroke={chartSignalTypes(e)[e.type][1]} strokeOpacity={signal?.event===e?1:0.56} strokeDasharray="4 4"/>)}
          {visibleEvents.filter(e=>(!factor.studySlug || s.key==="btc" || s.key==="factor") && Number.isFinite(e.r[s.key])).map(e=><ReferenceDot key={e.r.date+(e.minimum?"minimum":e.type)} x={e.r.date} y={e.r[s.key]}
            shape={<SignalDot panel={s.key} event={e} show={setSignal} labelOnLeft={e.r.date>dates[Math.floor(dates.length/2)]}/>}/>)}
        </ComposedChart>
      </ChartContainer>
    </section>)}
    {last > 0 && <ChartContainer config={config} className="detail-navigator">
      <LineChart data={data} margin={{top:0,bottom:0,left:76,right:12}}>
        <Brush dataKey="date" height={24} travellerWidth={9} stroke="#71717a" fill="#fafafa"
          ariaLabel="历史日期范围" startIndex={range.startIndex} endIndex={range.endIndex} onChange={setRange}>
          <LineChart data={data}><Line dataKey={showPrice ? "btc" : "factor"} stroke={showPrice ? "#E8780A" : color}
            strokeWidth={1} shape={showPrice ? undefined : observationCurve} dot={false} isAnimationActive={false}/></LineChart>
        </Brush>
      </LineChart>
    </ChartContainer>}
    {factor.studySlug && <StudyReading slug={factor.studySlug} rows={win} data={data} date={reportDate}/>}
    {observed && <aside className="chart-reading"><b>截至 {observed.date} 的市场情况</b>
      <p>{Number.isFinite(observed.factor) ? "BTC 收盘价比平均成本"+(observed.factor<0?"低 ":"高 ")+Math.abs(observed.factor).toFixed(2)+"%。" : "价格数据不足。"}
      {observed.days==null?"这轮下跌的起点缺少数据。":observed.days===0?"当天没有仍在累计的成本线下天数。":"本轮累计有 "+(observed.partial?"至少 ":"")+observed.days+" 天收在成本线下。"}
      {Number.isFinite(observed.supplyLoss)?"每 100 枚流通 BTC 中，约有 "+Math.round(observed.supplyLoss)+" 枚比各自上次转账时便宜。":"当天缺少亏损供应占比数据。"}</p></aside>}
    {cost && !factor.reportLoss && <CostSummary data={data} rounds={history.rounds}/>}
  </div>;
}

function MonthlyCvdReading({rows}) {
  const last=rows.findLast(row=>Number.isFinite(row.factor));
  if (!last) return <aside className="chart-reading">所选区间没有完整月份。</aside>;
  const net=last.monthlyNet;
  const volume=Number.isFinite(net) ? Math.abs(net).toLocaleString("zh-CN",{maximumFractionDigits:2}) : "";
  const message=!Number.isFinite(net) ? "缺少计算当月净成交量所需的期初数据。"
    : net===0 ? "这个月主动买入量与主动卖出量持平。"
    : (net>0?"主动买入量比主动卖出量多 ":"主动卖出量比主动买入量多 ")+volume+" BTC。";
  return <aside className="chart-reading window-reading">
    <b>怎么看这张图？</b><p><strong>{last.date.slice(0,7)}，{message}</strong></p>
    <p>上图看月末币价。下图把每个月的净买入量接着累加。往上走表示当月主动买入更多，往下走表示主动卖出更多。</p>
  </aside>;
}

function MonthlySoprReading({ rows }) {
  const last = rows.findLast(row => Number.isFinite(row.factor));
  if (!last) return <aside className="chart-reading">所选区间没有完整月份。</aside>;
  const value = last.factor;
  const result = value < 1 ? "每天转账的币相比上次转账的估值，平均偏低。"
    : value > 1 ? "每天转账的币相比上次转账的估值，平均偏高。" : "日度倍数平均刚好为 1。";
  return <aside className="chart-reading window-reading">
    <b>怎么看这张图？</b>
    <p>{last.date.slice(0,7)} 的日度 SOPR 平均为 <strong>{value.toFixed(4)} 倍</strong>。{result}</p>
    <p>这个数字把该月每天的 SOPR 等权平均，每天算一票。整月合在一起的 SOPR 需要每一天转账时和上次转账时的总价值。</p>
  </aside>;
}

function SoprHistory(props) {
  const [period, setPeriod] = React.useState("daily");
  const monthlyPoints = React.useMemo(() => {
    const daily = new Map(props.points);
    const months = [...new Set(props.points.map(([date]) => date.slice(0,7)))].sort();
    return months.flatMap(month => {
      const [year, number] = month.split("-").map(Number);
      const days = new Date(Date.UTC(year, number, 0)).getUTCDate();
      const values = Array.from({length:days}, (_,index) =>
        daily.get(month+"-"+String(index+1).padStart(2,"0")));
      if (!values.every(Number.isFinite)) return [];
      return [[month+"-"+days, values.reduce((total,value)=>total+value,0)/days]];
    });
  }, [props.points]);
  const monthly = period === "monthly";
  return <>
    <div className="overlay-mode" role="group" aria-label="SOPR 数据周期">
      {[["daily","日度"],["monthly","月度"]].map(([id,label])=><button key={id} type="button"
        aria-pressed={id===period} onClick={()=>setPeriod(id)}>{label}</button>)}
      {monthly && <small>仅显示日度数据齐全的月份。上图取月末收盘价，下图取当月日度 SOPR 的平均值。</small>}
    </div>
    {(!monthly || monthlyPoints.length) ? <DetailHistory key={period} {...props}
      points={monthly ? monthlyPoints : props.points} monthly={monthly}/>
      : <div className="empty-state">暂无完整月份的 SOPR 数据</div>}
  </>;
}

export function mount(el) {
  const root = createRoot(el);
  return { render: props => {
    const Chart = props.factor.id === "sopr" ? SoprHistory : DetailHistory;
    root.render(<Chart key={[props.factor.id, props.points.length, props.points[0]?.[0], props.points.at(-1)?.[0]].join("|")} {...props}/>);
  }, dispose: () => root.unmount() };
}

export { mountResearch } from "./research";
