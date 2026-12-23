const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict"),crypto=require("node:crypto")
const root=process.argv[2],hash={}
function read(p){const s=fs.readFileSync(path.join(root,p));hash[p]=crypto.createHash("sha256").update(s).digest("hex");return JSON.parse(s)}
const raw=read('../public/research/replay.json'),b=read('../public/data/local/series/bottom_history.json'),r=read('../public/data/local/series/recovery.json')
assert.equal(b.start,r.start)
const date=i=>new Date(Date.parse(b.start)+86400000*i).toISOString().slice(0,10),dt=d=>(Date.parse(d)-Date.parse(b.start))/86400000
const csv=(name,rows)=>fs.writeFileSync(name+'.csv','\ufeff'+[Object.keys(rows[0]),...rows.map(Object.values)].map(x=>x.map(y=>typeof y==='number'?+y.toFixed(7):y).join(',')).join('\n'))
const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
const med=a=>{let x=a.slice().sort((a,b)=>a-b);return (x[x.length>>1]+x[(x.length-1)>>1])/2}
const cnt=r.data.map(x=>x[12].filter(Boolean).length),fills=new Set(Object.values(r.filled).flat()),deep=new Set(r.events.filter(x=>!x.partial).map(x=>x.t))
const earlier=[]
for(const i of b.events)for(const n of [1,3,5,7,14]){
 let t=i+1,j=0
 for(;t<r.data.length;t++){j=cnt[t]>=5?j+1:0;if(j===n)break}
 if(t>=r.data.length)continue
 const px=b.data[t+1][0],future=b.data.slice(t+1,t+367).map(x=>x[0])
 assert(future.every(x=>x>0)&&future.length===366)
 earlier.push({底部:date(i),连续天:n,达标:date(t),执行:date(t+1),买入价:px,确认期缺项:r.data.slice(t-n+1,t+1).some(x=>x[12].includes(null))?1:0,确认期含补录:Array.from({length:n},(_,x)=>date(t-x)).some(x=>fills.has(x))?1:0,后90天收益:100*(future[90]/px-1),后90天最大再跌:100*(Math.min(...future.slice(0,91))/px-1),后365天收益:100*(future[365]/px-1)})
}
csv('events',earlier)
const rows=raw.map(([d,p,imp,,rv,trend])=>{
 const t=dt(d),v=r.data[t]
 return {d,p,imp,t,w:Math.min(.5,.2/rv)*(trend?1:.5),ms:d.endsWith('-01'),weekday:new Date(d).getUTCDay(),m:v[1],ma:v[2],c:cnt[t],bot:b.events.includes(t),D:deep.has(t)}
})
rows.forEach((x,i)=>assert(x.p>0&&x.w>0&&x.imp>=0&&(!i||x.t===rows[i-1].t+1)))
const months=rows.flatMap((x,i)=>x.ms?[i]:[])
const plans=[{k:'原策略',fixed:0},{k:'固定加1',fixed:1},{k:'固定加3',fixed:3},{k:'看板深熊确认',D:true},{k:'底部只加1.5',u:1.5,v:0},{k:'底部直接加3',u:3,v:0}]
for(const fixed of [1.1,1.75,3.15,4.5,5,10])plans.push({k:"固定加"+fixed,fixed})
for(const [u,v] of [[1,1],[1.5,1.5],[2.5,2.5],[5,5],[10,5],[5,10]]) plans.push({k:u+'+'+v,u,v})
for(const min of [4,5,6,7])for(const n of [1,3,5,7,14])plans.push({k:min+'项'+n+'天',min,n})
for(const exit of [90,180,365,'MVRV≥2','梅耶≥1.5','MVRV高分位','梅耶高分位'])plans.push({k:'退出'+exit,exit})
// Trailing percentile uses only earlier observations with 365+ valid values.
for(const field of ['m','ma']){
 const a=[]
 for(const x of rows){
 if(x[field]!=null){x[field+'Hi']=a.length>=365?a.filter(v=>v<=x[field]).length/a.length:0;a.push(x[field])}
 }
}
for(const p of plans.filter(p=>p.exit))plans.push({...p,k:"加5"+p.k,u:2.5,v:2.5})
for(const pct of [85,95])plans.push({k:"加5退出MVRV前"+(100-pct)+"%",u:2.5,v:2.5,exit:"MVRV高分位",pct})
const cases=[['常规',3,0,1,1],['零息',0,0,1,1],['年化1%',1,0,1,1],['赎回1工作日',3,1,1,1],['赎回2工作日',3,2,1,1],['双倍成本',3,0,2,1],['信号延迟7天',3,0,1,7],['组合压力',1,2,2,7]]
function run(a,end,plan,[scenario,apr,lag,cost,delay]){
 const {min=5,n=1,u=1.5,v=1.5,exit,D,fixed}=plan
 const rate=Math.expm1(Math.log1p(apr/100)/365)
 let cash=1,units=0,dd=0,peak=1,exp=0,interest=0,fees=0,pending=null,t1=-1,t2=-1,streak=0,stopped=false,level=0,boost=0,wait=0
 for(let i=a;i<=end;i++){
 const x=rows[i],prev=units*rows[i-1].p,prior=cash+prev,value=units*x.p
 if(i>a){const pay=Math.max(0,cash)*rate;cash+=pay;interest+=pay}
 const sig=i-delay>=a-1?rows[i-delay]:null
 if(sig&&t1<0&&sig.bot)t1=i
 if(sig&&t1>=0&&i>t1&&t2<0){
 streak=sig.c>=min?streak+1:0
 if(D?sig.D:streak>=n)t2=i
 }
 if(exit&&t2>=0&&i>t2&&!stopped){
 stopped=typeof exit==='number'?i-t2>=exit:exit==='MVRV≥2'?sig.m>=2:exit==='梅耶≥1.5'?sig.ma>=1.5:exit==='MVRV高分位'?sig.mHi>=(plan.pct??90)/100:sig.maHi>=.9
 }
 const next=fixed??(stopped?0:t2>=0?u+v:t1>=0?u:0),change=next!==boost
 boost=next
 let q=0
 if(i===end)q=-value
 else{
 // At a new order decision replace the pending target. Proceeds stay interest-bearing until execution.
 if(x.ms||change){
 const target=Math.min(.5,x.w+boost/100)
 pending=null
 if(i===a||Math.abs(prev/prior-target)>=.01){
 let due=i
 if(lag&&target>prev/prior){
 let count=lag
 while(count&&due<end){const w=rows[++due].weekday;if(w!==6&&w!==0)count--}
 }
 pending={due,target}
 }
 }
 if(pending&&pending.due===i){q=(cash+value)*pending.target-value;pending=null}
 if(pending)wait++
 }
 const fee=Math.abs(q)*(.001+x.imp*Math.sqrt(Math.abs(q)*100000))*cost
 fees+=fee
 units=q===-value?0:units+(q-(q>0?fee:0))/x.p;cash-=q+(q<0?fee:0)
 const nav=cash+units*x.p
 assert(cash>=-1e-9&&units>=-1e-9&&nav>0)
 peak=Math.max(nav,peak);dd=Math.max(dd,1-nav/peak);exp+=units*x.p/nav
 }
 return {end:cash,dd:dd*100,exp:exp*100/(end-a),interest:interest*100000,fees:fees*100000,wait,t1,t2}
}
const stats=[],windows=[],split=[]
for(const C of cases)for(const y of [1,3,5]){
 const per={}
 for(const plan of plans){
 const a=per[plan.k]=[]
 for(let j=0;j<months.length-y*12;j++){
 const start=months[j],z=run(start,months[j+y*12],plan,C)
 z.ann=(z.end**(1/y)-1)*100;z.start=rows[start].d
 a.push(z)
 if(C[0]==='常规')windows.push({年:y,策略:plan.k,起点:z.start,年化:z.ann,回撤:z.dd,平均仓位:z.exp,利息美元:z.interest,期末美元:z.end*1e5,费用美元:z.fees})
 }
 }
 for(const [k,a] of Object.entries(per)){
 const col=f=>a.map(x=>x[f]),delta=(ref,f='ann')=>a.map((x,i)=>x[f]-per[ref][i][f]),ds=delta('原策略')
 const more=x=>x>1e-9
 stats.push({情景:C[0],年:y,策略:k,窗口:a.length,年化中位:med(col('ann')),最差回撤:Math.max(...col('dd')),回撤中位:med(col('dd')),平均仓位:mean(col('exp')),利息中位美元:med(col('interest')),费用中位美元:med(col('fees')),超过30回撤:col('dd').filter(v=>v>30).length,期末亏损:col('end').filter(v=>v<1).length,较原策略年化差中位:med(ds),胜原策略:ds.filter(more).length,平原策略:ds.filter(x=>Math.abs(x)<=1e-9).length,较固定加1差中位:med(delta('固定加1')),胜固定加1:delta('固定加1').filter(more).length,较首次达标年化差中位:med(delta('1.5+1.5')),胜首次达标:delta('1.5+1.5').filter(more).length,平均等待天:mean(col('wait'))})
 if(C[0]==='常规')for(const year of [2018,2022,0]){
 const sub=ds.filter((_,i)=>year?a[i].t1>=0&&rows[a[i].t1].d.startsWith(String(year)):a[i].t1<0)
 if(sub.length)split.push({年:y,策略:k,窗口首次底部年份:year||'未触发',样本:sub.length,胜原策略:sub.filter(more).length,年化差中位:med(sub),年化差均值:mean(sub)})
 }
 }
}
csv('summary',stats);csv('windows',windows);csv('split',split)
fs.writeFileSync('audit.json',JSON.stringify({hash,plans,cases,windows:windows.length},null,2))
