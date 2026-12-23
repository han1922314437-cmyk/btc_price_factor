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
const dir=root+'app/strategy/'
const moduleOf=src=>import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'))
const code=f=>fs.readFileSync(dir+f+'.mjs','utf8')
const {replay:trial}=await moduleOf(code('account').replaceAll('"./','"file://'+dir).replace(': decide(',': (r.order??decide)('))
const base=rules.find(x=>x.id==='G13-B'),N=rows.length
const signals=rows.map((x,i)=>{
 const j=Math.round((Date.parse(x.d)-Date.parse(data.recovery.start))/86400000)
 const prices=data.recovery.data
 assert(prices[j][0]===x.p)
 const below=[50,100,200].map(n=>x.p<prices.slice(j+1-n,j+1).reduce((s,y)=>s+y[0],0)/n)
 return {...x,below,stage:phase(i)}
})
function order(r,s,x,y,z,day,month,ms,prior,old,cash,v){
 const up=(y.lagP??y.p)>y.ma,m=r.m
 if(!day)Object.assign(s,{boost:0,until:0,tranches:[],ready:true,extra:0})
 if(y.rank>=90)s.hot=true
 if(s.hot&&!up){s.hot=false;s.boost=s.until=0}
 if(y.hits>=2)s.boost=Math.max(s.boost,y.hits===3?.30:.15)
 if(y.pressure)s.boost=.5
 if(y.confirm)s.until=day+90
 const factor=Math.min(1,(up?.8:.5)+s.boost+(day<s.until?.2:0))
 const budget=Math.min(.5,.2/x.vol)
 if(s.tranches.length&&m!=="B")s.tranches=s.tranches.filter(t=>!(m==="D"?day-t.day>=90:m==="C"?t.value:t.value&&day-t.day>=90))
 if(y.rank>=80&&s.ready){s.warn=true;s.ready=false;s.step=0;s.extra=0}
 if(y.rank<80&&!s.warn)s.ready=true
 if(s.warn&&y.below[s.step]){
 if(["B","C","D","E","F","G"].includes(m)&&s.tranches.length<3)s.tranches.push({day,step:s.step})
 if(++s.step===3)s.warn=false
 }
 if(y.rank<=50){s.warn=false;s.ready=true}
 if(y.hits>=2)s.extra=Math.max(s.extra,y.hits===3?1:.5)
 if(y.confirm&&s.extra)s.extra=1
 let cut=0
 for(const t of s.tranches){
 if(day>t.day&&y.rank<=50)t.value=true
 const a=t.value?0:1,b=day-t.day>=90?0:1
 cut+=.25*(m==='B'?1:m==='C'?a:m==='D'?b:(a+b)/2)
 }
 if(m==='B'&&cut>.75)cut=.75
 cut=Math.min(.75,cut)
 const add=['A','F','G'].includes(m)?r.size:0
 const f=m==='control'?1:m==='plain'?(up?.8:.5):factor
 const mix=(1-add)*f*(1-cut),inc=add*s.extra*(1-cut)
 if(!ms&&s.mix===mix&&s.inc===inc)return 0
 s.mix=mix;s.inc=inc
 const target=Math.min(m==='G'?budget:1,(mix*budget+inc)*(r.scale??1))
 return !day||Math.abs(old/prior-target)>=.01?target*(cash+v)-v:0
}
const dates=new Map(rows.map((x,i)=>[x.d,i]))
function end(i,n){
 const d=new Date(rows[i].d),day=d.getUTCDate()
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n)
 const next=new Date(d);next.setUTCMonth(next.getUTCMonth()+1);next.setUTCDate(0)
 d.setUTCDate(Math.min(day,next.getUTCDate()))
 return dates.get(d.toISOString().slice(0,10))
}
function run(a,b,m,src=signals,size=.2,apr=.03,cost=1,scale=1){
 const rule={...base,apr,m,size,scale,order:m==="G13"&&src===signals?undefined:order}
 const w=trial(src,rule,a,b,1000,0,cost)
 if(m==='G13'&&a%127===1&&src===signals&&cost===1)assert.deepEqual(w.path,replay(rows,{...base,apr},a,b,1000,0).path)
 return [w.growth,w.dd,w.loss,w.sharpe,w.sortino,w.calmar,w.duration,w.entryDiscount,w.exposure,w.win,w.profitShare,w.fees,w.log.length,w.end]
}
const modes=['G13','A','B','C','D','E','F','G','plain','control']
const head='CAGR,DD,loss,Sharpe,Sortino,Calmar,duration,entryDiscount,exposure,win,profitShare,fees,trades,end'
const output=fs.openSync('windows.csv','w')
fs.writeSync(output,'months,start,endDate,stage,scenario,mode,'+head+'\n')
const variants=[['base'],['zero',signals,.2,0],['one',signals,.2,.01],['two',signals,.2,.02],['double',signals,.2,.03,2]]
for(const lag of [3,7])variants.push(['lag'+lag,signals.map((x,i)=>i<lag?x:{...signals[i-lag+1],d:x.d,p:x.p,impact:x.impact,vol:signals[i-lag+1].vol,lagP:signals[i-lag+1].p})])
for(const n of [6,12,24,36,60,96]){
 for(let a=1;a<N;a++){
 const b=end(a,n);if(!b)break
 const monthly=rows[a].d.endsWith('-01')
 const line=(s,m,w)=>fs.writeSync(output,[n,rows[a].d,rows[b].d,signals[a-1].stage,s,m,...w].join(',')+'\n')
 for(const [s,src,size,apr,cost] of monthly?variants:[variants[0]]){
 for(const m of modes)line(s,m,run(a,b,m,src,size,apr,cost))
 }
 if(monthly)for(const m of ['A','F','G'])for(const size of [.05,.1,.15,.3])line('size'+Math.round(size*100),m,run(a,b,m,signals,size))
 }
 console.log(n)
}
const matched=fs.openSync('matched.csv','w')
fs.writeSync(matched,'months,start,mode,expGap,CAGRdiff,DDdiff\n')
for(const n of [6,12,24,36,60,96])for(let a=1;a<N;a++){
 if(!rows[a].d.endsWith('-01'))continue
 const b=end(a,n);if(!b)break
 const g=run(a,b,'G13')
 assert.deepEqual(g,run(a,b,'replica'))
 for(const m of ['G13','A','E','F','G']){
 const target=run(a,b,m)
 let l=0,u=4,best=[0,0,0,0,0,0,0,0,9]
 for(let j=0;j<12;j++){
 const s=(l+u)/2,w=run(a,b,'plain',signals,.2,.03,1,s)
 if(Math.abs(w[8]-target[8])<Math.abs(best[8]-target[8]))best=w
 if(w[8]<target[8])l=s;else u=s
 }
 fs.writeSync(matched,[n,rows[a].d,m,target[8]-best[8],target[0]-best[0],target[1]-best[1]].join(',')+'\n')
 }
}
