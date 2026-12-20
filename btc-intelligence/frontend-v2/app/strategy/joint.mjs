import replay from '../../../public/js/replay.js'
export function align(prices,snapshot,live){
 const bytes=live?'':atob(snapshot.codes),data=[],s=[]
 let missing=0
 function read(src,d){return src.data[(Date.parse(d)-Date.parse(src.start))/86400000]}
 for(const row of prices){
  const d=row[0]
  let state
  if(live){
   const b=read(live.bottom,d),r=read(live.recovery,d)
   if(!b||!r)continue
   state=[b[3],b[4],r[13]]
  }else{
   const code=bytes.charCodeAt((Date.parse(d)-Date.parse(snapshot.start))/86400000)
   if(!Number.isFinite(code))continue
   state=[[1,.9,.6][code&3],code&4?7:code&8?-1:0,code&16?true:code&32?null:false]
  }
  if(!(row[1]>0&&row[2]>=0&&row[4]>0)||data.length&&Date.parse(d)-Date.parse(data.at(-1)[0])!==86400000)throw Error('回放日期或价格异常')
  if(state[0]==null||state[1]<0||state[2]==null)missing++
  data.push(row);s.push(state)
 }
 if(data.length<2)throw Error('缺少共同回测数据')
 return {data,s,missing}
}
export function compare({data,s},{capital,years,cost,boost,limit}){
const med=a=>{a.sort((x,y)=>x-y);return (a[a.length>>1]+a[(a.length-1)>>1])/2}
function build(mode,boost){return ()=>{
 let bottom=false,rec=false,cheap=false,deep=false
 return ({i,a,ms,old,prior,v,cash})=>{
 const [m,f,state]=s[i-1]
 const before=+bottom+ +rec,was=rec;const last=+cheap*2+ +bottom*3+ +deep*2+ +rec*3
 if(bottom&&state===true)rec=true
 if(f===7)bottom=true
 if(m!=null&&m<1)cheap=true
 if(m!=null&&m<.7)deep=true
 const stage=+cheap*2+ +bottom*3+ +deep*2+ +rec*3
 const ratio=({fixed:1,steps:stage/10,dual:(+bottom+ +rec)/2,recovery:+rec,gate:stage/10})[mode]
 const base=Math.min(.5,.2/data[i][4])*(data[i][5]?1:.5)
 const w=mode==='gate'?base*ratio:Math.min(.5,base+ratio*boost/100)
 const event=mode==='steps'||mode==='gate'?stage!==last:mode==='dual'?before!==+bottom+ +rec:mode==='recovery'?was!==rec:false
 if(!ms&&(!event||(boost===0&&mode!=='gate')))return 0
 return i===a||Math.abs(old/prior-w)>=.01?(cash+v)*w-v:0
}}}
 if(!(capital>=100&&capital<=1e8&&boost>=0&&boost<=30&&limit>0&&limit<=100&&[1,3,5].includes(years)&&[1,2].includes(cost)))throw Error('请检查参数范围')
 const modes=['Swing','dual','steps','recovery','fixed','gate']
 const ext=Object.fromEntries(modes.slice(1).map(k=>[k,build(k,boost)]))
 const runs=replay(data,capital,years,2,modes,null,ext,cost)
 if(!runs.length)throw Error('没有完整窗口')
 const base=runs.filter(x=>x.rule==='Swing')
 const results=modes.map(k=>{
  const rows=runs.filter(x=>x.rule===k)
  const growth=rows.map(r=>r.end**(1/years)-1)
  const dd=rows.map(r=>r.mdd)
  if(!growth.every(Number.isFinite))throw Error('计算异常，请检查输入')
  return {key:k,annual:med(growth),worst:Math.max(...dd),exposure:rows.reduce((n,x)=>n+x.ex,0)/rows.length,breaches:dd.filter(d=>d*100>limit).length,wins:rows.filter((x,i)=>x.end>base[i].end+1e-10).length}
 })
 return {results,count:base.length,last:base.at(-1).case,runs}
}
