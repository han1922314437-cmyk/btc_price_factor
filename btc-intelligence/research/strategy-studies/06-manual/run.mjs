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
const r=rules.find(x=>x.id==='G15-F'),starts=rows.flatMap((x,i)=>i&&x.d.endsWith('-01')?[i]:[])
console.log(rows[0].d,rows.at(-1).d,rows.filter(x=>!x.ready).length)
let data=[]
for(const m of [6,12,24,36,60])for(const [apr,cost,target] of [[.03,1,0],[0,1,0],[.03,2,0],[.03,1,.05],[.03,1,.2]])for(const [i,a] of starts.slice(0,-m).entries()){
let b=starts[i+m],w=base(rows,{...r,apr,target},a,b,100000,0,cost)
data.push({m,apr,cost,target,start:rows[a].d,end:rows[w.b].d,phase:rows[a-1].phase,gain:w.end-1,dd:w.dd,hit:w.hit,btc:rows[b].p/rows[a].p-1})
}
fs.writeFileSync('data.json',JSON.stringify(data))
