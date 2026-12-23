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
const summary=[],detail=[],years=5,apr=3,delay=1,cost=1
const plans=[[0,0,0],[2.5,90,200],...[2.5,3.125,3.75,5].map(x=>[x,80,50])].map(([step,rank,ma])=>({step,rank,ma}))
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length
const ref=new Map(fs.readFileSync('five.csv','utf8').trim().split('\n').slice(1).map(s=>s.split(',')).filter(a=>a[1]==3).map(a=>[a.slice(4,8).join(),a]))
 for(let t=0;t+12*years<months.length;t++){
 const start=months[t],end=months[t+years*12]
 const input=p.slice(start-1,end+1).map(a=>[...a.slice(0,7),cost])
 const ext=Object.fromEntries(plans.map(({step,rank,ma},n)=>[n,()=>{
  let stage=0,armed=false
  return ({i,ms,old,prior,cash,v})=>{
   const h=start+i-1,j=h-delay,x=rows[h],s=signals[j],before=stage
   if(step&&j>=start-1){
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
 for(const [n,conf] of plans.entries()){
 const order=ext[n](),rf=1.03**(1/365)-1,returns=[],sales=[]
 let cash=1,u=0,nav=1,peak=1,dd=0,book=0,spent=0,bought=0,ex=0,inv=0
 for(let i=1;i<input.length;i++){
 const [date,price,impact]=input[i],old=u*input[i-1][1],prior=cash+old,v=u*price
 if(i>1)cash*=1+rf
 const q=i===input.length-1?-v:order({i,ms:date.endsWith('-01'),old,prior,cash,v})
 const fee=Math.abs(q)*(.001+impact*Math.sqrt(Math.abs(q)*1e6))
 if(q>0){book+=q;spent+=q;bought+=(q-fee)/price}
 if(q<0){
 const basis=book*(-q/v)
 if(i<input.length-1)sales.push((-q-fee)/basis-1)
 book-=basis
 }
 u=q===-v?0:u+(q-(q>0?fee:0))/price
 cash-=q+(q<0?fee:0)
 const next=cash+u*price
 returns.push(next/nav-1-rf)
 nav=next;peak=Math.max(peak,nav);dd=Math.max(dd,1-nav/peak)
 if(i<input.length-1){ex+=u*price/nav;inv+=1/price}
 }
 const annual=nav**.2-1,mean=avg(returns),wins=sales.filter(x=>x>0),loss=sales.filter(x=>x<0)
 const startDay=input[1][0],prev=ref.get([...Object.values(conf),startDay].join())
 assert(Math.abs(prev[9]-annual)<1e-9&&Math.abs(prev[10]-dd)<1e-9)
 const span=input.length-2
 const z={...conf,start:startDay,annual,dd,sharpe:mean*Math.sqrt(365)/Math.sqrt(returns.reduce((a,x)=>a+(x-mean)**2,0)/(returns.length-1)),sortino:mean*Math.sqrt(365)/Math.sqrt(avg(returns.map(x=>Math.min(0,x)**2))),calmar:annual/dd,sales:sales.length,win:wins.length/sales.length,payoff:loss.length&&wins.length?avg(wins)/-avg(loss):null,buyUSD:spent/bought,vsDaily:spent/bought*inv/span-1,ex:ex/span}
 detail.push(z)
 }
}
for(const conf of plans){
 const a=detail.filter(x=>x.step===conf.step&&x.rank===conf.rank)
 const row={...conf}
 for(const k of Object.keys(a[0]).slice(4))row[k]=k==='dd'?Math.max(...a.map(x=>x.dd)):median(a.map(x=>x[k]).filter(Number.isFinite))
 row.validPayoff=a.filter(x=>x.payoff!=null).length
 summary.push(row)
}
for(const [file,a] of [['quality',summary],['quality-windows',detail]])fs.writeFileSync(file+'.csv',[Object.keys(a[0]),...a.map(x=>Object.values(x))].join('\n')+'\n')
