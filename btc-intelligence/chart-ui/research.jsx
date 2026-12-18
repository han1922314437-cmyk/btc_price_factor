import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceArea, ReferenceLine, Scatter, ScatterChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip } from "./chart";

function Toggle({field, label, values, selected}) {
  return <div className="scenario-toggle" data-slot="toggle-group" role="group" aria-label={label}>
    {values.map(value => <button key={value} type="button" data-choice={field} value={value}
      aria-pressed={selected === value}>{value === "年化收益（%）" ? "年化收益" : value}</button>)}
  </div>;
}

function Select({field, label, values, selected, display = String}) {
  return <label>{label}<select data-field={field} defaultValue={selected}>
    {values.map(value => <option key={value} value={value}>{display(value)}</option>)}</select></label>;
}

function Scenario({s, preferences, total, feedback}) {
  const annual = s.unit === "年化收益（%）";
  return <section data-slot="card" className="dd-card"><h3 data-slot="card-title">历史回测</h3>
    <Toggle field="study" label="评估方式" values={["固定持有期限","固定盈利目标"]} selected={s.study}/>
    <div className="scenario-basics">
      <Select field="cap" label="本金" selected={s.cap} values={[100000,500000,1000000]} display={n=>n.toLocaleString("en-US")}/>
      <Select field="years" label={s.study === "固定持有期限" ? "持有期限" : "最长等待期限"} values={[1,2,3,5,8]} selected={s.years} display={n=>n+" 年"}/>
      <Select field="purpose" label="投资偏好" selected={s.purpose} values={preferences}/>
    </div>
    <div className="scenario-targets"><fieldset><legend>盈利目标</legend>
      <Toggle field="unit" label="盈利目标口径" values={["净利润","年化收益（%）"]} selected={s.unit}/>
      <div className="scenario-number"><input aria-label={s.unit} inputMode="decimal" type="text" data-field={annual?"rate":"profit"}
        defaultValue={annual ? Number(s.rate.toFixed(6)) : s.profit.toLocaleString("en-US",{maximumFractionDigits:8})}/>{annual && "%"}</div>
    </fieldset><fieldset><legend>风险上限</legend>
      <Toggle field="mode" label="风险口径" values={["峰值回撤","本金亏损"]} selected={s.mode}/>
      <div className="scenario-number"><input aria-label="风险百分比" type="number" min="5" max="90" step="5" data-budget-number="" defaultValue={s.budget}/>%</div>
      <input aria-label="风险上限" type="range" min="5" max="90" step="5" data-field="budget" defaultValue={s.budget}/>
      <div className="scenario-scale"><span>5%</span><span>90%</span></div>
      {s.mode==="本金亏损" && <small>本金亏损上限　{Math.round(s.cap*s.budget/100).toLocaleString("en-US")}</small>}
    </fieldset></div><p className="scenario-total">目标资产 <b>{total.assets}</b>　{total.label} <b>{total.value}</b>
    {feedback && <span className="scenario-feedback">{feedback}</span>}</p>
  </section>;
}

