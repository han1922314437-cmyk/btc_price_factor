import {readFileSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {defaults,prepare,screen} from './cash.mjs'
const base=process.env.F+'/../public/'
const replay=createRequire(import.meta.url)(base+'js/replay.js')
const data=['research/replay','data/local/series/bottom_history','data/local/series/recovery'].map(n=>JSON.parse(readFileSync(base+n+'.json')))
const rules=[...readFileSync(base+'js/strategy.js','utf8').split('const families={')[1].split('}')[0].matchAll(/:'([^']+)'/g)].flatMap(m=>m[1].split(' '))
const input=data[0],months=input.flatMap(([d],i)=>d.endsWith('-01')?[i]:[])
const rows=prepare(data,defaults),csv=['现金年化%,持有年数,来源,策略,窗口,联合达标次数,年化中位%,最差回撤%,最大本金亏损%']
for(const apr of [3,0])for(const term of [5,3,1]){
 const joint=screen(rows,{...defaults,term,apr})
 const n=months.length-term*12,goal=1.2**term
 const all=[]
 for(let j=0;j<n;j++)all.push(...replay(input.slice(months[j]-1,months[j+term*12]+1),100000,term,goal,rules,{dailyInterest:1.0*(1+apr/100)**(1/365)}))
 const a=rules.map(label=>{
 const w=all.filter(x=>x.rule===label).sort((x,y)=>x.end-y.end)
 const annual=((w[n>>1].end+w[(n-1)>>1].end)/2)**(1/term)-1
 const dd=Math.max(...w.map(x=>x.mdd)),loss=Math.max(...w.map(x=>x.loss))
 return {label,n,annual,dd,loss,hits:w.filter(x=>x.end>=goal-1e-10&&x.mdd<=.30).length}
 }).sort((x,y)=>y.hits-x.hits)
 const swing=a.find(x=>x.label==='Swing'),j0=joint.find(x=>!x.plan)
 if(Math.abs(swing.annual-j0.annual)>1e-8||swing.hits!==j0.hits)throw Error('mismatch')
 for(const group of [a,joint])for(const r of group)csv.push([apr,term,group===a?'资产配置':'联合',r.label,n,r.hits,...[r.annual,r.dd,r.loss].map(x=>(x*100).toFixed(3))].join(','))
 console.log(apr,term,a.length,[...a.slice(0,2),...joint].map(x=>[x.label,x.hits,(100*x.annual).toFixed(2),(100*x.dd).toFixed(2)].join('/')).join(' '))
}
writeFileSync('compare.csv','\ufeff'+csv.join('\n'))
