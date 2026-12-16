(() => {
 const root=document.querySelector('#strategy')
 const names={M20:'固定 20% 月调',Swing:'底仓＋趋势仓',M50:'固定 50% 月调',Vol:'动态波动率'}
 const colors={M20:'#2563eb',Swing:'#8054cd',M50:'#c47922',Vol:'#138578'}
 const desc={M20:'月初恢复至 20% BTC，余款留作现金。',M50:'月初恢复至 50% BTC，承受更高的价格波动。',Vol:'以 20% 除以前日 30 天年化波动率，最高配置 50%。',Swing:'按动态波动率预算保留一半底仓，前收盘高于 200 日均线时启用另一半。平稳上涨后突然暴跌可能突破风险上限。'}
 const keys=Object.keys(names), pct=n=>(100*n).toFixed(2)+'%', money=x=>Math.round(x).toLocaleString('en-US')
 const median=a=>{a.sort((x,y)=>x-y);return (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2}
 const s={cap:1000000,years:5,purpose:'收益风险平衡',unit:'净利润',profit:500000,rate:8.45,budget:30,mode:'峰值回撤',pick:'Swing',date:'2020-01-01',metric:'资产净值',scene:'先涨再跌',drop:85,cost:5,interest:0}
 let data,view,loading
 const active=new Set(['B1','W30','D12','M20'])
 const families={
  '一次性买入':'B1 W10 W20 W30 W40 W50 W60 W70',
  '定投与加仓':'D3 D6 D12 D24 D36 Equal Grow Base Market Market5 Loss Loss10 Mix',
  '持仓管理':'M10 M20 M30 M40 M50 M60 M70 M80 M90 Q1-50 S12-M20 Vol Swing',
  '止盈与再入场':'Exit Dip Cross'
 }
 const all=Object.values(families).join(' ').split(' ')
 const groups=['全部策略',...Object.keys(families)]
 Object.assign(s,{group:groups[0],study:'固定持有期限'})
 Object.assign(names,{B1:'立即满仓',Equal:'每跌 10 点等额加仓',Grow:'回撤递增加仓',Base:'30% 底仓＋深跌阶梯',Market:'底仓＋每跌 10 点',Market5:'底仓＋每跌 5 点',Loss:'本金每亏 5% 加仓',Loss10:'本金每亏 10% 加仓',Mix:'底仓＋定投＋回撤','Q1-50':'固定 50% 季调','S12-M20':'亏损加仓 → 20% 月调',Exit:'止盈后退出',Dip:'卖价再跌 20% 买回',Cross:'上穿 50 日线买回'})
 const ladder='底仓 30%，五次追加本金的 10%、10%、15%、15%、20%。'
 Object.assign(desc,{B1:'开户日一次投入全部本金。',Equal:'回撤 10% 至 90%，每增加 10 个百分点投入本金的 10%，保留 10% 现金。',Grow:'回撤 10% 至 80% 依次投入 5%、5%、10%、10%、15%、15%、20%、20%。',Base:'先买 30%，回撤 20% 至 70% 每 10 个百分点加 10%、10%、10%、10%、15%、15%。',Mix:'30% 底仓，30% 分 12 月投入，回撤 20% 至 70% 每档另买 5%，保留 10%。','S12-M20':ladder+'按本金亏损每 5 个百分点触发，一年后转为 20% 月调。','Q1-50':'每年 1、4、7、10 月初检查 50% 目标仓位。'})
 all.forEach((k,i)=>{
  colors[k]??='hsl('+((i*137+207)%360)+' 58% 39%)'
  if(/^W/.test(k)){names[k]='回撤 '+k.slice(1)+'% 满仓';desc[k]='首次达到指定历史回撤后一次买入，未触发则保留现金。'}
  if(/^D[0-9]/.test(k)){names[k]=k.slice(1)+' 个月定投';desc[k]='从开户月起每月投入本金的 1/'+k.slice(1)+'，到期停止。'}
  if(/^M[0-9]/.test(k)){names[k]='固定 '+k.slice(1)+'% 月调';desc[k]='月初检查 BTC 仓位，偏离目标至少 1 个百分点才调整。'}
  if(!desc[k])desc[k]=['Exit','Dip','Cross'].includes(k)?'初始买入 50%，涨幅达到 50% 后从高点跌 20% 清仓。'+({Exit:'此后保持现金。',Dip:'从卖价再跌 20% 后用净卖款回补一次。',Cross:'重新上穿 50 日均线时用净卖款回补一次。'})[k]:ladder+'按'+names[k]+'触发。'
 })
 let cache,cacheKey,expanded=false
 const groupButtons=()=>'<div class="row groups">'+groups.map(g=>`<button data-group="${g}" aria-pressed="${g===s.group}">${g}</button>`).join('')+'</div>'
 const visible=()=>families[s.group]?.split(' ')||all
 const select=(id,label,values,suffix='')=>`<label>${label}<select data-field="${id}">${values.map(x=>`<option value="${x}" ${x===s[id]?'selected':''}>${id==='cap'?money(x):x}${suffix}</option>`).join('')}</select></label>`
 const box=(title,body)=>`<section class="dd-card"><h3>${title}</h3>${body}</section>`
 const table=(head,rows)=>`<div class="lab-scroll"><table><thead><tr>${head.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>'<tr>'+r.map((x,i)=>i?`<td>${x}</td>`:`<th>${x}</th>`).join('')+'</tr>').join('')}</tbody></table></div>`
 const cap=()=>select('cap','本金',[100000,500000,1000000])
 const budget=()=>`<label>风险上限　<b>${s.budget}%</b><input aria-label="风险上限" type="range" min="5" max="90" step="5" value="${s.budget}" data-field="budget"></label>`
 const limits=()=>select('mode','风险口径',['峰值回撤','本金亏损'])+budget()
 const note='Coinbase BTC-USD · 截至 2026-12-13 · 零息现金 · 单边 0.1% 加模拟冲击 · 日收盘计算风险'
 const methods=list=>'<p>市场回撤按前日收盘相对样本内历史最高收盘计算。每档只触发一次，跨档合并。点指百分点。信号次收盘成交，到期清仓。</p>'+list.map(k=>`<details><summary style="color:${colors[k]}">${names[k]}</summary>${desc[k]}</details>`).join('')
 function render(){
  if(!data)return
  const five=s.years===5
  const risk=s.mode==='峰值回撤'?'mdd':'loss'
  const annual=s.unit==='年化收益（%）'
  const goal=annual?(1+s.rate/100)**s.years:1+s.profit/s.cap
  if(view==='stress')return stress(risk)
  if(view==='archive')return archive()
  const signature=[s.cap,s.years,goal].join('/')
  if(signature!==cacheKey){
   cache=replayLab(data.inputs,s.cap,s.years,goal,all)
   cacheKey=signature
  }
  const rows=cache, first=s.study==='固定盈利目标'
  const preferences=['收益风险平衡','本金安全优先',...(first?['资金效率优先']:['收益最大化','积累更多 BTC'])]
  if(!preferences.includes(s.purpose))s.purpose=preferences[0]
  const params=`<div class="row inputs">${cap()}${select('years',first?'最长等待期限':'持有期限',[1,2,3,5,8],' 年')}${select('purpose','投资偏好',preferences)}${select('unit','目标口径',['净利润','年化收益（%）'])}
  <label>${s.unit}<input type="number" min="0" max="${annual?10000:100000000}" step="any" data-field="${annual?'rate':'profit'}" value="${annual?s.rate:s.profit}"></label>${limits()}</div>`
  const stats=visible().map(k=>{
    const a=rows.filter(r=>r.rule===k),worst=Math.max(...a.map(r=>r[risk]))
    const touched=a.filter(r=>r.hit), bought=a.filter(r=>r.first>=0)
    const earned=r=>first?!!r.hit:r.end>=goal-1e-10
    const within=r=>(first&&r.hit?r.hit:r)[risk]<=s.budget/100
    const principal=Math.max(...a.map(r=>(first&&r.hit?r.hit:r).loss))
    const days=touched.length?median(touched.map(r=>r.hit.days)):Infinity
    return {k,n:a.length,principal,days,worst,touched,bought,a,profitHits:a.filter(earned).length,riskHits:a.filter(within).length,med:median(a.map(r=>r.end)),btc:median(a.map(r=>r.btc)),fees:median(a.map(r=>r.fees)),hit:a.filter(r=>earned(r)&&within(r)).length}
  })
  const [caption,compare]={
   '收益风险平衡':['联合达标率从高到低',(a,b)=>b.hit-a.hit],
   '本金安全优先':['最大本金亏损从低到高',(a,b)=>a.principal-b.principal],
   '收益最大化':['净利润中位数从高到低',(a,b)=>b.med-a.med],
   '积累更多 BTC':['清仓前持币中位数从高到低',(a,b)=>b.btc-a.btc],
   '资金效率优先':['先看目标触达率，同率时用时短的在前',(a,b)=>b.profitHits-a.profitHits||a.days-b.days]
  }[s.purpose]
  stats.sort((a,b)=>compare(a,b)||b.hit-a.hit)
  if(view==='goals'){
   const shown=expanded?stats:stats.slice(0,8)
   root.innerHTML=box('历史情景 · 公开回测',select('study','评估方式',['固定持有期限','固定盈利目标'])+params+`<p>目标资产 <b>${money(goal*s.cap)} U</b>　净赚 ${money((goal-1)*s.cap)} U　所需年化 <b>${((goal**(1/s.years)-1)*100).toFixed(2)}%</b></p>`)+
   groupButtons()+`<p>${first?'从开户日起按每日扣费后可清仓金额判断，风险统计至首次触达，未触达计至期末。年化目标先按所选期限折算为固定金额。':'按期末净利润及全期风险统计。'}　${stats.length} 种策略 · ${caption}</p><h3>历史配置 · ${stats[0].n} 个重叠月初窗口</h3>
   <div class="cards">${shown.map(({k,n,principal,days,hit,med,worst,btc,fees,profitHits,riskHits,touched,bought,a})=>{
    const pair=(label,value,cls='')=>`<span class="pair">${label}<b class="${cls}">${value}</b></span>`
    const sign=med>1?'+':''
    const excess=n-riskHits
    const headline={
     '本金安全优先':['最大本金亏损',pct(principal)],
     '收益最大化':['净利润中位数',sign+money((med-1)*s.cap)],
     '积累更多 BTC':['清仓前持币中位数',btc.toFixed(2)+' BTC'],
     '资金效率优先':['触达率 · 用时中位数',pct(profitHits/n)+' · '+(isFinite(days)?days+' 天':'未触达')]
    }[s.purpose]
    return `<button type="button" class="pick" data-pick="${k}" style="--tone:${colors[k]}">
     <b class="pick-name">${names[k]}</b>
     ${headline?`<small>${headline[0]}</small><strong>${headline[1]}</strong>`:''}
     <small>${first?'首次触达且风险合规':'历史联合达标率'}</small>${headline?` <b>${pct(hit/n)}</b>`:`<strong>${pct(hit/n)}</strong>`}
     <span class="hit-track"><span style="width:${pct(hit/n)}"></span></span>
     <small>${n} 个窗口中有 ${hit} 个同时达标</small>
     <span class="pick-group">
      ${pair(first?'目标触达率':'盈利达标率',pct(profitHits/n))}
      ${pair('风险达标率',pct(riskHits/n))}
     </span>
     ${first?`<span class="pick-group">
      ${pair('未触达',pct(1-touched.length/n)+' · '+(n-touched.length)+' 次')}
      ${pair('最快触达',touched.length?Math.min(...touched.map(r=>r.hit.days))+' 天':'—')}
      ${s.purpose==='资金效率优先'?'':pair('触达天数中位数',isFinite(days)?days+' 天':'—')}
      ${pair('触达前最深本金亏损',touched.length?pct(Math.max(...touched.map(r=>r.hit.loss))):'—')}
      ${[1,3,5,8].filter(y=>y<=s.years).map(y=>pair(y+' 年内触达',pct(touched.filter(r=>r.hit.months<=12*y).length/n))).join('')}
     </span>`: `     <span class="pick-group">
      ${pair('初始本金',money(s.cap))}
      ${pair('期末资产中位数',money(med*s.cap))}
      ${s.purpose==='收益最大化'?'':pair('净利润中位数',sign+money((med-1)*s.cap))}
      ${pair('累计收益率中位数',sign+pct(med-1))}
      ${s.purpose==='积累更多 BTC'&&!families['定投与加仓'].split(' ').includes(k)?pair('买入成本价中位数',bought.length?money(median(bought.map(r=>r.avg))):'—'):''}

     </span>
     <span class="pick-group">
      ${pair(risk==='mdd'?'历史最深回撤':'最大本金亏损',pct(worst),excess?'bad':'')}
     </span>`}
     ${pair('风险上限 '+s.budget+'%',excess?excess+' 次超限':'从未超限',excess?'bad':'')}
     <span class="pick-group">
     ${k.startsWith('W')?pair('买入触发率',pct(bought.length/n))+pair('未买入',n-bought.length+' 次')+pair('首日买入',bought.filter(r=>!r.first).length+' 次')+pair('非首日等待中位数',bought.some(r=>r.first>0)?median(bought.filter(r=>r.first>0).map(r=>r.first))+' 天':'—'):''}
     ${families['定投与加仓'].split(' ').includes(k)?pair('投入中位数',pct(median(a.map(r=>r.spent))))+pair('买入次数中位数',median(a.map(r=>r.buys)))+pair('成本价中位数',bought.length?money(median(bought.map(r=>r.avg))):'—')+pair('剩余现金中位数',money(Math.max(0,1-median(a.map(r=>r.spent)))*s.cap)):''}
     ${['Exit','Dip','Cross'].includes(k)?pair('退出窗口',a.filter(r=>r.sold).length)+pair('回补窗口',a.filter(r=>r.buys>1).length)+pair('空仓天数中位数',median(a.map(r=>r.empty))):''}
     <small>${desc[k]}</small></span>
     <span class="pick-link">查看策略详情 →</span>
    </button>`
   }).join('')}</div>
   ${stats.length>8?`<button data-expand>${expanded?'收起':'查看全部 '+stats.length+' 种策略'}</button>`:''}
   <p>等待和触达时间仅统计已发生的窗口。建仓与交易统计使用原策略全期路径。点击卡片与立即满仓对比。</p><p>${note}。历史占比不代表未来概率。${five?'五年期按期限间隔仅 2 个样本。':''}</p>`+
   (first?'':scatter(shown))+box('策略规则',methods(visible()))
  } else if(view==='risk'){
   const dates=rows.filter(r=>r.rule==='M20').map(r=>r.case)
   if(!dates.includes(s.date))s.date=dates.at(-1)
   root.innerHTML=box('同一起点 · 策略路径',`<div class="row">${cap()}${select('years','持有期限',[1,2,3,5,8],' 年')}${select('date','入场日',dates)}${select('metric','指标',['资产净值','累计收益','持币数量','BTC 仓位'])}</div><p>${note}</p>${groupButtons()}<div class="row">${[...new Set([...active,...visible()])].map(k=>`<button data-toggle="${k}" aria-pressed="${active.has(k)}" style="color:${colors[k]}">${active.has(k)?'●':'○'} ${names[k]}</button>`).join('')}</div><div id="paths"></div>`)+box('执行规则',methods([...active]))+findings()
   chart(rows.filter(r=>r.case===s.date&&active.has(r.rule)))
  } else if(view==='stress')stress(risk)
  else archive()
 }
 function scatter(a){
  const rate=r=>r.med**(1/s.years)-1
  // Keep zero visible and leave room for the radius of the outermost bubble.
  const returns=a.map(r=>100*rate(r))
  const step=[2,5,10,15,20,25,50,100].find(v=>v*7>=Math.max(0,...returns)-Math.min(0,...returns))||200
  const lo=Math.min(0,Math.floor(Math.min(...returns)/step)*step)
  const hi=Math.max(step,Math.ceil(Math.max(...returns)/step+.45)*step)
  const right=Math.min(100,Math.ceil(Math.max(s.budget,...a.map(r=>100*r.worst+3))/10)*10)
  const x=v=>74+638*v*100/right,y=v=>266-222*(v*100-lo)/(hi-lo)
  const ticks=(start,end,by)=>Array.from({length:1+(end-start)/by},(_,i)=>start+i*by)
  const limit=x(s.budget/100)
  return box('收益与风险分布',`<small>气泡越大，历史联合达标率越高。点击气泡查看策略路径。</small><div class="lab-scroll"><div class="plot"><svg viewBox="0 0 740 324" font-size="12" fill="#51647c" aria-label="横轴为最大${s.mode}，纵轴为年化收益率中位数">
  ${ticks(0,right,10).map(t=>`<path d="M${x(t/100)} 44V266" stroke="#edf1f6"/><text x="${x(t/100)}" y="286" text-anchor="middle">${t}%</text>`).join('')}
  ${ticks(lo,hi,step).map(t=>`<path d="M74 ${y(t/100)}H712" stroke="${t===0?'#aebdce':'#e2e8f0'}"/><text x="64" y="${y(t/100)+4}" text-anchor="end">${t}%</text>`).join('')}
  <path d="M74 44V266H712" stroke="#aebdce" fill="none"/>
  <text transform="translate(16 155) rotate(-90)" text-anchor="middle" font-weight="600">年化收益率中位数</text>
  <text x="393" y="314" text-anchor="middle" font-weight="600">最大${s.mode}</text>
  <path d="M${limit} 33V266" stroke="#bc642b" stroke-dasharray="5 4" stroke-width="1.4"/>
  <text x="${Math.min(678,limit)}" y="22" text-anchor="middle" fill="#a34b14" font-weight="600">风险上限 ${s.budget}%</text>
  ${a.map(r=>`<circle tabindex="0" role="button" aria-label="${names[r.k]}" style="cursor:pointer" data-pick="${r.k}" cx="${x(r.worst)}" cy="${y(rate(r))}" r="${6+10*Math.sqrt(r.hit/r.n)}" fill="${colors[r.k]}" opacity=".85"><title>${names[r.k]} · 年化 ${pct(rate(r))} · 风险 ${pct(r.worst)}</title></circle>`).join('')}</svg></div></div><div class="row">${a.map(r=>`<small style="color:${colors[r.k]}">● ${names[r.k]}　${pct(rate(r))}</small>`).join('')}</div>`)
 }
 function chart(rows){
  const n=s.years*12, x=i=>50+630*i/n
  const value=p=>({'资产净值':p[0]*s.cap,'累计收益':p[0]-1,'持币数量':p[2],'BTC 仓位':p[3]})[s.metric]
  const fmt=v=>s.metric==='资产净值'?money(v):s.metric==='持币数量'?v.toFixed(2)+' BTC':pct(v)
  const plot=(fn,format,top,height)=>{
   const points=rows.flatMap(r=>r.path.map(fn)),lo=Math.min(0,...points),hi=Math.max(0,...points)
   const y=v=>top+height*(hi-v)/(hi-lo||1)
   return [lo,(hi+lo)/2,hi].map(v=>`<path d="M50 ${y(v)}H680" stroke="#dfe6ee"/><text x="42" text-anchor="end" y="${y(v)+4}">${format(v).split(' ')[0]}</text>`).join('')+
   rows.map(r=>`<polyline points="${r.path.map((p,i)=>x(i)+','+y(fn(p))).join(' ')}" stroke="${colors[r.rule]}" fill="none" stroke-width="2.3"/>`).join('')
  }
  const date=i=>new Date(Date.UTC(+s.date.slice(0,4),+s.date.slice(5,7)-1+i,1)).toISOString().slice(0,7)
  const node=root.querySelector('#paths')
  node.innerHTML=`<div class="lab-scroll"><div class="plot"><svg viewBox="-40 0 760 346" fill="#60718a" font-size="11"><text x="50" y="17">${s.metric}${s.metric==='资产净值'?'（U）':''}</text>${plot(value,fmt,36,156)}<text x="50" y="221">距历史峰值回撤</text>${plot(p=>p[1],pct,235,76)}${[0,1,2,3,4].map(i=>`<text x="${x(i*n/4)-18}" y="335">${date(i*n/4)}</text>`).join('')}<path id="marker" stroke="#8496ad" stroke-dasharray="4 3"/></svg></div></div><input aria-label="查看月份" type="range" min="0" max="${n}"><div class="row"></div><p>月初快照，回撤以每日峰值计算。最后一个点已清仓。拖动滑块查看同月数据。</p>`
  const slider=node.querySelector('input'),svg=node.querySelector('svg')
  function show(i){
   slider.value=i
   node.querySelector('#marker').setAttribute('d',`M${x(i)} 22V311`)
   node.querySelector('.row').innerHTML=date(i)+rows.map(r=>`<small style="color:${colors[r.rule]}">${names[r.rule]}　${fmt(value(r.path[i]))} / ${pct(r.path[i][1])}</small>`).join('')
  }
  slider.oninput=()=>show(+slider.value)
  svg.onpointermove=e=>show(Math.max(0,Math.min(n,Math.round(((e.clientX-svg.getBoundingClientRect().left)*760/svg.clientWidth-90)*n/630))))
  show(n-1)
 }
 function stress(risk){
  const crash=['先涨再跌','直接暴跌'].includes(s.scene)
  const id=crash?`day${s.scene==='先涨再跌'?181:1}_drop${s.drop}_x${s.cost}`:({'静止':'static','周期横盘':'flat','低增长':'slow'})[s.scene]+s.interest/100
  const rows=data.stress.filter(r=>r.capital===s.cap&&r.case===id)
  root.innerHTML=box('五年压力测试 · 假设路径',`<div class="row">${cap()}${select('scene','市场情景',['先涨再跌','直接暴跌','静止','周期横盘','低增长'])}${crash?select('drop','跌幅',[50,70,85],'%')+select('cost','跌后成本',[1,2,3,5,8],' 倍'):select('interest','现金年息',[0,3],'%')}${limits()}</div>
   <p>${crash?(s.scene==='先涨再跌'?'前 180 天平稳上涨 50%，第 181 天跳跌':'入场次日跳跌')+'，之后价格不变，现金零息。':'静止为价格不变，横盘为年度周期振荡，低增长另加 3% 年增长。'} 虚线标记${s.mode}上限。</p>
   ${rows.map(r=>`<div class="pair"><b>${names[r.rule]}</b><b class="${r[risk]>s.budget/100?'bad':''}">${pct(r[risk])} ${r[risk]>s.budget/100?'超限':''}</b></div><div class="bar" style="--limit:${s.budget}%"><i style="background:${colors[r.rule]};width:${pct(r[risk])}"></i></div>`).join('')}
   ${table(['策略','峰值回撤','本金亏损','本金最大损失（U）','期末资产（U）',...(crash?[]:['回本天数'])],rows.map(r=>[names[r.rule],pct(r.mdd),pct(r.loss),money(r.loss*s.cap),money(r.end*s.cap),...(crash?[]:[r.recovery<0?'未恢复':r.recovery])]))}${crash?'':'<small>回本天数从首年最低点计算。</small>'}`)+
   box('模拟路径 · 联合达标热力图',`<p>固定条件　${money(s.cap)} U · 五年净赚 500,000 U · 峰值回撤 ≤ 30% · 零息。仅本金跟随上方选择。</p>${table(['模型',...keys.map(k=>names[k])],[30,180,'normal','t5'].map((model,i)=>[['历史 30 日块','历史 180 日块','正态','厚尾 t5'][i],...keys.map(k=>{
    const r=data.models.find(v=>v.rule===k&&v.model===model&&v.capital===s.cap)
    return `<b style="display:block;padding:8px;background:rgba(37,115,210,${.03+.4*r.hit})">${pct(r.hit)}</b><small>标准误 ${(100*r.se).toFixed(2)} pp</small>`
   })]))}<p>各模型 512 条路径。历史收益分块重采样，参数模型年对数漂移 5%、年波动 60%。标准误单位为百分点，不含模型误差。模拟占比不代表未来概率。</p>`)
 }
 const findings=()=>box('从建仓到退出 · 历史观察',[
 ['建仓 · 一次投入还是分批？','1,000,000 U 持有一年，一次投入在 118 个起点中有 69 次胜过三个月分批。'],
 ['择时 · 小时信号更便宜吗？','20% 回撤触发后，118 个窗口中只有 35 次小时信号买价更低。'],
 ['再入场 · 卖出后再跌 20%','70 个五年窗口中 51 次回补并跑赢持有，另 19 次未能回补。'],
 ['宏观 · 是否增加过滤条件？','四个宏观条件没有稳定改善终值，历史发布时点仍需核对。'],
 ['滚动筛选 · 每年换策略？','2020–2025 年，收益至少 10% 且回撤不超过 30% 的年度次数为滚动选择 3/6，固定 20% 月调 4/6。']
 ].map(([q,a])=>`<details><summary>${q}</summary>${a}</details>`).join(''))
 function archive(){
  root.innerHTML=box('第一阶段 · V1 已冻结',`<p>2016-03 至 2026-12 · 60 个研究编号 · 2,048 条模拟路径 · 真实前推等待 2027 年起算</p><a href="research/RESEARCH_SUMMARY_V1.md" download>下载阶段总结（Markdown）</a>　<a href="research/strategy-v1.json" download>下载公开图表数据</a>`)+
   box('研究专题',[
    ['001–012','基准与风险目标','原始策略与多期限筛选见下方档案。'],
    ['013–022','建仓与定投','按相同入场日比较投入方式。','ENTRY'],
    ['023–029','资金管理','区分本金亏损和峰值回撤。','MANAGEMENT'],
    ['030–036','组合与再平衡','比较仓位、调仓频率与交易成本。','COMBINATION'],
    ['037–039','日期敏感性','检查季度起始月份的影响。','TIMING'],
    ['040–046','现金与配置','现金计息假设会改变回撤筛选。','CALENDAR'],
    ['047–050','成交与稳健性 · 部分','跨所共同历史不足。','EXECUTION'],
    ['051–054','波段和信号 · 部分','风险未匹配，私有信号不公开。','SIGNAL'],
    ['055–060','压力与前推 · 待新数据','2027 至 2032 年纸面跟踪，尚无前推结果。','STRESS']
   ].map(([id,title,a,file])=>`<details><summary>E-${id}　${title}</summary>${a} ${file?`<a download href="research/${file}_FINDINGS.md">下载专题报告</a>`:''}</details>`).join(''))+findings()
 }
 root.onchange=e=>{
  const k=e.target.dataset.field
  if(!k)return
  if(!e.target.value||!e.target.checkValidity()){e.target.value=s[k];return}
  if(k==='unit'){
   if(s.unit==='净利润')s.rate=+(((1+s.profit/s.cap)**(1/s.years)-1)*100).toFixed(10)
   else s.profit=+(s.cap*((1+s.rate/100)**s.years-1)).toFixed(8)
  }
  s[k]=typeof s[k]==='number'?+e.target.value:e.target.value

  render()
  root.querySelector('[data-field="'+k+'"]')?.focus({preventScroll:true})
 }
 root.oninput=e=>{if(e.target.dataset.field==='budget')e.target.previousElementSibling.textContent=e.target.value+'%'}
 root.onclick=e=>{
  if(e.target.hasAttribute('data-expand')){expanded=!expanded;render();return}
  if(e.target.dataset.group){s.group=e.target.dataset.group;expanded=false;render();return}
  const el=e.target.closest('[data-pick],[data-toggle]')
  if(!el)return
  const {pick,toggle}=el.dataset
  if(pick){
   active.clear();active.add(pick);active.add(pick==='B1'?'M20':'B1')
   document.querySelector('[data-lab=risk]').click()
   document.querySelector('.lab-nav').scrollIntoView({block:'center'})
  }else{
   if(active.has(toggle)){if(active.size>1)active.delete(toggle)}else active.add(toggle)
   render()
  }
 }
 root.onkeydown=e=>{if(e.target.matches('circle')&&e.key==='Enter')e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}
 window.strategyView=async key=>{
  view=key
  if(data)return render()
  if(loading)return
  loading=true
  root.textContent='正在加载策略研究…'
  try{
   const res=await fetch('research/strategy-v1.json')
   if(!res.ok)throw Error(res.status)
   const replay=await fetch('research/replay.json')
   if(!replay.ok)throw Error(replay.status)
   data={...await res.json(),inputs:await replay.json()}
   render()
  }catch(err){root.textContent='研究数据加载失败，请刷新重试。';console.error(err)}
  finally{loading=false}
 }
})()

