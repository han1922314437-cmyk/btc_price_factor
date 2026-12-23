/* Run: node study.cjs /path/to/btc-intelligence/frontend-v2 .  Node >= 22 */
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),crypto=require('crypto')
const root=path.resolve(process.argv[2]),out=process.argv[3]||'.',hash={}
const read=p=>{const text=fs.readFileSync(path.resolve(root,p),'utf8');hash[p]=crypto.createHash('sha256').update(text).digest('hex');return text}
const prices=JSON.parse(read('../public/research/replay.json')),b=JSON.parse(read('../public/data/local/series/bottom_history.json')),r=JSON.parse(read('../public/data/local/series/recovery.json'))
const day=86400000,iso=t=>new Date(t).toISOString().slice(0,10),idx=(t,start)=>(Date.parse(t)-Date.parse(start))/day
const base=read('../public/js/replay.js'),original=require(path.join(root,'../public/js/replay.js'))
// Instrument a memory-only copy to observe first-entry drawdown and time below principal. No order edits.
const code=base.replace('let exposure=0;', 'let below=0,longest=0,after=0,firstPrice=0,exposure=0;').replace('exposure+=value/nav;', 'if(first>=0){if(!firstPrice)firstPrice=p;after=Math.max(after,1-p/firstPrice);below=nav<1?below+1:0;longest=Math.max(below,longest)} exposure+=value/nav;').replace('out.push({ex:', 'out.push({longest,after,ex:')
const replay=Function('module',code+';return replayLab')({})
assert.equal(r.config.minimum,5);assert.equal(r.config.confirm,7)
const data=prices.filter(([d])=>d>=b.start&&d>=r.start&&idx(d,b.start)<b.data.length&&idx(d,r.start)<r.data.length)
data.forEach(([d,p,impact,,rv],i)=>{assert(p>0&&impact>=0&&rv>0);if(i)assert.equal(idx(d,data[i-1][0]),1)})
const B=new Set(b.events),D=new Set(r.events.filter(e=>!e.partial).map(e=>e.t)),P=new Set(r.pullback.events.filter(e=>!e.partial).map(e=>e.t))
const filled=new Set(Object.values(r.filled).flat())
const signals=data.map(([d])=>{
const i=idx(d,b.start),j=idx(d,r.start),f=b.data[i],v=r.data[j]
const yes=v[12].filter(x=>x===true).length
assert.equal(v[13],yes>=5?true:yes+v[12].filter(x=>x==null).length<5?false:null)
if(B.has(i))assert(f[1]>=50&&f[2]<.98&&f[3]<.8)
if(D.has(j)||P.has(j))assert(r.data.slice(j-6,j+1).every(x=>x[13]===true))
return {d,B:B.has(i),D:D.has(j),P:P.has(j),daily:f[4]===7,score:v[13],missing:f[4]<0||v[12].includes(null),filled:filled.has(d),revised:r.data.slice(j-6,j+1).some((_,k)=>filled.has(iso(Date.parse(d)+(k-6)*day)))}
})
const names={Swing:'原底仓＋趋势',B1:'一次买入',D12:'12月定投',D36:'36月定投',M20:'月调20%',M50:'月调50%',fixed:'固定加3个百分点',old:'旧联合加仓',new:'七天确认联合加仓',wait:'固定等30天再加仓',S1:'底部买入',S2:'深熊确认买入',S3:'底部30/达标30/确认40',S4:'回调确认买入',S5:'增强12月定投',S6:'事件加仓20/35/50/40',S7:'复苏后才加3个百分点',S8:'回调确认加3个百分点',early:'同底部单日确认',half:'底部仅加1.5个百分点',one:'固定加1个百分点',flat30:'月调30%',pullOnly:'仅回调确认20→40',deepOnly:'仅深熊确认20→50',botOnly:'仅底部20→35',cal:'每年首三个月40%其余20%'}
const all=Object.keys(names)
const output=(file,rows)=>fs.writeFileSync(path.join(out,file+'.csv'),'\ufeff'+[Object.keys(rows[0]),...rows.map(Object.values)].map(row=>row.map(x=>x==null?'':typeof x==='number'?Math.round(x*1e6)/1e6:x).join(',')).join('\n'))
const med=vs=>{const s=vs.slice().sort((x,y)=>x-y);return s.length?(s[s.length>>1]+s[(s.length-1)>>1])/2:null}
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null
const summary=[],detail=[],groups=[],tape=[]
for(const s of signals)if(s.B||s.D||s.P)tape.push({日期:s.d,底部:+s.B,深熊确认:+s.D,回调确认:+s.P,确认周含历史补录:+s.revised})
output('events',tape)
for(const years of [1,3,5])for(const [delay,cost,exclude] of [[1,1,false],[1,2,false],[7,1,false],[14,1,false],[1,1,true]]){
const ext={}
for(const mode of all.slice(6))ext[mode]=()=>{
 let bot=false,sign=false,deep=false,pull=false,rec=false,start=-1,used=0,boost=0,until=0,weight=.2
 return ({i,a,month,ms,old,prior,v,cash})=>{
 const s=i-delay>=a-1?signals[i-delay]:null
 const fire=s&&(!exclude||!s.revised)
 const bottom=s?.B,confirm=fire&&s.D,back=fire&&s.P
 const was=bot
 if(bottom||(mode==='old'&&s?.daily)){if(!bot)start=i;bot=true}
 if(was&&s?.score===true&&(!exclude||!s.filled))sign=true
 if(confirm)deep=true
 if(back)pull=true
 if(was&&((mode==='old'||mode==='early')?sign:mode==='wait'?i-start>=30:confirm))rec=true
 
 if(['S1','S2','S4'].includes(mode))return (mode==='S1'?bot:mode==='S2'?deep:pull)?cash:0
 if(mode==='S3'){
 const target=rec?1:bot?(sign?.6:.3):0
 const buy=Math.max(0,target-used);used=target;return Math.min(cash,buy)
 }
 if(mode==='S5'){
 if(!ms||month>=12)return 0
 const daily=signals[i-delay],m=daily?b.data[idx(daily.d,b.start)][3]:null
 const mult=bottom||daily?.daily?5:m!=null&&m<.8?3:m!=null&&m<1?2:1
 return Math.min(cash,mult/12)
 }
 if(['S6','pullOnly','deepOnly','botOnly','cal'].includes(mode)){
 const event=mode==='S6'? (confirm?.5:back?.4:bottom?.35:0) : mode==='pullOnly'&&back?.4:mode==='deepOnly'&&confirm?.5:mode==='botOnly'&&bottom?.35:0
 if(i>=until)weight=.2
 if(event){weight=event;until=i+90}
 if(mode==='cal')weight=Number(data[i][0].slice(5,7))<=3?.4:.2
 if(!ms&&!event&&i!==until)return 0
 return i===a||Math.abs(old/prior-weight)>=.01?(cash+v)*weight-v:0
 }
 const ratio=mode==='flat30'?0:mode==='one'?1/3:mode==='half'?+bot/2:mode==='fixed'?1:mode==='S7'?+rec:mode==='S8'?+pull:(+bot+ +rec)/2
 const event=boost!==ratio;boost=ratio
 const w=mode==='flat30'?.3:Math.min(.5,Math.min(.5,.2/data[i][4])*(data[i][5]?1:.5)+ratio*.03)
 if(!ms&&!event)return 0
 return i===a||Math.abs(old/prior-w)>=.01?(cash+v)*w-v:0
 }
}
const args=[data,100000,years,2,all,null,ext,cost]
const runs=replay(...args)
if(cost===1&&delay===1&&!exclude){
const check=original(...args)
runs.forEach((x,i)=>{assert.equal(x.end,check[i].end);assert.equal(x.mdd,check[i].mdd)})
}
const by=Object.fromEntries(all.map(n=>[n,runs.filter(x=>x.rule===n)]))
const ann=x=>100*(x.end**(1/years)-1)
for(const k of all){
 const list=by[k],pair=(ref,fn)=>list.map((x,i)=>fn(x,by[ref][i]))
 const deltas=ref=>pair(ref,(x,y)=>ann(x)-ann(y)),wins=ref=>100*avg(deltas(ref).map(d=>+(d>1e-8)))
 const delta=deltas('Swing'),active=delta.filter(d=>Math.abs(d)>1e-8)
 const col={年:years,成本:cost,延迟天:delay,过滤补录:+exclude,策略:k,名称:names[k],窗口:list.length}
 summary.push({...col,年化中位:med(list.map(ann)),回撤中位:med(list.map(x=>100*x.mdd)),最差回撤:100*Math.max(...list.map(x=>x.mdd)),最差本金损失:100*Math.max(...list.map(x=>x.loss)),平均仓位:avg(list.map(x=>x.ex*100)),未入场率:100*avg(list.map(x=>+(x.first<0))),亏损率:100*avg(list.map(x=>+(x.end<1-1e-9))),胜原策略:wins('Swing'),胜定投:wins('D12'),胜固定加仓:wins('fixed'),胜旧联合:wins('old'),胜20仓:wins('M20'),配对年化差中位:med(delta),配对年化差均值:avg(delta),差异窗口:active.length,差异窗口胜数:active.filter(d=>d>0).length,成本均值美元:avg(list.map(x=>x.fees)),最长低于本金天:Math.max(...list.map(x=>x.longest)),入场后BTC最差再跌:100*Math.max(...list.map(x=>x.after)),建仓均价中位:med(list.filter(x=>x.buys).map(x=>x.avg))})
 if(delay!==1||cost!==1||exclude)continue
 list.forEach((x,i)=>detail.push({年:years,策略:k,起点:x.case,终值美元:100000*x.end,年化:ann(x),回撤:100*x.mdd,平均仓位:100*x.ex,首次买入等待天:x.first,买入均价:x.avg||null,费用美元:x.fees,最长低于本金天:x.longest,相对原策略年化差:delta[i]}))
 for(const ref of ['Swing','fixed','old','wait','M20','D12','S7','early','one','half','flat30','pullOnly','cal']){
 const ds=deltas(ref)
 for(const era of ['全部','仅2018','仅2022','两轮','无底部','2023后']){
 const ix=list.flatMap((x,i)=>{
 const f=tape.filter(z=>z.底部&&z.日期>=iso(Date.parse(x.case)-day)&&Date.parse(z.日期)+day<Date.parse((+x.case.slice(0,4)+years)+x.case.slice(4)))
 const label=f.length===2?'两轮':f.length?'仅'+f[0].日期.slice(0,4):'无底部'
 return era==='全部'||era===label||era==='2023后'&&x.case>='2023-01-01'?[i]:[]
 })
 if(!ix.length)continue
 const a=ix.map(i=>ds[i])
 groups.push({年:years,策略:k,对照:ref,分组:era,样本:a.length,胜:a.filter(d=>d>1e-8).length,平:a.filter(d=>Math.abs(d)<=1e-8).length,年化差中位:med(a),年化差均值:avg(a),回撤差均值:avg(ix.map(i=>100*(list[i].mdd-by[ref][i].mdd))),最差年化差:Math.min(...a)})
 }
 }
}
}
output('summary',summary);output('windows',detail);output('pairs',groups)
fs.writeFileSync(path.join(out,'audit.json'),JSON.stringify({hash,names,start:data[0][0],end:data.at(-1)[0],missing:signals.filter(s=>s.missing).map(s=>s.d),filled:signals.filter(s=>s.filled).length,rows:detail.length},null,2))
