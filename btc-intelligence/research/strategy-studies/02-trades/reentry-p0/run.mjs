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
const P=i=>rows[i].p,D=i=>rows[i]?.d??'',N=rows.length
const pct=x=>x==null?'':+(100*x).toFixed(2)
const avg=a=>a.reduce((s,v)=>s+v,0)/a.length
const price=data.recovery.data.map(v=>v[0])
const ma=rows.map((x,i)=>{
 const j=(Date.parse(x.d)-Date.parse(data.recovery.start))/86400000
 assert.equal(price[j],x.p)
 assert(x.rank!=null&&(!i||Date.parse(x.d)-Date.parse(D(i-1))===86400000))
 const a=[50,100,200].map(n=>avg(price.slice(j+1-n,j+1)))
 assert(Math.abs(a[2]-x.ma)<.0001)
 return a
})
const save=(f,h,r)=>fs.writeFileSync(f+'.csv','\ufeff'+h+'\n'+r.map(x=>x.join(',')).join('\n'))
const episodes=(q,gap)=>rows.flatMap((x,i)=>i>=gap&&x.rank>=q&&!rows.slice(i-gap,i).some(y=>y.rank>=q)?[i]:[])
const fee=(v,i)=>v*(.001+rows[i].impact*Math.sqrt(v))
const events=[]
for(const k of [0,1]){
 const logged=fs.readFileSync('../exit-p0/signals.csv','utf8').split('\n').filter(x=>x.startsWith('80,S'+(4+k)+',')).map(x=>x.split(',')[2])
 for(const a of episodes(80,90)){
 const t=rows.findIndex((x,i)=>i>=a&&x.p<ma[i][k])+1
 if(t<=a||t>=a+365||t+365>=N)continue
 assert(logged.includes(D(t)))
 events.push({a,t,k})
 }
 assert.deepEqual(events.filter(x=>x.k===k).map(x=>D(x.t)),logged)
}
function test({a,t,k},r,h=365,lag=1,apr=.03){
 const end=t+h, high=Math.max(...rows.slice(a,t+1).map(x=>x.p))
 let cash=r<0?0:1000-fee(1000,t),btc=r<0?1000/P(t):0,peak=1000,dd=0,nav=0,trigger=null,streak=0,spent=0,qty=0
 const fills=[]
 for(let i=t+1;i<=end;i++){
 cash*=(1+apr)**(1/365)
 if(i===end){
 const v=btc*P(i);cash+=v-fee(v,i);btc=0
 }else if(r>=0){
 if(trigger===null){
 const cross=j=>P(i)>ma[i][j]&&P(i-1)<=ma[i-1][j]
 streak=P(i)>ma[i][k]?streak+1:0
 if([false,P(i)<=.9*P(t),P(i)<=.8*P(t),cross(0),cross(1),cross(2),rows[i].rank<=50,rows[i].hits>=2,rows[i].confirm,i-t>=90,P(i)>high,streak>=7][r])trigger=i
 }
 if(trigger!==null){
 const d=i-trigger-lag
 if(r===9?[0,30,60].includes(d):d===0){
 const v=cash/(r===9?3-d/30:1),u=(v-fee(v,i))/P(i)
 cash-=v;btc+=u;spent+=v;qty+=v/P(i);fills.push(i)
 }
 }
 }
 nav=cash+btc*P(i);peak=Math.max(peak,nav);dd=Math.max(dd,1-nav/peak)
 assert(nav>0&&cash>=0)
 }
 assert(fills.every(i=>i>=t+lag+1&&i<end))
 if(!fills.length&&r>=0)assert(Math.abs(nav-(1000-fee(1000,t))*(1+apr)**(h/365))<1e-6)
 return {ret:nav/1000-1,dd,wait:fills.length?fills[0]-t:null,price:qty?spent/qty/P(t)-1:null,dates:fills.map(D).join('|')}
}
const detail=[],out=[]
for(const [h,lag,apr] of [[365,1,.03],[180,1,.03],[365,3,.03],[365,7,.03],[365,1,0]]){
 for(const k of [0,1]){
 const all=events.filter(x=>x.k===k)
 const independent=all.reduce((s,x)=>{if(!s.length||s.at(-1).t+h<x.t)s.push(x);return s},[])
 for(const sample of [all,independent])for(let r=-1;r<12;r++){
 const label=r<0?'持有':'R'+r,mode=k?'MA100':'MA50'
 const results=sample.map(e=>{
 const x=test(e,r,h,lag,apr),base=test(e,-1,h,lag,apr),cash=test(e,0,h,lag,apr)
 x.excess=x.ret-base.ret;x.cash=x.ret-cash.ret
 if(sample===all&&h===365&&lag===1&&apr===.03)detail.push([mode,D(e.a),D(e.t),label,x.dates,x.wait,pct(x.price),pct(x.ret),pct(-x.dd),pct(x.excess)])
 return x})
 const med=f=>median(results.map(x=>x[f]))
 out.push([mode,h,lag,apr,sample===all?'全部':'不重叠',label,sample.length,results.filter(x=>x.wait).length,results.filter(x=>x.price<0).length,med('wait'),pct(med('ret')),pct(-Math.max(...results.map(x=>x.dd))),results.filter(x=>x.excess>1e-9).length,results.filter(x=>x.cash>1e-9).length,pct(med('excess'))])
 }
 }}
