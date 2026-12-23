import fs from 'node:fs'
import os from 'node:os'
import assert from 'node:assert/strict'
const root=process.argv[3]||'/Users/winterhan/Desktop/btc_price_1214/btc-intelligence/frontend-v2/app/'
const {freeze}=await import(root+'strategy/snapshot.mjs'),{weeklyData,PRESSURE_FACTOR}=await import(root+'pressure.ts')
const {regimeAt}=await import(root+'strategy/regimes.mjs')
const {rules}=await import(root+'strategy/rules.mjs'),{replay:base}=await import(root+'strategy/account.mjs'),{median}=await import(root+'strategy/score.mjs')
const d=JSON.parse(fs.readFileSync(process.argv[2])),date='2026-12-22'
const rows=freeze(d,date,weeklyData([...d.seed.points,...d.home],date).ratios)
for(const [i,x] of rows.entries()){
 x.pressure=x.rp>0&&x.weekly>0&&x.p<=Math.min(PRESSURE_FACTOR*x.rp,x.p/x.weekly)
 x.phase=regimeAt(rows,i)
}
const tmp=fs.mkdtempSync(os.tmpdir()+'/g16-')+'/'
for(const file of fs.readdirSync(root+'strategy').filter(x=>x.endsWith('.mjs')))fs.copyFileSync(root+'strategy/'+file,tmp+file)
const file=tmp+'g15.mjs'
let code=fs.readFileSync(file,'utf8')
assert(code.includes('const core = 0.8 * factor * remaining;'))
fs.writeFileSync(file,code.replace('const core = 0.8 * factor * remaining;',`
 if(!day || ms)s.adjust=({上涨:.1,上涨中回调:.15,转弱:-.15,下跌:-.1,反弹:(y.confirm || day < s.until) ? 0.1 : 0,震荡:-.05})[y.phase]??0;
 const core=.8*Math.min(1,Math.max(0,factor+s.adjust))*remaining;`))
const {replay}=await import(tmp+'account.mjs')
const rule=rules.find(x=>x.id==='G15-F'), starts=rows.flatMap((r,i)=>i&&r.d.endsWith('-01')?[i]:[])
let table=['月份,目标,利息,成本倍数,窗口数,G15收益中位%,G16收益中位%,G15最深回撤%,G16最深回撤%,G15交易中位数,G16交易中位数,G15达标,G16达标,G16胜,配对差中位pp'],detail=['月份,入场,行情,G15收益%,G16收益%,G15回撤%,G16回撤%']
const pct=x=>+(100*x).toFixed(2)
for(const [apr,cost] of [[.03,1],[0,1],[.03,2]]) for(const m of [6,12,24,36,60]) for(const target of [0,.05,.2]){
 const list=starts.slice(0,-m).map((a,i)=>{
 const args=[rows,{...rule,apr,target},a,starts[i+m],10000,0,cost]
 const pair=[base(...args),replay(...args)]
 if(apr===.03&&cost===1&&!target)detail.push([m,rows[a].d,rows[a-1].phase,...pair.map(w=>pct(w.end-1)),...pair.map(w=>pct(w.dd))].join(','))
 return pair
 })
 const both=fn=>[0,1].map(i=>fn(list.map(v=>v[i])))
 table.push([m,target,apr,cost,list.length,...both(ws=>pct(median(ws.map(w=>w.end-1)))),...both(ws=>pct(Math.max(...ws.map(w=>w.dd)))),...both(ws=>cost===1?median(ws.map(w=>w.log.length)):''),...both(ws=>target?ws.filter(w=>w.hit).length:''),list.filter(([a,b])=>b.end>a.end+1e-10).length,pct(median(list.map(([a,b])=>b.end-a.end)))].join(','))
}
fs.writeFileSync('summary.csv','\ufeff'+table.join('\n'))
fs.writeFileSync('windows.csv','\ufeff'+detail.join('\n'))
console.log(table.slice(0,16).join('\n'))
