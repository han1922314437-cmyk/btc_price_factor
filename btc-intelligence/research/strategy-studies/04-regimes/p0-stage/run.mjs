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
const {g13Order:dyn}=await moduleOf(code('g13').replace('(up ? 0.8 : 0.5)','y.budget'))
assert(code('g13').includes('(up ? 0.8 : 0.5)'))
rows.forEach((x,i)=>{x.stage=phase(i);x.budget=[.8,.65,.25,.5,.65][labels.indexOf(x.stage)]??.5})
const dynamic=(r,s,x,y,z,day,month,...rest)=>dyn(r,s,x,y,day,...rest)
const reserve=(r,s,x,y,day,ms,prior,old,cash,v)=>{
 if(y.hits===3||y.pressure)s.invest=true
 else if(y.confirm)s.invest=true
 else if(y.rank>=90)s.invest=false
 return s.invest?cash:-v
}
const csv=(f,h,a)=>fs.writeFileSync(f+'.csv','\ufeff'+h+'\n'+a.map(r=>r.join(',')).join('\n'))
const pools={},results=[],picks=[]
for(const years of [1,3,5]){
 const all=evaluate(rows,1000,0,years,undefined,.03)
 const by=id=>all.find(x=>x.id===id).windows
 if(years===1)pools.train=all
 const g=rules.find(r=>r.id==='G13-B')
 for(const [k,w] of by(g.id).entries()){
 const {a,b,start}=w,stage=rows[a-1].stage
 if(start<'2019-01-01')continue
 const past=pools.train[0].windows.flatMap((t,j)=>t.b<a&&t.a>30?[j]:[])
 const same=past.filter(j=>rows[pools.train[0].windows[j].a-1].stage===stage)
 function pick(ix){
 const candidates=pools.train.map(t=>summarize(t,ix.map(j=>t.windows[j])))
 return rank(candidates).find(x=>x.dd<=.30)?.id??'M10'
 }
 const pooled=pick(past),id=same.length>=6?pick(same):pooled
 picks.push([years,start,stage,same.length,id,pooled,pools.train[0].windows[past.at(-1)].finish])
 const run=(capital,order)=>trial(rows,{...g,apr:.03,order},a,b,capital,0)
 assert.deepEqual(run(1000).path,w.path)
 const B=run(1000,dynamic)
 assert(B.log.length>=2); assert.deepEqual(run(1000,(r,s,x,y,...rest)=>dynamic(r,s,x,{...y,budget:y.p>y.ma?.8:.5},...rest)).path,w.path)
 const parts=[run(500),run(300,dynamic),run(200,reserve)]
 for(const [mode,ws] of Object.entries({B1:[by('B1')[k]],D12:[by('D12')[k]],G13B:[w],A0:[by(pooled)[k]],A:[by(id)[k]],B:[B],C:parts})){
 let peak=1,dd=0,nav=1,loss=0
 const sum=f=>ws.reduce((s,t)=>s+f(t),0)
 for(let j=0;j<=b-a;j++){nav=sum(t=>t.path[j])/1000;peak=Math.max(peak,nav);dd=Math.max(dd,1-nav/peak);loss=Math.max(loss,1-nav)}
 if(ws.length===1)assert(Math.abs(dd-ws[0].dd)<1e-8)
 results.push({years,start,stage,mode,g:nav**(365/(b-a))-1,dd,loss,fees:sum(t=>t.fees),trades:sum(t=>t.log.length),end:w.finish})
 }
 }
}
csv('choices','年,起点,阶段,同类已结束样本,A,A0,最近训练终点',picks)
csv('all','年,起点,阶段,模式,年化小数,回撤幅度,本金亏损幅度,费用USD,成交日志数,终点',results.map(Object.values))
const pct=x=>+(100*x).toFixed(2),stats=[]
for(const y of [1,3,5])for(const l of ['全部',...labels]) {
 const group=results.filter(t=>t.years===y&&(l==='全部'||l===t.stage))
 const set=m=>group.filter(t=>t.mode===m)
 for(const m of new Set(group.map(t=>t.mode))){
 const s=set(m),base=set('G13B'),diff=s.map((t,i)=>t.g-base[i].g)
 stats.push([y,l,m,s.length,pct(median(s.map(t=>t.g))),pct(Math.max(...s.map(t=>t.dd))),pct(Math.max(...s.map(t=>t.loss))),s.filter(t=>t.g>.03000001).length,pct(median(diff)),diff.filter(v=>v>1e-9).length,median(s.map(t=>t.trades))])
 }}
csv('report','年,入场阶段,模式,窗口,年化中位%,最深回撤幅度%,最深本金亏损%,胜现金数,相对G13B年化差中位百分点,胜G13B数,成交日志中位数',stats)
const states=[]
for(const l of labels){
const obs=rows.flatMap((x,i)=>x.d>='2018-12-31'&&x.stage===l&&i+91<rows.length?[i]:[])
const forward=n=>obs.map(i=>rows[i+1+n].p/rows[i+1].p-1)
states.push([l,obs.length,pct(obs.filter(i=>rows[i+7].stage===l).length/obs.length),pct(median(forward(30))),pct(median(forward(90))),pct(forward(90).filter(z=>z>0).length/obs.length)])
}
csv('stages','阶段,日数,7日后同阶段%,30日收益中位%,90日收益中位%,90日正收益占比%',states)
