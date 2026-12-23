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
const {rank,summarize,median}=await import(root+'app/strategy/score.mjs')
const labels=['上涨','上涨中回调','转弱','下跌','反弹']
for(let i=1;i<rows.length;i++)assert.equal(Date.parse(rows[i].d)-Date.parse(rows[i-1].d),86400000)
function phase(i){
 if(i<30)return '预热不足'
 const x=rows[i],up=x.ma>rows[i-30].ma
 return labels[x.p>=x.ma?(up?(x.p<=.9*Math.max(...rows.slice(i-29,i+1).map(t=>t.p))?1:0):4):up?2:3]
}
const out=[],raw=[],B=[]
const pct=x=>x==null?'':+(100*x).toFixed(2)
for(const years of [1,3,5]){
 const all=evaluate(rows,1000,0,years,undefined,.03)
 const base=all.find(x=>x.id==='B1').windows
 if(years===1)for(const w of all.find(t=>t.id==="G13-B").windows)B.push([1,w.start,null,phase(w.a-1),"G13-B",w.growth,w.dd])
 if(years===1){assert.equal(base.length,118);assert.equal(pct(all.find(x=>x.id==='G13-B').growth),25.93)}
 for(const s of all)for(const w of s.windows)raw.push([years,w.start,rows[w.b].d,phase(w.a-1),s.id,pct(w.growth),pct(w.dd),pct(w.loss),pct(w.exposure)])
 for(const label of ['全部',...labels]){
 const group=all.map(s=>summarize(s,s.windows.filter(w=>label==='全部'||phase(w.a-1)===label)))
 if(!group[0].windows.length)continue
 rank(group)
 for(const x of group){
 const ws=x.windows,n=ws.length
 const diff=id=>ws.map(w=>w.growth-all.find(t=>t.id===id).windows.find(v=>v.a===w.a).growth)
 const d=diff('G13-A')
 out.push([years,label,n,x.id,x.name,x.place,pct(x.growth),pct(x.dd),pct(x.loss),pct(x.positive),pct(x.beatCash),pct(x.utilization),x.idle,pct(median(d)),d.filter(v=>v>1e-8).length,d.filter(v=>v< -1e-8).length,pct(median(diff('B1'))),x.valid])
 }
 }
}
function save(file,header,data){fs.writeFileSync(file+'.csv','\ufeff'+header+'\n'+data.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\n'))}
save('summary','持有年,阶段,窗口数,ID,策略,组内原评分名次,年化中位%,最深回撤幅度%,最大本金亏损%,正收益窗口%,跑赢现金%,平均仓位%,空仓窗口,相对G13-A年化差中位百分点,胜A次数,负A次数,相对满仓年化差中位百分点,有效风险窗口',out)
save('windows','持有年,起点,终点,阶段,ID,年化%,回撤幅度%,本金亏损%,平均仓位%',raw)
const tests=[]
for(const threshold of [.05,.1,.15,.2]){
 const ws=B.filter(r=>r[0]===1&&r[4]==='G13-B'&&r[3].startsWith('上涨'))
 for(const pull of [true,false]){
 const selected=ws.filter(r=>{
 const i=rows.findIndex(x=>x.d===r[1])-1
 return (rows[i].p<=(1-threshold)*Math.max(...rows.slice(i-29,i+1).map(t=>t.p)))===pull})
 tests.push([pct(threshold),pull?'回调':'其余上涨',selected.length,pct(median(selected.map(r=>r[5]))),pct(Math.max(...selected.map(r=>r[6])))])
 }}
save('sensitivity','回调门槛%,组别,窗口数,一年年化中位%,最深回撤幅度%',tests)
