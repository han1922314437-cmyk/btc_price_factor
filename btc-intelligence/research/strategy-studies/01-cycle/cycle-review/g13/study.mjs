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
const csv=(f,a)=>fs.writeFileSync(f+'.csv','\ufeff'+[Object.keys(a[0]),...a.map(Object.values)].map(x=>x.join(',')).join('\n'))
add('G12',3)
function g(r,s,x,y,z,day,month,ms,prior,old,cash,v){
 if(!day)Object.assign(s,{peakNAV:1,low:Infinity,dip:false,cycle:0,recover:0,highVal:false})
 s.peakNAV=Math.max(s.peakNAV,prior)
 const risk=Math.min(.50,r.budget/x.vol)
 if(!y.up||!y.depth){s.dip=false;s.low=Infinity}
 if(y.up&&y.depth>=r.depth)s.low=Math.min(s.low,y.p)
 if(y.up&&s.low<Infinity&&y.p>=s.low*(1+r.bounce))s.dip=true
 if(y.rank>=90)s.highVal=true
 if(!y.up&&s.highVal){s.cycle=s.recover=0;s.highVal=false}
 if(y.hits>=2)s.cycle=Math.max(s.cycle,y.hits===3?.30:.15)
 if(y.pressure)s.cycle=.50
 if(y.confirm){s.recover=.20;s.until=day+(r.days??Infinity)}
 if(day>=s.until)s.recover=0
 const factor=Math.min(1,(r.fixed||0)+(y.up?.8:.5)+(r.op&&s.dip?.1:0)+(r.bottom?s.cycle:0)+(r.rec?s.recover:0))
 const brake=r.brake&&prior<=.80*s.peakNAV?.5:1
 const change=s.factor!==factor||s.brake!==brake
 s.factor=factor;s.brake=brake
 if(!ms&&!change&&!r.daily)return 0
 const w=risk*factor*brake
 return !day||Math.abs(old/prior-w)>=.01?w*(cash+v)-v:0
}
function plan(id,params={}){list.push({id,name:id,budget:.2,depth:.15,bounce:.05,op:true,bottom:true,rec:true,order:g,...params})}
plan('日常',{op:false,bottom:false,rec:false})
plan('日常加回调',{bottom:false,rec:false})
plan('日常加底部',{op:false,rec:false})
plan('日常加复苏',{op:false,bottom:false})
plan('去掉回调',{op:false})
plan('G13')
plan('不等反弹',{bounce:0})
plan('回撤10',{depth:.10})
plan('回撤20',{depth:.20})
plan('预算18',{budget:.18})
plan('预算22',{budget:.22})
plan('每日检查',{daily:true})
plan('回撤减半',{brake:true})
for(const days of [30,90,180])plan('复苏'+days,{days,op:false})
for(const fixed of [.1,.15])plan('固定'+Math.round(fixed*100),{fixed,op:false,bottom:false,rec:false})
const plans=[...rules.filter(r=>['Cash1','Swing','D12','B1'].includes(r.id)),...list]
const stats=[],windows=[],stress=[],peaks=[]
const calc=(a,b,r,c=1)=>replay(rows,r,a,b,100000,0,c)
for(const term of [1,2,3,5,8]){
 let base
 for(const r of plans){
 const ws=starts.slice(0,-term*12).map((a,k)=>{
 const w=calc(a,starts[k+term*12],r)
 assert(w.log.every(t=>t.units>=0&&t.cash>=0))
 delete w.log;delete w.path
 windows.push({id:r.id,term,start:w.start,finish:w.finish,cagr:w.growth,mdd:w.dd,loss:w.loss,exposure:w.exposure,fee:w.fees,sharpe:w.sharpe})
 return w})
 if(r.id==='Cash1')base=ws
 const t=summarize(r,ws)
 const group=fn=>median(ws.filter(fn).map(w=>w.growth))
 stats.push({id:r.id,term,n:ws.length,cagr:t.growth,dd:t.dd,loss:t.loss,sharpe:t.sharpe,sortino:t.sortino,calmar:t.calmar,exposure:t.exposure,fee:t.fees,duration:t.duration,positive:t.positive,early:group(w=>w.finish<'2022'),late:group(w=>w.start>='2022'),beatsCash1:base?ws.filter((w,i)=>w.end>base[i].end).length:null})
 if(term!==3)continue
 for(const apr of [0,.01,.02,.03])for(const cost of [1,2]){
 const run=starts.slice(0,-36).map((a,k)=>calc(a,starts[k+36],{...r,apr},cost))
 stress.push({id:r.id,apr,cost,cagr:median(run.map(w=>w.growth)),dd:Math.max(...run.map(w=>w.dd))})
 }
 for(const year of [2017,2021,2025]){
 const a=rows.indexOf(rows.filter(x=>x.d.startsWith(String(year))).reduce((a,b)=>a.p>b.p?a:b))
 const w=calc(a,a+365,r)
 peaks.push({id:r.id,start:w.start,loss:w.loss,ret:w.end-1})
 }
 }
}
csv('windows',windows);csv('results',stats);csv('stress',stress);csv('peaks',peaks)
for(const x of stats.filter(x=>x.term===3))console.log(x.id,...['cagr','dd','loss','sharpe','exposure','early','late'].map(k=>(100*x[k]).toFixed(2)),x.beatsCash1)