const percent = n => n.toFixed(2)+"%";
function PointTip({active,payload}) {
  const row=payload?.[0]?.payload;
  if (!active || !row) return null;
  return <div className="detail-readout"><b>{row.name}</b><div>最大风险　{percent(row.risk)}</div>
    <div>年化收益中位数　{percent(row.annual)}</div><div>联合达标　{row.hit} / {row.n}</div></div>;
}
const axisStyle = { tick: { fontSize: 11, fill: "#71717a" }, tickLine: false, axisLine: false, tickMargin: 6 };
function RiskPlot({rows,budget,target,mode}) {
  const low=Math.floor(Math.min(0,target,...rows.map(r=>r.annual))/5)*5;
  const high=Math.ceil(Math.max(1,target,...rows.map(r=>r.annual))/5)*5;
  const right=Math.max(10,Math.ceil(Math.max(budget,...rows.map(r=>r.risk))/10)*10);
  return <><p>浅色区域内，年化中位数达到目标，历史最大{mode}在上限内。</p>
    <ChartContainer config={{}} className="research-risk-chart">
      <ScatterChart margin={{top:32,right:20,left:4,bottom:20}} accessibilityLayer>
        <CartesianGrid stroke="#e4e4e7" strokeDasharray="3 4"/>
        <XAxis {...axisStyle} type="number" dataKey="risk" domain={[0,right]} tickFormatter={window.ChartAxes.percent} label={{value:"最大"+mode,position:"insideBottom",offset:-12}}/>
        <YAxis {...axisStyle} type="number" dataKey="annual" domain={[low,high]} tickFormatter={window.ChartAxes.percent} width={62}/>
        <ReferenceArea x1={0} x2={budget} y1={target} y2={high} fill="#f4f4f5" fillOpacity={0.7}/>
        <ReferenceLine x={budget} stroke="#71717a" strokeDasharray="4 3" label={{value:"上限 "+budget+"%",position:"top"}}/>
        <ReferenceLine y={target} stroke="#a1a1aa" strokeDasharray="4 3"/>
        <ChartTooltip content={<PointTip/>}/>
        <Scatter data={rows} isAnimationActive={false}>{rows.map(r=><Cell key={r.name} fill={r.color}/>)}</Scatter>
      </ScatterChart>
    </ChartContainer><div className="research-key" aria-label="策略图例">{rows.map(r=><span key={r.name}><i style={{background:r.color}}/>{r.name} · {percent(r.annual)}</span>)}</div>
    <small>纵轴为年化收益中位数 · 目标 {percent(target)}</small></>;
}

function StressPlot({rows,budget,mode}) {
  return <div style={{height:Math.max(160,rows.length*40+48)}}><ChartContainer config={{within:{label:"上限内",color:"#71717a"},excess:{label:"超限",color:"#b91c1c"}}} className="research-stress-chart">
    <BarChart data={rows} layout="vertical" margin={{top:20,right:24,left:0,bottom:4}} accessibilityLayer>
      <CartesianGrid horizontal={false} stroke="#e4e4e7"/>
      <XAxis {...axisStyle} type="number" domain={[0,100]} tickFormatter={window.ChartAxes.percent}/>
      <YAxis {...axisStyle} type="category" dataKey="name" width={108} tick={{fontSize:11}} interval={0}/>
      <ChartTooltip content={({active,payload})=>{const r=payload?.[0]?.payload;return active && r ? <div className="detail-readout"><b>{r.name}</b><div>{mode}　{percent(r.within+r.excess)}</div><div>{r.excess ? "超出 "+r.excess.toFixed(2)+" 个百分点":"上限内"}</div></div>:null}}/>
      <Bar dataKey="within" stackId="risk" fill="var(--color-within)" maxBarSize={14} isAnimationActive={false}/>
      <Bar dataKey="excess" stackId="risk" fill="var(--color-excess)" maxBarSize={14} isAnimationActive={false}/>
      <ReferenceLine x={budget} strokeDasharray="4 3" stroke="#71717a" label={{value:"上限 "+budget+"%",position:"top"}}/>
    </BarChart></ChartContainer></div>;
}

function ComparisonTable({headers, rows}) {
  return <div className="lab-scroll" data-slot="table-container"><table data-slot="table">
    <thead><tr>{headers.map((title,i)=><th key={i} scope="col" dangerouslySetInnerHTML={{__html:title}}/>)}</tr></thead>
    <tbody>{rows.map(([name,primary,duration,risk,excess])=><tr key={name}>
      <th scope="row">{name}</th><td><b className="compare-primary">{primary}</b></td><td>{duration}</td>
      <td>{risk}{excess && <small className="bad">{excess}</small>}</td>
    </tr>)}</tbody></table></div>;
}

export function mountResearch(el,kind,props) {
  const root=createRoot(el);
  const View={scenario:Scenario,table:ComparisonTable,scatter:RiskPlot,stress:StressPlot}[kind];
  flushSync(()=>root.render(<View {...props}/>));
  return ()=>root.unmount();
}
