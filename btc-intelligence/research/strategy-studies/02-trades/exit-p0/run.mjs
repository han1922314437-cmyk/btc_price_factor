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
function simulate(a,h,id,q,delay,apr,fraction=1){
 const end=a+h
 let cash=0,units=1000/P(a),peak=1000,dd=0,high=0,armed=false,trades=[],pending=[]
 for(let i=a;i<=end;i++){
 if(i>a)cash*=(1+apr)**(1/365)
 function sell(f,forced){
 const u=f*units,v=u*P(i)
 cash+=v*(1-.001-rows[i].impact*Math.sqrt(v));units-=u
 if(!forced)trades.push(i)
 }
 if(i===end)sell(1,true)
 else{
 if(pending[0]?.i===i)sell(pending.shift().f,false)
 const rank=rows[i].rank
 if(rank>=q)armed=true
 if(armed)high=Math.max(high,P(i))
 const ready=[false,rank>=80,rank>=90,rank>=95,...ma[i].map(m=>armed&&P(i)<m),armed&&P(i)<=high*.85,armed&&P(i)<=high*.8]
 const step=trades.length+pending.length
 if(id===9){
 if(armed&&step<3&&P(i)<ma[i][step])pending.push({i:i+delay,f:1/(3-step)})
 }else if(!step&&ready[id])pending.push({i:i+delay,f:fraction})
 }
 const nav=cash+units*P(i)
 peak=Math.max(nav,peak);dd=Math.max(dd,1-nav/peak)
 }
 const t=trades[0],f=t!=null&&t+90<N?rows.slice(t,t+91).map(x=>x.p/P(t)-1):null
 return {ret:cash/1000-1,dd,trades,up:f?Math.max(...f):null,down:f?Math.min(...f):null,wait:f?f.findIndex((r,j)=>j&&r<0):null}
}
const detail=[],out=[]
for(const [h,q,gap,delay,apr] of [[365,90,90,1,.03],[180,90,90,1,.03],[730,90,90,1,.03],[365,80,90,1,.03],[365,95,90,1,.03],[365,90,90,3,.03],[365,90,90,7,.03],[365,90,90,1,0],[365,90,180,1,.03]]){
 const starts=episodes(80,gap).filter(i=>i+h<N)
 const bench=starts.map(i=>simulate(i,h,0,q,delay,apr))
 for(let id=0;id<10;id++){
 const list=starts.map((a,j)=>{
 const x=simulate(a,h,id,q,delay,apr)
 x.diff=x.ret-bench[j].ret;x.save=bench[j].dd-x.dd
 if(!x.trades.length)assert.equal(x.diff,0)
 assert(x.trades.every(t=>t>=a+delay&&t<a+h))
 if(h===365&&q===90&&delay===1&&gap===90&&apr===.03)detail.push([D(a),'S'+id,x.trades.map(D).join('|'),pct(x.ret),pct(-x.dd),pct(x.diff),pct(x.save),pct(x.up),pct(x.down),x.wait])
 return x})
 const med=k=>pct(median(list.map(x=>x[k])))
 out.push([h,q,gap,delay,apr,'S'+id,list.length,list.filter(x=>x.trades.length).length,med('ret'),med('diff'),list.filter(x=>x.diff>0).length,med('save'),pct(-Math.max(...list.map(x=>x.dd))),med('up'),med('down')])
 }}
save('summary','天数,趋势预警分位,合并天数,延迟,现金年化,策略,样本,主动卖出,净收益中位%,配对超额中位百分点,跑赢次数,回撤改善中位百分点,最深回撤%,卖后90天最高涨幅中位%,卖后90天最低跌幅中位%',out)
save('detail','入组日,策略,主动卖出日,净收益%,回撤%,超额百分点,回撤改善百分点,首次卖后90天最高涨幅%,最低跌幅%,首次低于卖价天数_负1未出现',detail)
const check=[],ind=[],signals=[]
const starts=episodes(80,90).filter(i=>i+365<N)
const noOverlap=starts.reduce((a,i)=>{if(!a.length||i>a.at(-1)+365)a.push(i);return a},[])
for(const q of [80,90,95])for(let id=0;id<10;id++){
 const seen=new Set()
 for(const a of starts){
 const x=simulate(a,365,id,q,1,.03),base=simulate(a,365,0,q,1,.03)
 check.push([D(a),q,'S'+id,Math.max(...rows.slice(a,a+365).map(x=>x.rank)).toFixed(2),x.trades.map(D).join('|'),pct(x.ret),pct(-x.dd),pct(x.ret-base.ret)])
 if(x.trades.length)seen.add(x.trades[0])
 }
 for(const t of seen){
 const price=rows.slice(t,t+91).map(x=>x.p/P(t)-1)
 if(price.length===91)signals.push([q,'S'+id,D(t),pct(Math.max(...price)),pct(Math.min(...price)),price.findIndex((r,i)=>i&&r<0),pct(price.at(-1))])
 }
 const r=noOverlap.map(a=>simulate(a,365,id,q,1,.03))
 ind.push([q,'S'+id,noOverlap.map(D).join('|'),pct(median(r.map(x=>x.ret))),pct(-Math.max(...r.map(x=>x.dd))),r.filter((x,i)=>x.ret>simulate(noOverlap[i],365,0,q,1,.03).ret).length])
}
save('nonoverlap','预警,策略,起始日,收益中位%,最深回撤%,跑赢数',ind)
save('signals','预警,策略,首次成交日去重,90天最高涨幅%,最低跌幅%,首次收低天数_负1未出现,90天涨跌%',signals)
save('comparison','起始日,预警,策略,窗口最高分位,卖出日,收益%,回撤%,配对超额百分点',check)
const part=[]
for(const f of [.25,.5,.75,1])for(const id of [4,5,6]){
const r=starts.map(a=>simulate(a,365,id,80,1,.03,f))
part.push([f,'S'+id,pct(median(r.map(x=>x.ret))),pct(-Math.max(...r.map(x=>x.dd)))])
}
save('partial','卖出比例,80分位后规则,净收益中位%,最深回撤%',part)
