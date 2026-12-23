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
const rows=raw.map(([d,p,imp,,rv,trend])=>{
 const t=dt(d),v=r.data[t]
 return {d,p,imp,t,w:Math.min(.5,.2/rv)*(trend?1:.5),ms:d.endsWith('-01'),weekday:new Date(d).getUTCDay(),m:v[1],ma:v[2],c:cnt[t],bot:b.events.includes(t),D:deep.has(t)}
})
rows.forEach((x,i)=>assert(x.p>0&&x.w>0&&x.imp>=0&&(!i||x.t===rows[i-1].t+1)))
const months=rows.flatMap((x,i)=>x.ms?[i]:[])
const cases=[['常规',3,0,1,1],['零息',0,0,1,1],['年化1%',1,0,1,1],['赎回1工作日',3,1,1,1],['赎回2工作日',3,2,1,1],['双倍成本',3,0,2,1],['信号延迟7天',3,0,1,7],['组合压力',1,2,2,7]]
function run(a,end,plan,[scenario,apr,lag,cost,delay]){
 let t1=-1,t2=-1,boost=0,armed=false,log=[]
 const rate=Math.expm1(Math.log1p(apr/100)/365)
 let cash=1,units=0,dd=0,peak=1,exp=0,interest=0,fees=0,pending=null,wait=0
 for(let i=a;i<=end;i++){
 const x=rows[i],prev=units*rows[i-1].p,prior=cash+prev,value=units*x.p
 if(i>a){const pay=Math.max(0,cash)*rate;cash+=pay;interest+=pay}
 const sig=i-delay>=a-1?rows[i-delay]:null

 let next=boost
 if(sig&&plan!=='原策略'){
   if(t1<0&&sig.bot){t1=i;next=2.5}
   else if(t1>=0&&t2<0&&sig.c>=5){t2=i;next=5}
   else if(t2>=0){
     const p=sig.rank
     const cross=sig.ma>0&&sig.ma<1&&rows[i-delay-1].ma>=1

     const hit=plan==='D'||plan==='B'?p>=.9:sig[plan]
     if(armed&&cross||hit&&(plan==='B'||plan.endsWith('立即')))next=0
     if(hit&&!armed){log.push(sig.d+'预警');armed=true}
     if(next===0){t1=t2=-1;armed=false}
   }
 }
 const change=next!==boost
 if(change&&i<end)log.push(x.d+'→'+next)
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
 return {end:cash,dd:dd*100,exp:exp*100/(end-a),interest:interest*100000,fees:fees*100000,wait,log:log.join(" ")}
}
const old=JSON.parse(fs.readFileSync('../cash-research2/audit.json'))
assert.deepEqual(hash,old.hash)
const refs=fs.readFileSync('../cash-validation/continuous.csv','utf8').trim().split('\n').slice(1).map(x=>x.split(','))
const series=[r.data.map(x=>x[1]),r.data.map(x=>x[2]),b.data.map(x=>x[1]==null?null:100-x[1]),r.data.map(x=>x[6])]
const full=[],rolling=[],wins=[]
for(const len of [1461,1096,1826]){
 for(const x of rows){

 const ranks=[0,1,2,3].map(k=>{
 const v=series[k],val=v[x.t],past=v.slice(Math.max(0,x.t-len),x.t).filter(Number.isFinite)
 return Number.isFinite(val)&&past.length>=365?past.filter(z=>z<=val).length/past.length:null
 })
 x.rank=ranks[0]
 for(const [name,n,q] of [['二项',2,.9],['三项',3,.9],['四项',4,.9],['三项85',3,.85],['三项95',3,.95],['三项去估算',3,.9]]){
 const count=ranks.filter((z,k)=>z>=q&&!(name==='三项去估算'&&(k===2||k===3&&r.filled[6].includes(x.d)))).length
 x[name]=x[name+'立即']=count>=n
 }
 x.Dsignal=x.rank>=.9
 }
 if(len===1461)for(const name of ['Dsignal','二项','三项','四项','三项85','三项95']){
 let last=-100
 for(let j=1;j+90<rows.length;j++){
 const x=rows[j]
 if(!x[name]||rows[j-1][name]||j-last<=90)continue
 last=j
 const values=rows.slice(j,j+91).map(t=>t.p)
 wins.push({规则:name,日期:x.d,后90天最大再跌:100*(Math.min(...values)/x.p-1),后90天涨跌:100*(values[90]/x.p-1)})
 }
 }
 for(const C of (len===1461?cases:[cases[0]])){
 for(const plan of ['B','D','二项','三项','四项','三项85','三项95','三项去估算','二项立即','三项立即','四项立即']){
 for(const [k,a,e] of [['全程',months[0],rows.length-1],['首轮',months[0],months[78]],['次轮',months[78],rows.length-1]]){
 const z=run(a,e,plan,C)
 const ref=refs.find(x=>x[0]===C[0]&&x[1]===({原策略:'基准',A:'持有',B:'近四年'})[plan]&&x[2]===k)
 if(ref&&len===1461)assert(Math.abs(z.end*1e5-ref[7])<.001&&Math.abs(z.dd-ref[6])<1e-6)
 full.push({情景:C[0],回看天:len,方案:plan,区间:k,年化:100*(z.end**(365/(e-a))-1),回撤:z.dd,终值:z.end*1e5,目标增量变化:z.log})
 }
 for(const y of [1,3,5]){
 let ann=[],dd=[],ds=[],rs=[]
 for(let j=0;j<months.length-y*12;j++){
 const go=p=>run(months[j],months[j+y*12],p,C),z=go(plan),ref=go('D')
 const ret=x=>100*(x.end**(1/y)-1)
 ann.push(ret(z));dd.push(z.dd);ds.push(ret(z)-ret(ref));rs.push(z.dd-ref.dd)
 }
 const win=a=>a.filter(x=>x>1e-8).length,loss=a=>a.filter(x=>x< -1e-8).length
 rolling.push({情景:C[0],回看天:len,方案:plan,年:y,窗口:dd.length,年化中位:med(ann),最差回撤:Math.max(...dd),超30:dd.filter(x=>x>30).length,收益胜D:win(ds),收益负D:loss(ds),回撤胜D:loss(rs),回撤负D:win(rs)})
 }
 }
 }
}
csv('continuous',full);csv('rolling',rolling)

csv('warnings',wins)
