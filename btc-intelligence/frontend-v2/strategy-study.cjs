// Run node strategy-study.cjs from frontend-v2 after python strategy_signals.py.
const fs=require('node:fs'), assert=require('node:assert/strict')
const replay=require('../public/js/replay.js')
const all=require('../public/research/replay.json')
const signals=require('./.daily/signals.json')
const old=fs.readFileSync('../public/js/strategy.js','utf8')
// Read the site's declarative strategy catalog, without loading UI handlers.
const registry=old.split(' const names=')[1].split(' const median=')[0]
const catalog=old.slice(old.indexOf(' const families='),old.indexOf(' const narrowCards='))
const {names,desc,rules}=require('node:vm').runInNewContext('const names='+registry+';const s={};'+catalog+';({names,desc,rules:all})')
assert.equal(rules.length,37)
all.slice(1).forEach(([d,p],i)=>{assert.equal(Date.parse(d)-Date.parse(all[i][0]),86400000);assert(p>0)})
const data=all.filter(([day])=>signals[day]?.[0]>0)
assert.deepEqual(data,all.slice(0,data.length))
const sig=data.map(([day])=>signals[day])
const extra={}
function add(key,name,description,init){
 names[key]=name;desc[key]=description;extra[key]=init
}
for(const pct of [1,2,20,30]){
 add('Q'+pct,pct+'% 季调','开户及每年 1、4、7、10 月初调至 '+pct+'% BTC，余款现金。',()=>({i,a,date,v,cash})=>
 i===a||/-(01|04|07|10)-01$/.test(date)?(v+cash)*pct/100-v:0)
}
add('Trend','200 日趋势','连续 7 日高于 200 日均线转满仓，连续 7 日未高于则清仓。窗口内开始计数。',()=>{
 let up=0,down=0
 return ({i,v,cash})=>{
  up=all[i][5]?up+1:0;down=all[i][5]?0:down+1
  return up>=7?cash:down>=7?-v:0
 }
})
add('Hybrid','半仓＋12 月定投','首日投入一半，另一半从当月起分 12 期投入。',()=>({ms,i,a,month,cash})=>ms&&month<12?Math.min(cash,(i===a?.5:0)+1/24):0)
add('Weighted','MVRV 动态定投','月初以本金 1/12 为基数，MVRV 在 0.8、1、1.5、2、3 分界处向上换档，依次买 4、3、2、1、0.5、0 倍，现金用完即停。',()=>({ms,i,cash})=>{
 const m=sig[i-1][0]
 return ms?Math.min(cash,[4,3,2,1,.5,0][[.8,1,1.5,2,3].filter(t=>m>=t).length]/12):0
})
add('Cheap','跌破成本分批买','MVRV < 1 的月初投入本金 1/6，最多 6 次。',()=>({ms,i,cash})=>ms&&sig[i-1][0]<1?Math.min(cash,1/6):0)
for(const mode of ['Bottom','Recover','Steps']){
 add(mode,{Bottom:'底部触发满仓',Recover:'复苏确认满仓',Steps:'估值＋底部＋复苏'}[mode],
 {Bottom:'窗口内首次三项同时满足后买入。',Recover:'窗口内底部条件出现后，后续首次明确满足至少 5/8 时买入。',Steps:'首次 MVRV < 1 投 20%，三项满足再投 30%，MVRV < 0.7 再投 20%，底部后复苏再投 30%。各档独立一次，可同日触发。'}[mode],()=>{
 let bottom=false,recovered=false,cheap=false,deep=false
 return ({i,cash})=>{
 const [m,f,state]=sig[i-1]
 let q=0
 if(bottom&&!recovered&&state===true){recovered=true;q+=mode==='Recover'?1:mode==='Steps'?.3:0}
 if(!bottom&&f===7){bottom=true;q+=mode==='Bottom'?1:mode==='Steps'?.3:0}
 if(mode==='Steps'&&!cheap&&m<1){cheap=true;q+=.2}
 if(mode==='Steps'&&!deep&&m<.7){deep=true;q+=.2}
 return Math.min(q,cash)
 }})
}
const median=a=>{const b=a.slice().sort((x,y)=>x-y);return (b[Math.floor(b.length/2)]+b[Math.floor((b.length-1)/2)])/2}
const priceKeys=[...rules,...Object.keys(extra).slice(0,6)]
for(const d of require('../research/DRAWDOWN_STRATEGY_REGISTRY.json').user_input.grid_for_page){
 for(const [index,label] of ['回撤减仓','条件定投','均线过滤','退出再入'].entries()){
  const key='R'+(index+1)+'_'+Math.round(d*100)
  priceKeys.push(key)
  add(key,label+' · '+Math.round(d*100)+'%',[
    '仓位 = max(0, 1 − 前日回撤 / 阈值)。',
    '前 36 个月，月初若前日回撤不超过阈值则投入本金 1/36。',
    '高于 200 日线且回撤小于阈值时满仓，否则退出。',
    '前日回撤达到阈值退出，恢复至一半阈值以内再入；每个窗口从可持仓状态开始。'
  ][index],()=>{
    let on=true
    return ({i,ms,month,v,old,prior,cash})=>{
      const [,,,dd,,trend]=all[i]
      if(index===1)return ms&&month<36&&dd<=d?Math.min(cash,1/36):0
      if(dd>=d)on=false
      else if(dd<=d/2)on=true
      const weight=index===0?Math.max(0,1-dd/d):index===2?Number(trend&&dd<d):Number(on)
      return Math.abs(weight-old/prior)<.01?0:(cash+v)*weight-v
    }
  })
 }
}
const result={names,desc,sets:{}}, raw=['scope,years,entry,rule,endUSD,CAGR,maxDrawdown,principalLoss,feesUSD,firstDay']
for(const [scope,input,keys] of [['price',all,priceKeys],['chain',data,[...rules,...Object.keys(extra)]]]){
 for(const y of [1,3,5]){
 const rows=replay(input,100000,y,2,keys,null,extra)
 const base=rows.filter(x=>x.rule==='D12')
 const table={}
 for(const key of keys){
 const runs=rows.filter(x=>x.rule===key)
 const growth=runs.map(r=>r.end**(1/y)-1)
 runs.forEach((r,i)=>{
 assert(r.end>0&&Number.isFinite(r.end)&&r.case===base[i].case)
 raw.push([scope,y,r.case,key,r.end*100000,growth[i],r.mdd,r.loss,r.fees,r.first].join(','))
 })
 const share=fn=>runs.filter(fn).length/runs.length
 table[key]=[median(growth),median(runs.map(x=>x.mdd)),Math.max(...runs.map(x=>x.mdd)),share((x,i)=>x.end>base[i].end),share(x=>x.end<1),share(x=>x.first<0),Math.max(...runs.map(x=>x.loss)),median(runs.map(x=>x.fees))].map(x=>+x.toFixed(6))
 }
 console.log(scope,y,base.length,Object.entries(table).sort((a,b)=>b[1][0]-a[1][0]).slice(0,2).map(([k,v])=>[k,v[0]]))
 result.sets[scope+y]={from:base[0].case,to:base.at(-1).case,count:base.length,table}
 }}
fs.writeFileSync('app/strategy/study.json',JSON.stringify(result))
fs.writeFileSync('.daily/windows.csv',raw.join('\n'))
