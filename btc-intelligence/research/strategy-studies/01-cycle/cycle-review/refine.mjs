import {createRequire} from 'node:module'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const root=process.argv[2]||'/Users/winterhan/Desktop/btc_price_1214/btc-intelligence'
const req=createRequire(root+'/public/index.js'),run=req('./js/replay.js'),p=req('./research/replay.json')
const {prepare,defaults,simulate}=await import(root+'/frontend-v2/app/strategy/cash.mjs')
const local=k=>req('./data/local/'+k+'.json'), series=k=>local('series/'+k)
const b=series('bottom_history'),r=series('recovery'),rows=prepare([p,b,r],defaults)
const ix=d=>(Date.parse(d)-Date.parse(r.start))/86400000
const confirmed=new Set(r.events.filter(x=>!x.partial).map(x=>x.t))
assert.equal(b.start,r.start)
const signals=rows.map((x,i)=>{
 const j=ix(x.d),[price,loss,sopr,m]=b.data[j]
 const levels=[loss>=50,sopr!=null&&sopr<.98,m!=null&&m<.8].filter(Boolean).length
 const ratios={200:x.ratio}
 for(const n of [50,100,150]){
  const w=r.data.slice(j-n+1,j+1)
  ratios[n]=w.every(a=>a[0]>0)?r.data[j][0]*n/w.reduce((t,a)=>t+a[0],0):null
 }
 return {...x,levels,m:r.data[j][1],confirm:confirmed.has(j),ratios}
})
const months=p.flatMap(([d],i)=>d.endsWith('-01')?[i]:[])
const median=a=>{a.sort((a,b)=>a-b);return (a[(a.length>>1)]+a[(a.length-1)>>1])/2}
const summary=[],detail=[]
const prev=new Map(fs.readFileSync('windows.csv','utf8').trim().split('\n').slice(1).map(s=>{let a=s.split(',');return [a[5]+a[4]+a[6],a]}))
let verified=0
for(const [delay,cost,years] of [[1,1,5],[1,1,3],[1,1,1],[7,2,5],[3,1,5]]){
const plans=[]
for(const step of [1.25,1.875,2.5,3.125,3.75,5]){
 for(const rank of [80,85,90,95])for(const ma of [0,50,100,150,200])plans.push({step,rank,ma})
 plans.push({step,rank:101,ma:0})
}
for(const apr of [0,1,2,3]){
 const groups=Object.fromEntries(['Swing',...plans.map((_,i)=>i)].map(k=>[k,[]]))
 for(let t=0;t+12*years<months.length;t++){
 const start=months[t],end=months[t+years*12]
 const input=p.slice(start-1,end+1).map(a=>[...a.slice(0,7),cost])
 const ext=Object.fromEntries(plans.map(({step,rank,ma},n)=>[n,()=>{
  let stage=0,armed=false
  return ({i,ms,old,prior,cash,v})=>{
   const h=start+i-1,j=h-delay,x=rows[h],s=signals[j],before=stage
   if(j>=start-1){
    if(!stage&&s.m>0&&s.m<1)stage=1
    if(s.levels>=2)stage=Math.max(stage,2)
    if(s.levels===3)stage=Math.max(stage,3)
    if(stage&&s.confirm)stage=4
    if(armed&&s.ratios[ma]>0&&s.ratios[ma]<1&&signals[j-1]?.ratios[ma]>=1){stage=0;armed=false}
    if(stage&&s.rank>=rank){if(ma)armed=true;else stage=0}
   }
   if(!ms&&before===stage)return 0
   const w=Math.min(.5,Math.min(.5,.2/x.vol)*(x.trend?1:.5)+stage*step/100)
   return i===1||Math.abs(old/prior-w)>=.01?(cash+v)*w-v:0
  }
 }]))
 const results=run(input,1e6,years,1.2**years,Object.keys(groups),{dailyInterest:(1+apr/100)**(1/365)},ext)
 for(const x of results){
  const conf=plans[x.rule]||{step:0,rank:0,ma:0}
  const z={years,apr,delay,cost,...conf,start:x.case,end:p[end][0],annual:x.end**(1/years)-1,dd:x.mdd,loss:x.loss,hit:+(x.end>=1.2**years-1e-10&&x.mdd<=.30+1e-10),avgBTC:x.ex}
  if(apr===3&&delay===1&&conf.rank===90&&conf.ma===200&&conf.step<=2.5){
   const key=({1.25:'Ghalf',1.875:'G75',2.5:'G'})[conf.step]+years+x.case
   assert(Math.abs(prev.get(key)[8]-z.annual)<1e-9&&Math.abs(prev.get(key)[9]-z.dd)<1e-9);verified++
  }
  groups[x.rule].push(z)
  if(years===5&&delay===1)detail.push(z)
 }
 }
 for(const [key,a] of Object.entries(groups)){
  const hits=xs=>xs.reduce((s,x)=>s+x.hit,0)
  const worst=a.reduce((v,x)=>x.dd>v.dd?x:v)
  summary.push({years,apr,delay,cost,...(plans[key]||{step:0,rank:0,ma:0}),n:a.length,hits:hits(a),median:median(a.map(x=>x.annual)),worstDD:worst.dd,worstStart:worst.start,maxLoss:Math.max(...a.map(x=>x.loss)),over30:a.filter(x=>x.dd>.30).length,ex:median(a.map(x=>x.avgBTC)),early:hits(a.filter(x=>x.start<'2018-12')),late:hits(a.filter(x=>x.start>='2018-12')),first:hits(a.slice(0,1)),last:hits(a.slice(-1))})
 }
}
console.log(years,delay,cost,summary.length,verified)
for(const [file,a] of [['grid',summary],['five',detail]])fs.writeFileSync(file+'.csv',[Object.keys(a[0]),...a.map(x=>Object.values(x))].join('\n')+'\n')
}
