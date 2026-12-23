import fs from 'node:fs'
import assert from 'node:assert/strict'
const root='/Users/winterhan/Desktop/btc_price_1214/btc-intelligence/frontend-v2/'
const {freeze}=await import(root+'app/strategy/snapshot.mjs')
const {replay}=await import(root+'app/strategy/account.mjs')
const {rules}=await import(root+'app/strategy/rules.mjs')
const {weeklyData,PRESSURE_FACTOR}=await import(root+'app/pressure.ts')
const read=f=>JSON.parse(fs.readFileSync(root+f+'.json'))
const data={prices:read('../public/research/replay')}
for(const k of ['bottom_history','recovery','home_realized_price'])data[k]=read('../public/data/local/series/'+k)
const w=weeklyData([...read('../public/data/local/series/home_weekly_seed').points,...read('.daily/current/series/price').points],'2026-12-14')
const rows=freeze(data,'2026-12-14',w.ratios)
for(const x of rows)x.pressure=x.rp>0&&x.weekly>0&&x.p<=Math.min(PRESSURE_FACTOR*x.rp,x.p/x.weekly)
const {evaluate}=await import(root+'app/strategy/account.mjs')
const {rank}=await import(root+'app/strategy/score.mjs')
for(const years of [1,3,5])for(const apr of [.03,0]){
const all=evaluate(rows,100000,0,years,undefined,apr)
console.log(years,apr,all.length,all[0].windows.length,all.filter(x=>x.place).length,all.slice(0,5).map(x=>x.id+' '+x.score.toFixed(2)))
fs.writeFileSync('p0-'+years+'-'+apr+'.csv','id,name,rank,score,growth,dd,beatCash,utilization,idle,windows,sharpe,sortino,calmar,loss,duration,entryDiscount,win,profitShare,riskScore,returnScore,lossScore,stableScore,recoveryScore,entryScore,usageScore,tradeScore\n'+all.map(({id,name,place,score,growth,dd,beatCash,utilization,idle,windows,sharpe,sortino,calmar,loss,duration,entryDiscount,win,profitShare,parts})=>[id,name,place,score,growth,dd,beatCash,utilization,idle,windows.length,sharpe,sortino,calmar,loss,duration,entryDiscount,win,profitShare,...parts].join(',')).join('\n'))
}
