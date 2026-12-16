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
 const narrowCards=window.matchMedia('(max-width: 640px)')
 narrowCards.addEventListener('change',()=>{if(data&&view==='goals')render()})
 let comparison="指标对比"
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
 const methods=list=>list.map(k=>`<details><summary style="color:${colors[k]}">${names[k]}</summary>${desc[k]}</details>`).join('')
 function windowTerm(id){
  const tip='window-tip-'+id
  return `<span class="window-term"><button class="window-word" type="button" aria-describedby="${tip}">窗口</button><span role="tooltip" id="${tip}">每月 1 日模拟一次入场，完整观察 ${s.years} 年，算一个窗口。例如 2016 年 3 月入场，观察到 ${2016+s.years} 年 3 月；下一个窗口从 2016 年 4 月开始。相邻窗口共享 ${12*s.years-1} 个月的行情。</span></span>`
 }
 function render(){
  if(!data)return
  const five=s.years===5
  const risk=s.mode==='峰值回撤'?'mdd':'loss'
  const annual=s.unit==='年化收益（%）'
  const goal=annual?(1+s.rate/100)**s.years:1+s.profit/s.cap
  if(view==='archive')return archive()
  const signature=[s.cap,s.years,goal].join('/')
  if(signature!==cacheKey){
   cache=replayLab(data.inputs,s.cap,s.years,goal,all)
   cacheKey=signature
  }
  const rows=cache, first=s.study==='固定盈利目标'
  const preferences=['收益风险平衡','本金安全优先',...(first?['资金效率优先']:['收益最大化','积累更多 BTC'])]
  if(!preferences.includes(s.purpose))s.purpose=preferences[0]
  const toggle=(field,label,values)=>`<div class="scenario-toggle" role="group" aria-label="${label}">${values.map(v=>`<button type="button" data-choice="${field}" value="${v}" aria-pressed="${s[field]===v}">${v==='年化收益（%）'?'年化收益':v}</button>`).join('')}</div>`
  const params=toggle('study','评估方式',['固定持有期限','固定盈利目标'])+
   `<div class="scenario-basics">${cap()}${select('years',first?'最长等待期限':'持有期限',[1,2,3,5,8],' 年')}${select('purpose','投资偏好',preferences)}</div>
   <div class="scenario-targets"><fieldset><legend>盈利目标</legend>${toggle('unit','盈利目标口径',['净利润','年化收益（%）'])}
   <div class="scenario-number"><input aria-label="${s.unit}" type="text" inputmode="decimal" data-field="${annual?'rate':'profit'}" value="${annual?Number(s.rate.toFixed(6)):s.profit.toLocaleString('en-US',{maximumFractionDigits:8})}">${annual?'%':''}</div></fieldset>
   <fieldset><legend>风险上限</legend>${toggle('mode','风险口径',['峰值回撤','本金亏损'])}
   <div class="scenario-number"><input aria-label="风险百分比" type="number" min="5" max="90" step="5" data-budget-number value="${s.budget}">%</div>
   <input aria-label="风险上限" type="range" min="5" max="90" step="5" value="${s.budget}" data-field="budget"><div class="scenario-scale"><span>5%</span><span>90%</span></div>
   ${risk==='loss'?`<small>本金亏损上限　${money(s.cap*s.budget/100)}</small>`:''}</fieldset></div>`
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
  const limit=narrowCards.matches?2:4
   const shown=expanded?stats:stats.slice(0,limit)
   if(view==='stress')return stress(risk,shown.map(row=>row.k),goal,first)
  if(view==='goals'){
   root.innerHTML=box('历史回测',params+`<p class="scenario-total">目标资产 <b>${money(goal*s.cap)}</b>　 ${annual?'对应净利润':'所需年化'} <b>${annual?money((goal-1)*s.cap):pct(goal**(1/s.years)-1)}</b>${s.purpose==="收益风险平衡" && shown.length ? `<span class="scenario-feedback">${names[shown[0].k]} · ${shown[0].n} 个起点中 ${shown[0].hit} 个达标（${pct(shown[0].hit/shown[0].n)}）</span>` : ""}</p>`)+
   groupButtons()+(first?`<p>从开户日起按每日扣费后可清仓金额判断，风险统计至首次触达，未触达计至期末。年化目标先按所选期限折算为固定金额。　${stats.length} 种策略 · ${caption}</p>`:'')+`<h3>历史配置 · ${stats[0].n} 个重叠月初${windowTerm("heading")}</h3>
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
    const duration=isFinite(days)?days+' 天':'未触达'
    const primary=headline||[first?'首次触达且风险合规':'历史联合达标率',pct(hit/n)]
    return `<article class="pick" style="--tone:${colors[k]}">
     <b class="pick-name">${names[k]}</b>
     <small>${headline?primary[0]:n+" 个历史起点中"}</small><strong>${headline?primary[1]:hit+" 个达标"}</strong>
     ${headline?'':`<small>${primary[0]} · ${primary[1]}</small>`}
     <div class="pick-group">${first
       ?(s.purpose==='资金效率优先'?pair('目标触达次数',profitHits+' / '+n)+pair('触达且风险合规',pct(hit/n)):pair('目标触达率',pct(profitHits/n))+pair('触达用时中位数',duration))
       :pair('期末资产中位数',money(med*s.cap))+pair(risk==='mdd'?'历史最深回撤':'最大本金亏损',pct(worst)+(excess?' · 超限':''),excess?'bad':'')}</div>
     <details class="pick-details"><summary><span>展开明细</span><span>收起明细</span></summary>
     <span class="pick-group">
      ${pair('联合达标',hit+' / '+n+' · '+pct(hit/n))}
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
     ${['Exit','Dip','Cross'].includes(k)?pair('退出'+windowTerm(k+'-exit'),a.filter(r=>r.sold).length)+pair('回补'+windowTerm(k+'-back'),a.filter(r=>r.buys>1).length)+pair('空仓天数中位数',median(a.map(r=>r.empty))):''}
     <small>${desc[k]}</small></span>
     </details>
    </article>`
   }).join('')}</div>
   ${stats.length>limit?`<button data-expand>${expanded?'收起':'查看全部 '+stats.length+' 种策略'}</button>`:''}
   <p>${note}。历史占比不代表未来概率。${five?'五年期按期限间隔仅 2 个样本。':''}</p>`+
   comparisonPanel(shown,goal,first)+box('策略规则',methods(visible()))
  }
  else archive()
 }
 function comparisonPanel(rows,goal,first){
  const tabs=first?'':`<div class="scenario-toggle" role="group" aria-label="比较视图">${['指标对比','收益与风险分布'].map(label=>`<button data-comparison="${label}" aria-pressed="${comparison===label}">${label}</button>`).join('')}</div>`
  if(!first&&comparison==='收益与风险分布')return box('配置对比',tabs+scatter(rows,goal**(1/s.years)-1))
  const primary={
   '收益风险平衡':['联合达标率',r=>pct(r.hit/r.n)+'（'+r.hit+'/'+r.n+'）'],
   '本金安全优先':['最大本金亏损',r=>pct(r.principal)],
   '收益最大化':['净利润中位数',r=>money((r.med-1)*s.cap)],
   '积累更多 BTC':['持币中位数',r=>r.btc.toFixed(2)+' BTC'],
   '资金效率优先':['触达率',r=>pct(r.profitHits/r.n)]
  }[s.purpose]
  const headers=['策略',primary[0],first?'触达用时中位数':'年化收益中位数',first?'风险超限'+windowTerm('over'):'最大'+s.mode]
  return box('配置对比',tabs+table(headers,rows.map(r=>{
   const over=(r.worst-s.budget/100)*100
   const risk=first?(r.n-r.riskHits)+' / '+r.n:pct(r.worst)+(over>1e-9?`<small class="bad">超限 ${over.toFixed(2)} 个百分点</small>`:'')
   return [names[r.k],`<b class="compare-primary">${primary[1](r)}</b>`,first?(Number.isFinite(r.days)?r.days+' 天':'未触达'):pct(r.med**(1/s.years)-1),risk]
  })))
 }
 function scatter(a,target){
  const rate=r=>r.med**(1/s.years)-1
  // Keep zero visible and leave room for the radius of the outermost bubble.
  const returns=[100*target,...a.map(r=>100*rate(r))]
  const span=Math.max(0,...returns)-Math.min(0,...returns)
  const step=[2,5,10,15,20,25,50,100].find(v=>v*7>=span)||10**Math.ceil(Math.log10(span/7))
  const lo=Math.min(0,Math.floor(Math.min(...returns)/step)*step)
  const hi=Math.max(step,Math.ceil(Math.max(...returns)/step+.45)*step)
  const right=Math.min(100,Math.ceil(Math.max(s.budget,...a.map(r=>100*r.worst+3))/10)*10)
  const x=v=>74+638*v*100/right,y=v=>266-222*(v*100-lo)/(hi-lo)
  const ticks=(start,end,by)=>Array.from({length:1+(end-start)/by},(_,i)=>start+i*by)
  const limit=x(s.budget/100)
  return `<p>浅色区域内，年化中位数达到目标，历史最大${s.mode}在上限内。</p><div class="lab-scroll"><div class="plot"><svg viewBox="0 0 740 324" font-size="12" fill="#51647c" aria-label="横轴为最大${s.mode}，纵轴为年化收益率中位数">
  <rect x="74" y="44" width="${limit-74}" height="${y(target)-44}" fill="#e9f5f1"/>
  ${ticks(0,right,10).map(t=>`<path d="M${x(t/100)} 44V266" stroke="#edf1f6"/><text x="${x(t/100)}" y="286" text-anchor="middle">${t}%</text>`).join('')}
  ${ticks(lo,hi,step).map(t=>`<path d="M74 ${y(t/100)}H712" stroke="${t===0?'#aebdce':'#e2e8f0'}"/><text x="64" y="${y(t/100)+4}" text-anchor="end">${t}%</text>`).join('')}
  <path d="M74 44V266H712" stroke="#aebdce" fill="none"/>
  <text transform="translate(16 155) rotate(-90)" text-anchor="middle" font-weight="600">年化收益率中位数</text>
  <text x="393" y="314" text-anchor="middle" font-weight="600">最大${s.mode}</text>
  <path d="M${limit} 33V266" stroke="#bc642b" stroke-dasharray="5 4" stroke-width="1.4"/>
  <text x="${Math.min(678,limit)}" y="22" text-anchor="middle" fill="#a34b14" font-weight="600">风险上限 ${s.budget}%</text>
  <path d="M74 ${y(target)}H712" stroke="#197966" stroke-dasharray="5 4"/><text x="707" y="${y(target)-5}" text-anchor="end" fill="#146756">目标年化 ${pct(target)}</text>
  ${a.map(r=>`<circle aria-label="${names[r.k]}" cx="${x(r.worst)}" cy="${y(rate(r))}" r="6" fill="${colors[r.k]}" opacity=".85"><title>${names[r.k]} · 年化 ${pct(rate(r))} · 风险 ${pct(r.worst)} · 联合达标 ${r.hit}/${r.n}</title></circle>`).join('')}</svg></div></div><div class="row">${a.map(r=>`<small style="color:${colors[r.k]}">● ${names[r.k]}　${pct(rate(r))}</small>`).join('')}</div>`
 }
 function stress(risk,rules,goal,first){
  const crash=['先涨再跌','直接暴跌'].includes(s.scene)
  const history=data.inputs
  const prices=history.slice(-200).map(row=>row[1])
  const last=history[history.length-1], base=last[1]
  const impact=median(history.slice(-365).map(row=>row[2]))
  const date=new Date(last[0]+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+1)
  const end=new Date(date)
  end.setUTCFullYear(end.getUTCFullYear()+s.years)
  let peak=Math.max(...history.map(row=>row[1])),previousAbove=!!(prices.at(-2)>prices.slice(-51,-1).reduce((a,b)=>a+b,0)/50)
  const input=[last],shock=s.scene==='先涨再跌'?181:1
  for(let day=0;date<=end;day++,date.setUTCDate(date.getUTCDate()+1)){
   const prior=prices.at(-1)
   const average=n=>prices.slice(-n).reduce((a,b)=>a+b,0)/n
   const returns=prices.slice(-30).map((p,i)=>Math.log(p/prices[prices.length-31+i]))
   const mean=returns.reduce((a,b)=>a+b,0)/30
   const rv=Math.sqrt(365*returns.reduce((v,r)=>v+(r-mean)**2,0)/29)
   const above=prior>average(50)+1e-8
   const growth=crash?(shock===181?Math.min(day,180)/180*Math.log(1.5):0)
    :(s.scene==='静止'?0:.25*Math.sin(2*Math.PI*day/365))+(s.scene==='低增长'?day/365*Math.log(1.03):0)
   const price=base*Math.exp(growth)*(crash&&day>=shock?1-s.drop/100:1)
   input.push([date.toISOString().slice(0,10),price,impact,1-prior/peak,rv,prior>average(200)+1e-8,above&&!previousAbove,crash&&day>=shock?s.cost:1])
   prices.push(price)
   peak=Math.max(peak,price)
   previousAbove=above
  }
  const rows=replayLab(input,s.cap,s.years,goal,rules,{dailyInterest:crash?1:(1+s.interest/100)**(1/365),stopAtGoal:first})
  root.innerHTML=box((first?'最长 ':'')+s.years+' 年压力测试 · 假设路径',`<div class="row">${cap()}${select('scene','市场情景',['先涨再跌','直接暴跌','静止','周期横盘','低增长'])}${crash?select('drop','跌幅',[50,70,85],'%')+select('cost','暴跌后交易成本',[1,2,3,5,8],' 倍'):select('interest','现金年息',[0,3],'%')}${limits()}</div>
   ${s.scene==='先涨再跌'?'':`<p>${crash?'入场次日跳跌，之后价格不变，现金零息。':'静止为价格不变，横盘为年度周期振荡，低增长另加 3% 年增长。'} 虚线标记${s.mode}上限。</p>`}
   ${rows.map(r=>`<div class="pair"><b>${names[r.rule]}</b><b class="${r[risk]>s.budget/100?'bad':''}">${pct(r[risk])} ${r[risk]>s.budget/100?'超限':''}</b></div><div class="bar" style="--limit:${s.budget}%"><i style="background:${colors[r.rule]};width:${pct(r[risk])}"></i></div>`).join('')}
   ${table(['策略','峰值回撤','本金亏损','本金最大损失（U）','期末资产（U）',...(crash?[]:['回本天数'])],rows.map(r=>[names[r.rule],pct(r.mdd),pct(r.loss),money(r.loss*s.cap),money(r.end*s.cap),...(crash?[]:[r.recovery<0?'未恢复':r.recovery])]))}${crash?'':'<small>回本天数从首年最低点计算。</small>'}`)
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
 root.addEventListener('focusin',({target})=>{
  if(target.dataset.field==='profit')target.value=target.value.replaceAll(',','')
 })
 root.addEventListener('focusout',({target})=>{
  if(target.dataset.field==='profit'&&Number(target.value)===s.profit)target.value=s.profit.toLocaleString('en-US',{maximumFractionDigits:8})
 })
 root.onchange=e=>{
  const k=e.target.dataset.field
  if(e.target.hasAttribute('data-budget-number')){
   const value=e.target.valueAsNumber
   if(Number.isFinite(value))updateField('budget',Math.min(90,Math.max(5,Math.round(value/5)*5)),false)
   else e.target.value=s.budget
   return
  }
  if(k==='profit'||k==='rate'){
   const raw=e.target.value.trim().replaceAll(',','')
   const value=Number(raw)
   if(!/^\d+(?:\.\d*)?$/.test(raw)||value>(k==='profit'?1e8:10000)){e.target.value=s[k];return}
   updateField(k,value,false)
   return
  }
  if(!k)return
  if(!e.target.value||!e.target.checkValidity()){e.target.value=s[k];return}
  updateField(k,e.target.value)
 }
 function updateField(k,value,focus=true){
  if(k==='unit'){
   if(s.unit==='净利润')s.rate=+(((1+s.profit/s.cap)**(1/s.years)-1)*100).toFixed(10)
   else s.profit=+(s.cap*((1+s.rate/100)**s.years-1)).toFixed(8)
  }
  s[k]=typeof s[k]==='number'?+value:value

  render()
  if(focus)root.querySelector('[data-field="'+k+'"]')?.focus({preventScroll:true})
 }
 root.oninput=e=>{
  if(e.target.dataset.field!=='budget')return
  const number=root.querySelector('[data-budget-number]')
  if(number)number.value=e.target.value
  else e.target.previousElementSibling.textContent=e.target.value+'%'
 }
 root.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&e.target.matches('.window-word'))e.target.blur()
 })
 document.addEventListener('pointerdown',e=>{
  const focused=document.activeElement
  if(focused?.matches('.window-word')&&!focused.parentElement.contains(e.target))focused.blur()
 })
 root.onclick=e=>{
  if(e.target.dataset.comparison){
   comparison=e.target.dataset.comparison
   render()
   root.querySelector('[data-comparison][aria-pressed=true]').focus({preventScroll:true})
   return
  }
  const choice=e.target.dataset.choice
  if(choice){
   updateField(choice,e.target.value)
   root.querySelector('[data-choice="'+choice+'"][aria-pressed="true"]').focus({preventScroll:true})
   return
  }
  if(e.target.hasAttribute('data-expand')){expanded=!expanded;render();return}
  if(e.target.dataset.group){s.group=e.target.dataset.group;expanded=false;render();return}
 }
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

