import {readFileSync,writeFileSync} from 'node:fs'
import {defaults,prepare,screen,simulate} from './cash.mjs'
const data=['research/replay','data/local/series/bottom_history','data/local/series/recovery'].map(n=>JSON.parse(readFileSync(process.env.F+'/../public/'+n+'.json')))
const out=['上限,加仓各,分位,退出均线,五年达标,最差回撤%,年化中位%,连续回撤%']
for(const ma of [150,200,250]){
 const rows=prepare(data,{...defaults,ma})
 for(const cap of [40,50,60])for(const amt of [1.5,2.5,5])for(const pct of [85,90,95]){
 const r=screen(rows,{...defaults,cap,bottom:amt,recovery:amt,pct}).find(x=>x.plan===3)
 out.push([cap,amt,pct,ma,r.hits,r.dd*100,r.annual*100,simulate(rows,{...defaults,cap,bottom:amt,recovery:amt,pct},3,true).dd*100].join(','))
 }
}
writeFileSync('grid.csv','\ufeff'+out.join('\n'))
