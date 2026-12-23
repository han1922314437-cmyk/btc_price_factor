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
const rp=new Map(series('home_realized_price').points)
const cv=new Map(series('spot_cvd_history').points)
const lev=k=>new Map(local(k).map(x=>[x.observation_at.slice(0,10),x.value]))
const oi=lev('oi-market-cap-history'),liq=lev('leverage-daily')
const signals=rows.map((x,i)=>{
 const j=ix(x.d), z=r.data[j], id=p[i][0]
 assert.equal(b.start,r.start)
 const [price,loss,sopr,m]=b.data[j]
 const levels=[loss>=50,sopr!=null&&sopr<.98,m!=null&&m<.8].filter(Boolean).length
 assert.ok(rp.get(id)>0)
 const percentile=map=>{
 const samples=p.slice(Math.max(0,i-365),i).map(a=>map.get(a[0])).filter(Number.isFinite)
 return samples.length===365&&Number.isFinite(map.get(id))?samples.filter(y=>y<=map.get(id)).length/365:null
 }
 const orank=percentile(oi),lr=percentile(liq),flow=cv.get(id)-cv.get(p[i-30]?.[0])
 return {...x,levels,m:z[1],confirm:confirmed.has(j),rel:x.p/rp.get(id),
 valid:orank!=null&&lr!=null&&Number.isFinite(flow),risk:orank>=.9&&flow<0,
 flush:lr>=.9&&oi.get(id)<oi.get(p[i-7]?.[0])&&flow>0}
})
console.log('min',Math.min(...signals.map(x=>x.rel)), 'events',signals.filter(x=>x.bot||x.confirm).map(x=>x.d),'lev',signals.find(x=>x.valid)?.d,signals.filter(x=>x.valid).length)
const rules=fs.readFileSync(root+'/public/js/strategy.js','utf8').split('const families={')[1].split('}')[0].match(/:'[^']+'/g).flatMap(x=>x.slice(2,-1).split(' '))
assert.equal(rules.length,37)
const extra=['Boost','Immediate','D','D7','C','Cexit','G','Reserve','OnlyBottom','NoExit7','Flat5','Flat10','GnoRec','GnoExit','Gstrict','Ghalf','G75','Lev']
const months=p.flatMap(([d],i)=>d.endsWith('-01')?[i]:[])
const all=[],detail=[],summary=[], med=a=>{a.sort((a,b)=>a-b);return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2}
for(const [capital,apr,delay,cost] of [[1e6,3,1,1],[1e6,0,1,1],[1e5,3,1,1],[1e7,3,1,1],[1e6,3,3,1],[1e6,3,7,1],[1e6,3,1,2]]){
 const main=capital===1e6&&apr===3&&delay===1&&cost===1
 for(const years of [1,3,5]){
 const groups={}
 for(let t=0;t+12*years<months.length;t++){
  const start=months[t],end=months[t+12*years],input=p.slice(start-1,end+1).map(x=>[...x.slice(0,7),cost])
  const leverage=years===1&&signals.slice(start-1,end).every(x=>x.valid)
  const chosen=[...(main?rules:['Swing','Vol','M50']),...extra.filter(k=>k!=='Lev'||leverage)]
  const extensions=Object.fromEntries(extra.map(k=>[k,()=>{
   let stage=0,armed=false,reduced=false
   return ({i,ms,prior,old,cash,v})=>{
    const h=start+i-1,s=signals[h-delay],x=rows[h],oldStage=stage,last=reduced,wasArmed=armed
    if(s&&h-delay>=start-1){
     if(k==='Lev'){
      if(s.risk)reduced=true
      else reduced=false
     }else if((['C','Cexit','Reserve'].includes(k)||k.startsWith('G'))){
      if(!stage&&s.m>0&&s.m<1)stage=1
      if(s.levels>=2 && (k!=="Gstrict"||s.bot))stage=Math.max(2,stage)
      if(s.levels===3 && (k!=="Gstrict"||s.bot))stage=Math.max(3,stage)
      if(stage>0&&s.confirm&&k!=="GnoRec"&&(k!=="Gstrict"||stage>=3))stage=4
      if(k!=='C'&&k!=='GnoExit'&&stage&&s.rank>=90)armed=true
     }else if(!k.startsWith('Flat')){
      if(!stage&&s.bot)stage=1
      else if(stage===1&&k!=='OnlyBottom'&&(['D7','NoExit7'].includes(k)?s.confirm:s.count>=5))stage=2
      else if(stage===2&&s.rank>=90){
       if(k==='Immediate')stage=0
       if(['D','D7'].includes(k))armed=true
      }
     }
     if(wasArmed&&s.ratio>0&&s.ratio<1&&signals[h-delay-1]?.ratio>=1){
      stage=0;armed=false
     }
    }
    if(!ms&&stage===oldStage&&reduced===last)return 0
    const base=Math.min(.5,.2/x.vol)*(x.trend?1:.5)
    let w=Math.min(.5,base+.025*stage)
    if(k==='C'||k==='Cexit')w=.1*(1+stage)
    if(k.startsWith('G')||k==='Reserve')w=Math.min(k==='Reserve'?.4:.5,base+(k==='Ghalf'?.0125:k==='G75'?.01875:.025)*stage)
    if(k.startsWith('Flat'))w=Math.min(.5,base+Number(k.slice(4))/100)
    if(k==='Lev')w=base*(reduced?.5:1)
    return i===1||Math.abs(old/prior-w)>=.01?(cash+v)*w-v:0
   }
  }]))
  const out=run(input,capital,years,1.2**years,chosen,{dailyInterest:(1+apr/100)**(1/365)},extensions)
  if(main)for(const [idx,k] of ['Swing','Boost','Immediate','D'].entries()){
   const q=simulate(rows.slice(start-1,end+1),{...defaults,capital},idx,true)
   assert.ok(Math.abs(q.total/capital-out.find(x=>x.rule===k).end)<1e-8,k+input[1][0])
  }
  for(const x of out){
   const rec={capital,apr,delay,cost,years,rule:x.rule,start:x.case,end:p[end][0],annual:x.end**(1/years)-1,dd:x.mdd,loss:x.loss,hit:+(x.end>=1.2**years-1e-10&&x.mdd<=.30+1e-10),ex:x.ex}
   ;(groups[x.rule]??=[]).push(rec)
   if(main)detail.push(rec)
  }
 }
 for(const [rule,a] of Object.entries(groups)){
  const base=groups.Swing.slice(-a.length)
  const res={capital,apr,delay,cost,years,rule,n:a.length,hits:a.reduce((s,x)=>s+x.hit,0),median:med(a.map(x=>x.annual)),worstDD:Math.max(...a.map(x=>x.dd)),loss:Math.max(...a.map(x=>x.loss)),ex:med(a.map(x=>x.ex)),wins:a.filter((x,i)=>x.annual>base[i].annual+1e-9).length,loses:a.filter((x,i)=>x.annual<base[i].annual-1e-9).length}
  summary.push(res)
 }
 }
}
for(const [file,arr] of [['summary',summary],['windows',detail]])fs.writeFileSync(file+'.csv', [Object.keys(arr[0]),...arr.map(x=>Object.values(x))].join('\n')+'\n')
