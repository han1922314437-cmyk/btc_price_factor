import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const root=process.argv[3]||'/Users/winterhan/Desktop/btc_price_1214/btc-intelligence/frontend-v2/app/'
const {freeze}=await import(root+'strategy/snapshot.mjs'),{weeklyData,PRESSURE_FACTOR}=await import(root+'pressure.ts')
const {rules}=await import(root+'strategy/rules.mjs'),{replay,goalStats}=await import(root+'strategy/account.mjs'),{summarize,rank,median}=await import(root+'strategy/score.mjs')
const buf=fs.readFileSync(process.argv[2]), d=JSON.parse(buf),today='2026-12-22'
const r=freeze(d,today,weeklyData([...d.seed.points,...d.home],today).ratios)
for(const x of r)x.pressure=x.rp>0&&x.weekly>0&&x.p<=Math.min(PRESSURE_FACTOR*x.rp,x.p/x.weekly)
const starts=r.flatMap((x,i)=>i&&x.d.endsWith('-01')?[i]:[])
const labels=['上涨','上涨中回调','转弱','下跌','反弹','震荡']
function phase(i,flat){
 const x=r[i],ma=r[i-30]?.ma
 if(!(x.ma>0&&ma>0))return '不足'
 const slope=x.ma/ma-1
 if(flat>0&&Math.abs(slope)<=flat&&Math.abs(x.p/x.ma-1)<=.1)return '震荡'
 return labels[x.p>=x.ma?(slope>0?(x.p<=.9*Math.max(...r.slice(i-29,i+1).map(o=>o.p))?1:0):4):slope>0?2:3]
}
console.log(createHash('sha256').update(buf).digest('hex'),r.length,r.at(-1).d,phase(r.length-1,.02),rules.length,r.filter(x=>!x.ready).length)
const save=(name,rows)=>fs.writeFileSync(name+'.csv','\ufeff'+[Object.keys(rows[0]),...rows.map(Object.values)].map(row=>row.join(',')).join('\n'))
const out=[],detail=[],groups=[],stages=[]
function score(strats,idx,target,cap){
 const a=strats.map(({rule,ws})=>{
 const w=idx.map(i=>ws[i])
 return {...summarize(rule,w),...(target?goalStats(w):{})}
 })
 rank(a)
 if(target)a.sort((a,b)=>b.rate-a.rate||(a.typical??Infinity)-(b.typical??Infinity)||a.dd-b.dd||(b.score??-1)-(a.score??-1))
 else a.sort((a,b)=>(a.place??Infinity)-(b.place??Infinity))
 return a.filter(x=>(target||x.place)&&x.dd<=cap)
}
const pct=x=>x==null?'':+(x*100).toFixed(2)
function summary(arr){
 const x=arr.filter(t=>t.use),z=x.filter(t=>t.A!==t.B)
 const mean=(v,k)=>v.length?v.reduce((s,t)=>s+k(t),0)/v.length:null
 const met=k=>[pct(median(arr.map(t=>t[k].end-1))),pct(Math.max(...arr.map(t=>t[k].dd))),arr.filter(t=>t[k].dd>t.cap).length,arr.filter(t=>t[k].hit).length,median(arr.filter(t=>t[k].hit).map(t=>t[k].b-t[k].a))]
 return {总数:arr.length,分组可用:x.length,换策略:z.length,换后收益更高:z.filter(t=>t.b.end>t.a.end+1e-10).length,换后更低:z.filter(t=>t.b.end<t.a.end-1e-10).length,换后平均收益差pp:pct(mean(z,t=>t.b.end-t.a.end)),换后中位收益差pp:pct(median(z.map(t=>t.b.end-t.a.end))),换后平均回撤差pp:pct(mean(z,t=>t.b.dd-t.a.dd)),...Object.fromEntries(['a','b'].flatMap(k=>met(k).map((v,i)=>[k+['收益中位%','最深回撤幅度%','超限','达标','用时中位'][i],v])))}
}
for(const [apr,cost,monthsList,goals] of [[.03,1,[6,12,24,36,60],[0,.05,.2]],[0,1,[12],[0,.05]],[.03,2,[12],[0,.05]]]){
for(const m of monthsList)for(const target of goals){
 const ids=starts.slice(0,-m).map((_,i)=>i)
 const a=rules.map(rule=>{
 const rr={...rule,apr,target}
 const ws=ids.map(i=>{const {path,log,...w}=replay(r,rr,starts[i],starts[i+m],10000,0,cost);return w})
 return {rule:rr,ws}
 })
 const data={月:m,目标:target,利息:apr,成本倍数:cost}
 const standard=apr===.03&&cost===1
 const regimes=standard&&m===12&&!target?[[.02,12,.3],[0,12,.3],[.01,12,.3],[.03,12,.3],[.02,6,.3],[.02,18,.3],[.02,12,.25],[.02,12,.4]]:[[.02,12,.3]]
 for(const [flat,min,cap] of regimes){
 const spec={...data,震荡阈值:flat,最少同类:min,回撤限制:cap}
 const ph=ids.map(i=>phase(starts[i]-1,flat))
 const main=flat===.02&&min===12&&cap===.3
 if(main&&standard)for(const label of ['全部',...labels]){
 const sub=ids.filter(i=>label==='全部'||ph[i]===label)
 if(!sub.length)continue
 const best=score(a,sub,target,cap)[0]
 groups.push({...data,行情:label,窗口:sub.length,组内第一:best?.id,收益中位:pct(best&&median(best.windows.map(w=>w.end-1))),最深回撤:pct(best?.dd),达成率:pct(best?.rate)})
 }
 const obs=[]
 for(const i of ids){
 const train=ids.filter(k=>starts[k+m]<starts[i])
 if(train.length<12)continue
 const same=train.filter(k=>ph[k]===ph[i]&&ph[i]!=='不足')
 const A=score(a,train,target,cap)[0]?.id
 if(!A)continue
 const pick=same.length>=min?score(a,same,target,cap)[0]?.id:null
 const B=pick||A, get=id=>a.find(s=>s.rule.id===id).ws[i]
 const first=get(A),second=get(B)
 assert(train.every(k=>starts[k+m]<first.a))
 obs.push({i,A,B,a:first,b:second,use:!!pick,cap,phase:ph[i]})
 if(main&&standard)detail.push({...data,起点:first.start,行情:ph[i],已到期:train.length,同类:same.length,全市场:A,分行情:B,回退:!pick,A收益:pct(first.end-1),B收益:pct(second.end-1),A回撤:pct(first.dd),B回撤:pct(second.dd),A用时:first.b-first.a,B用时:second.b-second.a,A达标:first.hit,B达标:second.hit})
 }
 if(!obs.length){console.log('no test',m,target);continue}
 out.push({...spec,...summary(obs)})
 if(main&&standard){
 for(const label of labels){
 const arr=obs.filter(t=>t.phase===label)
 if(arr.length)stages.push({...data,行情:label,...summary(arr)})
 }
 }
 }
}
}
save('walk',out);save('records',detail);save('groups',groups);save('stages',stages)
