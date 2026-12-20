// From frontend-v2: node joint-study.mjs > joint-summary.csv
import {readFileSync} from 'node:fs'
import {align,compare} from './app/strategy/joint.mjs'
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)))
const data=align(read('../public/research/replay.json'),read('./app/strategy/joint.json'),null)
const median=a=>{a.sort((x,y)=>x-y);return (a[a.length>>1]+a[(a.length-1)>>1])/2}
console.log('cost,years,rule,N,medianCAGR,medianDD,worstDD,breachN,beatN,tieN,meanExposure,medianPairedChange,worstStart')
for (const cost of [1,2]) for(const years of [1,3,5]){
 for(const boost of [1,1.75,2,3,4,5,7.5,10,15,20]){
  const {results,count,runs}=compare(data,{capital:100000,years,boost,cost,limit:30})
  const base=runs.filter(r=>r.rule==='Swing')
  for (const v of results){
   const shared=['Swing','gate'].includes(v.key)
   if(shared&&boost!==1)continue
   const rows=runs.filter(r=>r.rule===v.key)
   const delta=rows.map((r,i)=>r.end**(1/years)-base[i].end**(1/years))
   console.log([cost,years,v.key+(shared?'':boost),count,v.annual,median(rows.map(r=>r.mdd)),v.worst,v.breaches,delta.filter(x=>x>1e-10).length,delta.filter(x=>Math.abs(x)<1e-10).length,v.exposure,median(delta),rows.find(r=>r.mdd===v.worst).case].join(','))
  }
 }
}
