import fs from 'node:fs'
import assert from 'node:assert/strict'
const root='/Users/winterhan/Desktop/btc_price_1214/btc-intelligence/frontend-v2/'
const {freeze}=await import(root+'app/strategy/snapshot.mjs')
const {weeklyData,PRESSURE_FACTOR}=await import(root+'app/pressure.ts')
const read=f=>JSON.parse(fs.readFileSync(root+f+'.json'))
const data={prices:read('../public/research/replay')}
for(const k of ['bottom_history','recovery','home_realized_price'])data[k]=read('../public/data/local/series/'+k)
const w=weeklyData([...read('../public/data/local/series/home_weekly_seed').points,...read('.daily/current/series/price').points],'2026-12-14')
const rows=freeze(data,'2026-12-14',w.ratios)
for(const x of rows)x.pressure=x.rp>0&&x.weekly>0&&x.p<=Math.min(PRESSURE_FACTOR*x.rp,x.p/x.weekly)
const {rank,summarize,median}=await import(root+'app/strategy/score.mjs')
const N=rows.length, P=i=>rows[i].p,D=i=>rows[i]?.d??'', H=[30,90,180,365,730]
for(const [i,x] of rows.entries()){
 if(i)assert.equal(Date.parse(x.d)-Date.parse(D(i-1)),86400000)
 for(const k of ['ma','weekly','rp','m','p'])assert(x[k]>0)
}
function events(gap){
 const a=Array.from({length:10},()=>[]),last=Array(10).fill(-Infinity)
 let armed=false
 rows.forEach((x,i)=>{
 const cond=[true,x.p<x.ma,x.weekly<1,x.p<x.rp,x.m<.8,x.hits>=2,x.hits===3,x.confirm,x.pressure,armed&&x.confirm]
 if(x.confirm)armed=false
 if(x.hits===3)armed=true
 cond.forEach((v,k)=>{
 if(!v)return
 if(!k||k===7||k===9||i-last[k]>gap)a[k].push(i)
 last[k]=i
 })
 })
 return a
}
const save=(name,head,r)=>fs.writeFileSync(name+'.csv','\ufeff'+head+'\n'+r.map(t=>t.join(',')).join('\n'))
const pct=x=>x==null?'':+(100*x).toFixed(2)
const sum=[],detail=[],pair=[]
for(const gap of [90,30,180]){
 const a=events(gap)
 for(const [k,ix] of a.entries()){
 if(gap!==90&&[0,7,9].includes(k))continue
 for(const h of H){
 const ret=[],dd=[],back=[]
 for(const t of ix){
 const b=t+1,e=b+h,ok=e<N
 let low=b,recover=null
 if(ok){
 for(let i=b+1;i<=e;i++){
 if(P(i)<P(low))low=i
 if(recover===null&&P(i)>=P(b))recover=i-b
 }
 ret.push(P(e)/P(b)-1);dd.push(P(low)/P(b)-1)
 if(recover!==null)back.push(recover)
 }
 if(gap===90)detail.push(['E'+k,D(t),D(b),rows[b]?.p,h,D(e),ok?pct(ret.at(-1)):'',ok?pct(dd.at(-1)):'',ok?D(low):'',ok?recover:''])
 }
 const n=ret.length
 sum.push([gap,'E'+k,h,ix.length,n,pct(median(ret)),n?pct(ret.filter(x=>x>0).length/n):'',pct(median(dd)),n?pct(Math.min(...dd)):'',median(back),n-back.length])
 }}
 if(gap===90)for(const t of a[5]){
 const b=t+1,e=b+365
 if(e>=N)continue
 const find=(fn,start=t)=>rows.findIndex((x,i)=>i>=start&&i<e-1&&fn(x))
 const three=find(x=>x.hits===3)
 for(const [key,s] of Object.entries({E5:t,E6:three,E7:find(x=>x.confirm,t+1),E9:three<0?-1:find(x=>x.confirm,three+1),E8:find(x=>x.pressure)})){
 const j=s<0?e:s+1
 const path=Array.from({length:366},(_,i)=>1.03**(Math.min(i,j-b)/365)*(i+b<j?1:P(i+b)/P(j)))
 pair.push([D(t),key,s<0?'未等到':D(j),j-b,D(e),pct(path.at(-1)-1),pct(Math.min(...path)-1)])
 }
 }
}
save('summary','合并天数,信号,持有天数,事件数,到期数,收益中位%,上涨比例%,买后再跌中位%,最差再跌%,恢复至买价天数中位_仅恢复者,未恢复数',sum)
save('detail','信号,信号日,买入日,价格,天数,到期日,收益%,再跌%,窗口低点日,首次不低于买价天数',detail)
save('compare','两项达标,等候目标,买入日,等待天数,共同结束,组合收益%,最大本金跌幅%',pair)
assert.equal(pair.length,15)
assert(events(90)[9].every(i=>rows[i].confirm&&rows.slice(0,i).some(x=>x.hits===3)))
const tests=[]
for(const t of events(90)[5]) for(const delay of [1,3,7]){
 const b=t+1,e=b+365
 if(e>=N)continue
 const later=rows.findIndex((x,i)=>i>t&&i+delay<e&&(x.hits===3||x.confirm))
 for(const f of [0,.5,1]){
 let cash=1000,units=0,low=1000
 const fee=(q,i)=>q*(.001+rows[i].impact*Math.sqrt(q))
 for(let i=b;i<=e;i++){
 if(i>b)cash*=1.03**(1/365)
 const buy=i===t+delay?cash*f:later>=0&&i===later+delay?cash:0
 units+=(buy-fee(buy,i))/P(i);cash-=buy
 if(i===e){const v=units*P(i);cash+=v-fee(v,i);units=0}
 low=Math.min(low,cash+units*P(i))
 }
 tests.push([D(t),delay,f*100,D(t+delay),later<0?'':D(later+delay),pct(cash/1000-1),pct(low/1000-1)])
 }}
save('split','两项达标,执行延迟天数,首笔比例%,首次可成交日,第二次可成交日,净收益%,最大本金跌幅%',tests)
