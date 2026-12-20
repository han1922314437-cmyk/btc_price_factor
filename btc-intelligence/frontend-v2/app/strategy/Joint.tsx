"use client";
import {useState} from "react";
import {align,compare} from "./joint.mjs";
import snapshot from "./joint.json";
import style from "./comparison.module.css";
const names={Swing:"底仓＋趋势仓",dual:"底部＋复苏",steps:"四阶段加仓",recovery:"复苏后加仓",fixed:"固定加仓",gate:"信号控制建仓"};
const pct=(v:number)=>(v*100).toFixed(2)+"%";
async function load(path:string){
 const r=await fetch(path,{cache:"no-store"});
 if(!r.ok)throw Error("数据不可用 "+path);
 return r.json()
}
async function refresh(){
 const url="/api/joint/refresh/";
 for(let i=0;i<180;i++){
  const res=await fetch(url,{cache:"no-store",...(i===0?{method:"POST",headers:{"X-Joint-Refresh":"1"}}:{})})
  if(!res.ok||!res.headers.get("content-type")?.includes("application/json"))throw Error("自动更新需要通过项目的 start.py 或 dev.py 启动本地服务")
  const state=await res.json()
  if(state.error)throw Error(state.error)
  if(state.done)return state
  await new Promise(resolve=>setTimeout(resolve,1000))
 }
 throw Error("数据源响应超时")
}
export default function Joint(){
 const [output,set]=useState<ReturnType<typeof compare>|null>(null);
 const [status,msg]=useState(""),[busy,working]=useState(false);
 async function run(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();const form=new FormData(e.currentTarget);
  const num=(k:string)=>Number(form.get(k));
  const config={years:num("years"),capital:num("capital"),boost:num("boost"),cost:num("cost"),limit:num("limit")};
  working(true);set(null);msg("读取数据并逐日回放…");
  try{
   const auto=form.get("source")==="auto";
   if(auto)msg("正在同步 Coinbase 已收盘日线、成交量与链上信号…")
   const fresh=auto?await refresh():null;
   const prices=fresh?.prices??await load("/research/replay.json");
   let live=null;
   if(form.get("source")==="local"){
    const [bottom,recovery]=await Promise.all(["bottom_history","recovery"].map(n=>load("/data/local/series/"+n+".json")));
    live={bottom,recovery}
   }
   const input=align(prices,fresh?.snapshot??snapshot,live);
   const res=compare(input,config);
   set(res);
   const end=new Date(res.last);end.setUTCFullYear(end.getUTCFullYear()+config.years);
   msg([auto?(fresh.warnings.length?"部分更新 · "+fresh.warnings.join("，"):"自动更新"):live?"本地信号":"存档信号","价格截至 "+prices.at(-1)[0],"共同数据截至 "+input.data.at(-1)[0],"末次清仓 "+end.toISOString().slice(0,10),res.count+" 个重叠窗口",input.missing+" 天存在信号缺项或无法判定"].join(" · "))
  }catch(err){msg("本次未完成。"+String(err)+"。如未生成本地数据，请选择存档信号。")}
  finally{working(false)}
 }
 function download(){
  if(!output)return;
  const csv=["start,rule,finalUSD,maxDrawdown,feesUSD,meanExposure",...output.runs.map(r=>[r.case,r.rule,r.end*r.capital,r.mdd,r.fees,r.ex].join(","))].join("\n");
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="joint-windows.csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 return <section className={style.study}>
 <h2 style={{fontSize:23,fontWeight:650}}>联合策略回测</h2>
 <p>在底仓＋趋势仓上分阶段加仓，比较同一笔资金的收益与风险。修改后点击运行，结果仅在本页计算。</p>
 <form onSubmit={run} onChange={()=>{set(null);msg("")}}>
 <fieldset disabled={busy} className={style.joint}>
 <label>数据来源<select name="source"><option value="auto">自动更新</option><option value="archive">存档信号</option><option value="local">本地已有文件</option></select></label>
 <label>本金（美元）<input type="number" name="capital" defaultValue="100000" min="100" max="100000000" required/></label>
 <label>持有期<select name="years" defaultValue="5">{[1,3,5].map(y=><option key={y} value={y}>{y} 年</option>)}</select></label>
 <label>加仓总量（百分点）<input type="number" min="0" max="30" step="0.01" name="boost" defaultValue="3" required/></label>
 <label>成本<select name="cost"><option value="1">正常</option><option value="2">双倍</option></select></label>
 <label>回撤警戒值（%）<input name="limit" type="number" min="0.1" max="100" step="0.1" defaultValue="30" required/></label>
 <button type="submit">{busy?"计算中":"运行回测"}</button>
 </fieldset></form>
 <p role="status">{status||"存档信号截至 "+snapshot.end+"。自动更新会补齐存档之后的日线，月初清仓后才新增窗口。"}</p>
 {output&&<><div className={style.scroller}><table><thead><tr>{["策略","年化中位数","最差回撤","超限窗口","平均仓位","胜过基准"].map(h=><th key={h}>{h}</th>)}</tr></thead>
 <tbody>{output.results.map(x=><tr key={x.key} data-selected={x.key==="dual"}><td>{names[x.key]}</td><td>{pct(x.annual)}</td><td>{pct(x.worst)}</td><td style={{color:x.breaches?"#bf453c":"#087560"}}>{x.breaches}/{output.count}</td><td>{pct(x.exposure)}</td><td>{x.key==="Swing"?"—":x.wins+"/"+output.count}</td></tr>)}</tbody></table></div>
 <button onClick={download}>下载逐窗口 CSV</button></>}
 <details><summary>联合规则与数据说明</summary>
 <p>基准每月以 20% 除以前日 30 天年化波动率，最高 50%，未站上 200 日均线时减半。前日信号，次日收盘执行，目标仓位最高 50%，偏差不足 1 个百分点跳过。每边 0.1% 加市场冲击，现金零息。回撤警戒值只统计超限次数，不执行止损。</p>
 <p>每个窗口从头识别。底部为亏损供应 ≥ 50%、SOPR 七日均值 &lt; 0.98、MVRV &lt; 0.8。其后首次复苏达标（默认至少 5/8）才算确认。双信号各加一半，复苏后加仓只在确认后加足，固定加仓从开始即提高目标。</p>
 <p>四阶段在 MVRV &lt; 1、底部、MVRV &lt; 0.7、复苏时分别释放 20%、30%、20%、30% 的增量，各一次。信号控制建仓用释放比例乘基础仓位，忽略加仓总量。触发后保留，月初或阶段变化时调整。历史底部仅两轮，缺失信号不当作触发。本地补录和历史修订可能改变结果。下方策略表独立使用固定快照。</p></details>
 </section>
}