save('summary','卖出均线,观察天,回补延迟,现金年化,样本,规则,窗口数,回补数,低价回补数,已回补等待天数中位,净收益中位%,最深回撤%,胜持有数,胜现金数,配对超额中位百分点',out)
save('detail','卖出均线,预警,卖出日期,规则,回补日期,等待天数,回补均价相对卖价%,净收益%,回撤%,相对持有超额百分点',detail)
const extra=[],table=[]
for(const k of [0,1])for(const id of [-1,6,9,10,12,13]){
 const group=events.filter(e=>e.k===k)
 const arr=group.map(e=>{
 const {a,t}=e,high=Math.max(...rows.slice(a,t+1).map(x=>x.p))
 const base=test(e,-1)
 let ret,dd,dates
 if(id<=10)({ret,dd,dates}=test(e,id))
 else{
 const buy=[rows.findIndex((x,i)=>i>t&&x.rank<=50),id===12?rows.findIndex((x,i)=>i>t&&x.p>high):t+90].map(i=>i+1)
 let cash=(1000-fee(1000,t))/2,units=0,peak=1000,nav=1000,remaining=2
 dd=0;dates=buy.filter(i=>i>t&&i<t+365).sort((a,b)=>a-b).map(D).join('|')
 for(let i=t+1;i<=t+365;i++){
 cash*=1.03**(1/365)
 const n=i<t+365?buy.filter(b=>b===i).length:0
 remaining-=n;units+=(n*cash-fee(n*cash,i))/P(i)
 const v=units*P(i)
 nav=remaining*cash+v-(i===t+365?fee(v,i):0)
 peak=Math.max(nav,peak);dd=Math.max(dd,1-nav/peak)
 }
 ret=nav/1000-1
 }
 extra.push([k,D(t),id,dates,pct(ret),pct(-dd),pct(ret-base.ret)])
 return {ret,dd,diff:ret-base.ret}
 })
 table.push([k,id,pct(median(arr.map(x=>x.ret))),pct(avg(arr.map(x=>x.ret))),pct(-Math.max(...arr.map(x=>x.dd))),arr.filter(x=>x.diff>0).length,pct(Math.min(...arr.map(x=>x.diff)))])
}
save('extra','0为50线1为100线,卖出日,规则,回补,收益%,回撤%,超额百分点',extra)
save('cost','0为50线1为100线,规则,中位收益%,平均收益%,最深回撤%,胜持有,最差超额百分点',table)
