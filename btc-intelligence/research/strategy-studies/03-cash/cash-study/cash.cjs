// node cash.cjs /path/to/btc-intelligence/frontend-v2
const fs=require('node:fs')
let src=fs.readFileSync('baseline.cjs','utf8').split('const by=Object.fromEntries')[0]
src=src.replace("output('events',tape)","const totals=[],pairs=[]").replace('[[1,1,false],[1,2,false],[7,1,false],[14,1,false],[1,1,true]]','[[1,1,false],[1,2,false],[7,1,false],[14,1,false],[1,1,true]]')
src+=`
const interest=code.replace('if(scenario&&i>a)cash*=scenario.dailyInterest','if(i>a)cash+=Math.max(0,cash)*Math.expm1(Math.log1p(.03)/365)')
assert.notEqual(interest,code)
const calc=Function('module',interest+';return replayLab')({})
const plus=calc(...args)
const pure=calc(data,100000,years,2,['Cash'],null,{Cash:()=>()=>0},cost)
for(const v of pure){
 const end=(Number(v.case.slice(0,4))+years)+v.case.slice(4)
 assert(Math.abs(v.end-1.03**(idx(end,v.case)/365))<1e-10&&v.mdd===0)
}
const ann=x=>(x.end**(1/years)-1)*100
for(const k of all){
const rows=[]
runs.forEach((x,i)=>{
 if(x.rule!==k)return
 const y=plus[i]
 assert(x.case===y.case&&x.rule===y.rule)
 if(k==='B1')assert.equal(x.end,y.end)
 const p={年:years,策略:k,名称:names[k],起点:x.case,零息年化:ann(x),现金年化:ann(y),年化差:ann(y)-ann(x),零息回撤:x.mdd*100,现金回撤:y.mdd*100,零息终值:x.end*100000,现金终值:y.end*100000,终值差:(y.end-x.end)*100000,平均仓位:y.ex*100}
 rows.push(p)
 if(delay===1&&cost===1&&!exclude)pairs.push(p)
})
const col=key=>rows.map(x=>x[key])
totals.push({持有期:years,成本倍数:cost,信号延迟:delay,过滤补录:+exclude,策略:k,名称:names[k],窗口:rows.length,零息年化中位:med(col('零息年化')),现金年化中位:med(col('现金年化')),配对年化差中位:med(col('年化差')),配对终值差中位:med(col('终值差')),零息最差回撤:Math.max(...col('零息回撤')),现金最差回撤:Math.max(...col('现金回撤')),零息回撤中位:med(col('零息回撤')),现金回撤中位:med(col('现金回撤')),终值增加:rows.filter(x=>x.终值差>.0001).length,回撤降低:rows.filter(x=>x.现金回撤<x.零息回撤-1e-8).length,平均BTC仓位:avg(col('平均仓位')),现金方案期末亏损:rows.filter(x=>x.现金终值<99999.999).length})
}
}
output('summary',totals);output('windows',pairs)
fs.writeFileSync('inputs.json',JSON.stringify(hash,null,2))
`
Function('require',src)(require)
