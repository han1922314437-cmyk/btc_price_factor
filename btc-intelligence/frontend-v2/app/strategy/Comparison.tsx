"use client";
import {useState} from "react";
import study from "./study.json";
import styles from "./comparison.module.css";
const pct=(n:number)=>(100*n).toFixed(1)+"%";
const headings=["年化中位数","回撤中位数","最差回撤","跑赢定投","期末亏损率","未建仓率","最大本金损失","费用中位数"];
const names: Record<string,string>=study.names;
const descriptions: Record<string,string>=study.desc;
export default function Comparison(){
 const [years,term]=useState(3),[scope,source]=useState("chain"),[max,limit]=useState(100);
 const [sort,rank]=useState(0),[pick,select]=useState("Swing"),[query,search]=useState("");
 const set=study.sets[scope+years as keyof typeof study.sets];
 const table:Record<string,number[]>=set.table;
 const keys=Object.keys(table);
 const rows=keys.filter(k=>table[k][2]*100<=max&&(k+" "+names[k]).toLowerCase().includes(query.trim().toLowerCase()))
 .sort((a,b)=>(table[a][sort]-table[b][sort])*([0,3].includes(sort)?-1:1));
 const selected=rows.includes(pick)?pick:rows[0];
 const exploratory=["Bottom","Recover","Steps"];
 const result=table[selected];
 function download(){
 const csv=[["策略","持有年数","起始月份范围","窗口数",...headings],...rows.map(k=>[names[k],years,set.from+" 至 "+set.to,set.count,...table[k].map((n,i)=>i===7?n.toFixed(2):pct(n))])];
 const link=document.createElement("a");link.href=URL.createObjectURL(new Blob(["\uFEFF"+csv.map(row=>row.join(",")).join("\n")],{type:"text/csv"}));link.download=scope+"-"+years+"y.csv";link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 }
 return <section className={styles.study}>
 <h2 style={{fontSize:23,fontWeight:650}}>历史策略对比</h2>
 <p>同一笔 10 万美元，每月换一个起点，比较持有 {years} 年后的收益与途中风险。</p>
 <div className={styles.controls}>
 <select aria-label="样本范围" value={scope} onChange={e=>source(e.target.value)}>
 <option value="chain">含链上策略 · 至 2026 年 5 月</option><option value="price">价格策略 · 至 2026 年 12 月</option></select>
 <div>{[1,3,5].map(y=><button key={y} aria-pressed={years===y} onClick={()=>term(y)}>{y} 年</button>)}</div>
 <select aria-label="历史最差回撤上限" value={max} onChange={e=>limit(+e.target.value)}>{[100,20,30,40,50,60,70].map(m=><option key={m} value={m}>{m===100?"不限回撤":"最差回撤 ≤ "+m+"%"}</option>)}</select>
 </div>
 <p>{set.from.slice(0,7)} 至 {set.to.slice(0,7)} 开始投资 · {set.count} 个重叠窗口 · {keys.length} 条规则</p>
 {scope==="chain"&&<aside>底部与复苏仅供探索。三项同时满足只集中在 2018–2019、2022 两轮。缺失日不补信号，可能延误或错过建仓。</aside>}
 {result&&<div className={styles.detail} aria-live="polite">
 <h2>{names[selected]} {exploratory.includes(selected)&&"· 探索"}</h2>
 <p>{descriptions[selected]}</p>
 <div className={styles.figures}>{[0,2,6,5].map(i=><div key={i}>{headings[i]}<b>{pct(result[i])}</b></div>)}</div>
 <p>同期 12 月定投的年化中位数为 {pct(table.D12[0])}，最差回撤为 {pct(table.D12[2])}。{selected!=="D12"&&"所选策略在 "+pct(result[3])+" 的窗口内期末资产更多。"}</p>
 </div>}
 <div className={styles.controls}><input aria-label="搜索策略" placeholder="搜索名称或编号" value={query} onChange={e=>search(e.target.value)}/><span>{rows.length} 条 · 点列名排序，点策略查看规则</span><button disabled={!rows.length} onClick={download}>导出 CSV</button></div>
 <div className={styles.scroller}>
 <table><thead><tr><th>策略</th>{headings.map((h,i)=><th key={i}><button onClick={()=>rank(i)}>{h}{sort===i?([0,3].includes(i)?" ↓":" ↑"):""}</button></th>)}</tr></thead>
 <tbody>{rows.map(k=><tr key={k} data-selected={selected===k} onClick={()=>select(k)}><td><button>{names[k]}{exploratory.includes(k)?" *":""}</button></td>
 {table[k].map((v,i)=><td key={i} style={i===2?{backgroundImage:'linear-gradient(to right,#f7931a22 '+v*100+'%,transparent 0)'}:{}}>{i===7?"$"+Math.round(v):k==="D12"&&i===3?"—":pct(v)}</td>)}</tr>)}</tbody></table>
 {!rows.length&&<p>无匹配策略，请放宽回撤限制或清空搜索。</p>}</div>
 <details><summary>回测口径、机构参考与局限</summary>
 <p>固定历史快照，2016 年 3 月起，UTC 月初开仓，到期月初全部变现。无杠杆，现金零息。按前日指标、次日收盘成交，每边 0.1% 加仓库成交冲击，不含税。回撤取每日净值相对此前高点的跌幅，本金损失相对最初 10 万美元。费用含冲击。</p>
 <p>Coinbase 价格回放截至 2026-12-13，链上样本按 Coin Metrics 的 MVRV 截至 2026-05-23。仅用完整期限。未交易窗口按现金计入，跑赢定投指严格超过同起点 D12。各列分别汇总，重叠窗口不独立。历史回撤上限仅用于事后筛选。</p>
 <p>* 亏损供应 ≥ 50%、SOPR 七日均值 &lt; 0.98、MVRV &lt; 0.8。复苏使用项目八项指标，至少五项明确达标。底部输入完整 3109/3737 天，复苏可判定 3042 天。历史存档存在滞后与修订，未验证当时发布时间。分段方案以 0.7 代替极端估值情景。</p>
 <p>参考 <a href="https://www.blackrock.com/institutions/en-us/insights/thought-leadership/portfolio-design/sizing-bitcoin-in-portfolios">BlackRock 仓位研究</a> 与 <a href="https://bitwiseinvestments.com/crypto-market-insights/bitcoins-role-in-a-traditional-portfolio">Bitwise 再平衡研究</a>。这里模拟 BTC 与现金，机构原组合不同。R1–R4 在每个窗口重新启动。上方筛选与下方独立实验室参数互不联动。历史表现不能保证未来结果。</p></details>
 </section>
}
