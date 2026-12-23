import {createRequire} from 'node:module'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const root=process.argv[2]||'/Users/winterhan/Desktop/btc_price_1214/btc-intelligence'
const req=createRequire(root+'/public/index.js'),p=req('./research/replay.json')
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
const rules=fs.readFileSync(root+'/public/js/strategy.js','utf8').split('const families={')[1].split('}')[0].match(/:'[^']+'/g).flatMap(x=>x.slice(2,-1).split(' '))
assert.equal(rules.length,37)

const src=fs.readFileSync(root+'/public/js/replay.js','utf8')
  .replace('const path=[]','const path=[],daily=[]')
  .replace('if(ms)path.push','daily.push([nav,q,cost,v,peak]);if(ms)path.push')
  .replace('out.push({','out.push({daily,')
const {default:run}=await import('data:text/javascript;base64,'+Buffer.from(src+'\nexport default replayLab').toString('base64'))
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length
const detail=[],summary=[]
const plans=[[2.5,90,200],...[2.5,3.125,3.75,5].map(x=>[x,80,50])].map(([step,rank,ma])=>({step,rank,ma}))
const names=['G','G2-2.5','G2-3.125','G2-3.75','G2-5']
const ref=new Map(fs.readFileSync('five.csv','utf8').trim().split('\n').slice(1).map(s=>s.split(',')).filter(a=>a[1]==3).map(a=>[a.slice(4,8).join(),a]))
const orig=new Map(fs.readFileSync('windows.csv','utf8').trim().split('\n').slice(1).map(s=>s.split(',')).map(a=>[[a[5],a[4],a[6]].join(),a]))
let verified=0
for(const [years,apr,cost,delay] of [[5,3,1,1],[3,3,1,1],[1,3,1,1],[5,0,2,7]]){
const rf=(1+apr/100)**(1/365)-1
const groups={}
 for(let t=0;t+12*years<months.length;t++){
 const start=months[t],end=months[t+years*12]
 const input=p.slice(start-1,end+1).map(a=>[...a.slice(0,7),cost])
 const ext=Object.fromEntries(plans.map(({step,rank,ma},n)=>[names[n],()=>{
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

for(const k of ['Boost','Immediate','D']) ext[k]=()=>{
 let stage=0,armed=false
 return ({i,ms,old,prior,cash,v})=>{
   const h=start+i-1,j=h-delay,x=rows[h],s=signals[j],before=stage
   if(j>=start-1){
    if(!stage&&s.bot)stage=1
    else if(stage===1&&s.count>=5)stage=2
    else if(stage===2&&s.rank>=90){
      if(k==='Immediate')stage=0
      if(k==='D'){armed=true;stage=3}
    }else if(armed&&s.ratio>0&&s.ratio<1&&signals[j-1]?.ratio>=1){stage=0;armed=false}
   }
   if(!ms&&Math.min(before,2)===Math.min(stage,2))return 0
   const w=Math.min(.5,Math.min(.5,.2/x.vol)*(x.trend?1:.5)+Math.min(stage,2)*.025)
   return i===1||Math.abs(old/prior-w)>=.01?(cash+v)*w-v:0
 }
}
const dcaOrder=1/(end-start)
const dca=input.slice(1,-1).reduce((sum,[,price,impact])=>sum+dcaOrder*(1-cost*(.001+impact*Math.sqrt(1e6*dcaOrder)))/price,0)
for(const x of run(input,1e6,years,1.2**years,[...rules,...Object.keys(ext)],{dailyInterest:1+rf},ext)){
 const annual=x.end**(1/years)-1
 if(apr===3){
 const conf=plans[names.indexOf(x.rule)]
 const a=conf?ref.get([...Object.values(conf),x.case].join()):orig.get([x.rule,years,x.case].join())
 if(!conf||years===5){assert(Math.abs(a[conf?9:8]-annual)<1e-9&&Math.abs(a[conf?10:9]-x.mdd)<1e-9,x.rule+x.case);verified++}
 }
 let book=0,nav0=1,under=0,down=0,maxUnder=0,maxDown=0,firstBack=null,firstLoss=null
 const returns=[],sales=[]
 x.daily.forEach(([nav,q,fee,v,peak],i)=>{
 if(q>0)book+=q
 if(q<0){const basis=book*(-q/v);if(i<x.daily.length-1)sales.push((-q-fee)/basis-1);book-=basis}
 returns.push(nav/nav0-1-rf);nav0=nav
 if(nav<1&&firstLoss===null)firstLoss=i
 if(nav>=1&&firstLoss!==null&&firstBack===null)firstBack=i-firstLoss
 under=nav<1?under+1:0;down=nav<peak?down+1:0
 maxUnder=Math.max(maxUnder,under);maxDown=Math.max(maxDown,down)
 })
 const mu=avg(returns),win=sales.filter(v=>v>0),lose=sales.filter(v=>v<0)
 const low=x.daily.findIndex(([v,,,,peak])=>1-v/peak===x.mdd)
 const recover=x.mdd>0?x.daily.findIndex(([v],i)=>i>low&&v>=x.daily[low][4]):-1
 const rec={years,apr,cost,delay,rule:x.rule,start:x.case,daysAfterLow:recover>=0?recover-low:null,unrecovered:+(x.mdd>0&&recover<0),annual,dd:x.mdd,loss:x.loss,hit:+(x.end>=1.2**years-1e-10&&x.mdd<=.30+1e-10),
 sharpe:x.buys?mu*Math.sqrt(365)/Math.sqrt(returns.reduce((s,v)=>s+(v-mu)**2,0)/(returns.length-1)):null,
 sortino:x.buys?mu*Math.sqrt(365)/Math.sqrt(avg(returns.map(v=>Math.min(v,0)**2))):null,
 calmar:x.mdd>0?annual/x.mdd:null,sales:sales.length,win:sales.length?win.length/sales.length:null,payoff:win.length&&lose.length?avg(win)/-avg(lose):null,
 buy:x.buys?x.avg:null,vsDCA:x.buys?x.avg*dca-1:null,ex:x.ex,fees:x.fees,firstBack,maxUnder,maxDown,belowEnd:+(under>0),offPeakEnd:+(down>0),notBought:+(!x.buys)}
 detail.push(rec);(groups[x.rule]??=[]).push(rec)
}
}
for(const [rule,a] of Object.entries(groups)){
 const z={years,apr,cost,delay,rule,n:a.length}
 for(const k of Object.keys(a[0]).slice(6)){
 const v=a.map(x=>x[k]).filter(Number.isFinite)
 z[k]=!v.length?null:['dd','loss'].includes(k)?Math.max(...v):['unrecovered','hit','belowEnd','offPeakEnd','notBought'].includes(k)?v.reduce((u,w)=>u+w,0):median(v)
 if(['firstBack','win','payoff','vsDCA'].includes(k))z[k+'N']=v.length
 }
 z.worstUnder=Math.max(...a.map(x=>x.maxUnder));z.worstDown=Math.max(...a.map(x=>x.maxDown))
 z.early=a.filter(x=>x.start<'2018-12'&&x.hit).length;z.late=z.hit-z.early
 summary.push(z)
}
}
console.log(verified,detail.length)
for(const [k,a]of [['eight',summary],['eight-windows',detail]])fs.writeFileSync(k+'.csv',[Object.keys(a[0]),...a.map(v=>Object.values(v))].join('\n')+'\n')
