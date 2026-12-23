import fs from 'node:fs'
import assert from 'node:assert/strict'
import {freeze} from './lib/snapshot.mjs'
import {replay} from './lib/sim.mjs'
import {replay as baseReplay} from './lib/account.mjs'
import {rules} from './lib/rules.mjs'
import {median,rank,summarize} from './lib/score.mjs'
import {weeklyData,PRESSURE_FACTOR} from './lib/pressure.ts'
const read=f=>JSON.parse(fs.readFileSync(process.env.R+'/'+f+'.json'))
const series=k=>read('../public/data/local/series/'+k)
const input={prices:read('../public/research/replay')}
for(const k of ['bottom_history','recovery','home_realized_price'])input[k]=series(k)
const home=read('.daily/current/series/price').points
const weeks=weeklyData([...series('home_weekly_seed').points,...home],'2026-12-14').ratios
const rows=freeze(input,'2026-12-14',weeks)
const px=new Map(home)
for(const [i,x] of rows.entries()){
 assert.equal(px.get(x.d),x.p)
 x.high=Math.max(...rows.slice(Math.max(0,i-89),i+1).map(y=>y.p))
 x.depth=1-x.p/x.high
 x.pressure=x.rp>0&&x.weekly>0&&x.p<=Math.min(PRESSURE_FACTOR*x.rp,x.p/x.weekly)
 x.up=x.ma>0&&x.p>x.ma
 x.rising=x.up&&rows[i-30]?.ma>0&&x.ma>rows[i-30].ma
}
console.log(rows.length,rows.at(-1).d,rows.filter(x=>x.pressure).length,rows.filter(x=>x.confirm).map(x=>x.d))
const starts=rows.flatMap((x,i)=>i&&x.d.endsWith('-01')?[i]:[])
const list=[]
function add(id,layer,config={}){list.push({id,name:id,layer,cap:1,dip:.2,order,...config})}
function order(r,s,x,y,z,day,month,ms,prior,old,cash,v){
 const up=y.up
 const execute=q=>{
  if(!r.lag)return q
  if(q<=0){s.pending=null;return q}
  let i=rows.indexOf(x),left=r.lag
  while(left&&++i<rows.length){const d=new Date(rows[i].d).getUTCDay();if(d>0&&d<6)left--}
  s.pending={date:rows[i]?.d,amount:q}
  return 0
 }
 if(!day){s.wait=0;s.add=0;s.cycle=0;s.rec=0;s.hot=false;s.stop=false}
 if(!up){s.add=0;s.wait=0;s.armed=false}
 else{
 s.wait++
 if(y.depth===0){s.add=0;s.armed=false}
 if(r.cross&&s.armed&&x.cross)s.add=.15
 if(r.layer>=2&&y.depth>=r.dip&&(!r.rising||y.rising)){if(r.cross)s.armed=true;else s.add=.15}
 }
 if(r.layer===3){
 if(y.rank>=90)s.hot=true
 if(s.hot&&!up){s.cycle=s.rec=0;s.hot=false}
 if(y.hits>=2)s.cycle=Math.max(s.cycle,y.hits===3?.20:.10)
 if(y.pressure)s.cycle=.35
 if(y.confirm)s.rec=.10
 }
 if(r.guard&&s.stop!==2&&y.rank>=90)s.stop=true
 if(r.guard&&s.stop&&!up)s.stop=2
 if(s.stop===2&&up&&y.rising)s.stop=false
 let w=.20+(up?.20:0)+s.add+s.cycle+s.rec
 if(r.follow&&up&&s.wait>=90&&!s.add)w+=.15
 if(r.guard&&s.stop===2)w=.1
 if(r.vol)w=Math.min(w,.2/x.vol)
 w=Math.min(w,r.cap)
 if(r.core){
  const boost=(r.daily?0:s.add/3)+(r.extreme?(s.cycle+s.rec)/4:0)
  const event=s.boost!==boost
  s.boost=boost
  w=Math.min(.5,Math.min(.5,.2/x.vol)*(x.trend?1:.5)+boost)
  if(!ms&&!event)return 0
  return !day||Math.abs(old/prior-w)>=.01?w*(cash+v)-v:0
 }
 const change=w!==s.w;s.w=w
 if(ms||change)return execute(!day||Math.abs(old/prior-w)>=.01?w*(cash+v)-v:0)
 if(s.pending?.date===x.d){const q=s.pending.amount;s.pending=null;return Math.min(q,Math.max(0,w*(cash+v)-v))}
 return 0
}
add('回调15等上穿',2,{dip:.15,cross:true})
add('原底仓等上穿',2,{core:true,dip:.15,cross:true})
add('原底仓加回调',2,{core:true,dip:.15})
add('原底仓加周期',3,{core:true,extreme:true,daily:true})
add('原底仓加两层',3,{core:true,extreme:true,dip:.15})
add('周期无回调',3,{dip:2})
add('日常',1)
for(const d of [.1,.15,.2,.25,.3])for(const rising of [false,true])add('回调'+Math.round(100*d)+(rising?'上斜':''),2,{dip:d,rising})
add('持续上涨补仓',2,{follow:true})
add('G12',3)
for(const cap of [.5,.6,.7,.8])add('上限'+cap*100,3,{cap})
add('趋势退出',3,{guard:true})
for(const layer of [1,2,3])add('波动控制'+layer,layer,{vol:true})
add('回调上限50',2,{cap:.5})
const csv=(f,a)=>fs.writeFileSync(f+'.csv','\ufeff'+[Object.keys(a[0]),...a.map(Object.values)].map(x=>x.join(',')).join('\n'))
const results=[],windows=[],peaks=[],events=[]
for(const dip of [.1,.15,.2,.25,.3]){
 let last=-100
 for(let i=90;i+91<rows.length;i++){
 const x=rows[i]
 if(!x.up||x.depth<dip||i-last<=90)continue
 last=i
 const p=rows[i+1].p,f=rows.slice(i+1,i+92).map(v=>v.p)
 events.push({dip,date:x.d,rising:x.rising,ret:f.at(-1)/p-1,worst:Math.min(...f)/p-1,regain:Math.max(...f)>=x.high})
 }
}
csv('events',events)
for(const years of [1,2,3,5,8]){
 const runs=new Map()
 const plans=[...rules,...list]
 for(const r of plans){
 const ws=[]
 for(let k=0;k<starts.length-years*12;k++){
 const a=starts[k],b=starts[k+years*12],args=[rows,r,a,b,100000,0]
 const w=replay(...args)
 if(k===0&&!r.order)assert.deepEqual(w,baseReplay(...args))
 for(const t of w.log)assert(t.cash>=0&&t.units>=0)
 delete w.path;delete w.log
 ws.push(w)
 windows.push({years,id:r.id,start:w.start,end:w.finish,cagr:w.growth,dd:w.dd,loss:w.loss,exposure:w.exposure,sharpe:w.sharpe,fees:w.fees})
 }
 runs.set(r.id,summarize(r,ws))
 }
 rank(rules.map(r=>runs.get(r.id)))
 for(const [id,r] of runs){
 const ws=r.windows,ref=runs.get('Swing').windows
 const med=key=>median(ws.map(w=>w[key]))
 results.push({years,id,name:r.name,n:ws.length,score:r.score??'',place:r.place??'',cagr:r.growth,dd:r.dd,loss:r.loss,sharpe:r.sharpe,sortino:r.sortino,calmar:r.calmar,positive:r.positive,days:r.duration,exposure:r.exposure,fees:r.fees,winSwing:ws.filter((w,i)=>w.end>ref[i].end).length/ws.length,avgCostD12:median(ws.map((w,i)=>w.avg?w.avg/runs.get('D12').windows[i].avg-1:null)),recent:median(ws.filter(w=>w.start>='2022').map(w=>w.growth)),early:median(ws.filter(w=>w.finish<'2022').map(w=>w.growth))})
 }
}
csv('results',results);csv('windows',windows)
const stress=[]
for(const r of [...rules.filter(x=>['Swing','Cash1','B1','D12'].includes(x.id)),...list]){
 for(const year of [2017,2021,2025]){
 const x=rows.filter(x=>x.d.startsWith(String(year))).reduce((a,b)=>a.p>b.p?a:b),i=rows.indexOf(x)
 if(i+365>=rows.length)continue
 const w=replay(rows,r,i,i+365,100000,0)
 peaks.push({id:r.id,day:x.d,loss:w.loss,ret:w.end-1})
 }
 for(const apr of [0,.01,.02,.03])for(const cost of [1,2]){
 const ws=starts.slice(0,-36).map((a,k)=>replay(rows,{...r,apr},a,starts[k+36],100000,0,cost))
 stress.push({id:r.id,apr,cost,cagr:median(ws.map(w=>w.growth)),dd:Math.max(...ws.map(w=>w.dd))})
 }
}
csv('peaks',peaks);csv('stress',stress)

const delay=[]
for(const lag of [0,1,2,3])for(const id of ['G12','日常','回调15']){
 const r=list.find(x=>x.id===id)
 const ws=starts.slice(0,-36).map((a,k)=>replay(rows,{...r,lag,apr:.03},a,starts[k+36],100000,0))
 delay.push({id,lag,cagr:median(ws.map(w=>w.growth)),dd:Math.max(...ws.map(w=>w.dd))})
}
csv('delay',delay)
