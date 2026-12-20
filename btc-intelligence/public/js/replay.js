// Inputs: UTC date, close, impact, prior ATH drawdown, prior RV, trend, MA50 cross.
function replayLab(input,capital,years,goal,rules,scenario,extensions={},costScale=1) {
 const months=[],out=[]
 if(!scenario)input.forEach(([date],i)=>{if(date.endsWith('-01'))months.push(i)})
 const windows=scenario?1:months.length-years*12
 for(let start=0;start<windows;start++){
  const a=scenario?1:months[start],b=scenario?input.length-1:months[start+years*12]
  for(const rule of rules){
   const wait=rule.startsWith('W'),dca=/^D\d/.test(rule),switching=rule==='S12-M20'
   const reb=/^[MQ]\d/.test(rule)||['Swing','Vol'].includes(rule)
   const exit=['Exit','Dip','Cross'].includes(rule)
   const num=Number(rule.slice(1))
   let cash=1,units=0,peak=1,mdd=0,loss=0,fees=0,spent=0,buys=0,first=-1,level=0
   let sold=0,empty=0,high=0,hit=null,btc=0,avg=0,acquired=0,month=-1
   let trough=1,bottom=0,recovery=-1
   let exposure=0;const path=[]
   const order=Object.hasOwn(extensions,rule)?extensions[rule]():null
   for(let i=a;i<=b;i++){
    const [date,p,impact,dd,rv,trend,cross]=input[i]
    const prev=input[i-1][1],old=units*prev,prior=cash+old,v=units*p
    const ms=date.endsWith('-01')
    if(ms||i===a)month++
    if(scenario&&i>a)cash*=scenario.dailyInterest
    let q=0
    if(i===b){btc=units*capital;q=-v}
    else if(order){
     q=order({i,a,ms,month,old,prior,v,cash,prev,date})
     if(!Number.isFinite(q)||q>cash+1e-9||q < -v-1e-9)throw Error(rule+' invalid order')
    }else if(rule==='B1'||wait){
     if(first<0&&(!wait||dd+1e-12>=num/100))q=1
    }else if(dca){
     if((ms||i===a)&&month<num)q=1/num
    }else if(exit){
     if(i===a)q=.5
     else if(!sold&&high>=input[a][1]*1.5&&prev<=.8*high){sold=p;q=-v}
     else if(sold&&!units&&((rule==='Dip'&&prev<=sold*.8)||(rule==='Cross'&&cross)))q=cash-.5
     high=Math.max(high,p)
    }else if(reb||(switching&&month>=12)){
     if((ms||i===a)&&(rule!=='Q1-50'||i===a||Number(date.slice(5,7))%3===1)){
      let w=rule==='Q1-50'?.5:switching?.2:num/100
      if(rule==='Vol'||rule==='Swing')w=Math.min(.5,.2/rv)*(rule==='Swing'&&!trend?.5:1)
      if(i===a||(switching&&month===12)||Math.abs(old/prior-w)>=.01)q=(cash+v)*w-v
     }
    }else{
     const principal=rule==='Loss'||rule==='Loss10'||switching
     const equal=rule==='Equal',grow=rule==='Grow',mix=rule==='Mix',base=rule==='Base'
     if(i===a&&!equal&&!grow)q=.3
     if(mix&&(ms||i===a)&&month<12)q+=.025
     const depth=principal?1-prior:dd
     const step=(rule==='Loss'||switching||rule==='Market5')?.05:.1
     const sizes=equal?[10,10,10,10,10,10,10,10,10]:grow?[5,5,10,10,15,15,20,20]:mix?[5,5,5,5,5,5]:base?[10,10,10,10,15,15]:[10,10,15,15,20]
     while(level<sizes.length&&depth+1e-12>=(level+(base||mix?2:1))*step)q+=sizes[level++]/100
    }
    const multiplier=scenario?(input[i][7]??1):costScale
    const cost=Math.abs(q)*(.001+impact*Math.sqrt(Math.abs(q)*capital))*multiplier
    fees+=cost
    if(q>0){if(first<0)first=i-a;spent+=q;buys++}
    units=q===-v?0:units+(q-(q>0?cost:0))/p
    cash-=q+(q<0?cost:0)
    if(q>0){acquired+=(q-cost)/p;avg=spent/acquired}
    if(!units&&i<b)empty++
    const value=units*p,nav=cash+value
    exposure+=value/nav;peak=Math.max(peak,nav)
    mdd=Math.max(mdd,1-nav/peak)
    loss=Math.max(loss,1-nav)
    if(!hit&&nav>=goal-1e-10){
     const net=nav-value*(.001+impact*Math.sqrt(value*capital))*multiplier
     if(net>=goal-1e-10)hit={days:i-a,months:month+(ms?0:1),loss:Math.max(loss,1-net),mdd:Math.max(mdd,1-net/peak)}
    }
    if(scenario){
     if(i-a<=365&&nav<trough){trough=nav;bottom=i-a;recovery=-1}
     if(recovery<0&&nav>=1&&i-a>bottom)recovery=i-a-bottom
     if(hit&&scenario.stopAtGoal){cash=nav-value*(.001+impact*Math.sqrt(value*capital))*multiplier;mdd=hit.mdd;loss=hit.loss;break}
    }
    if(ms)path.push([nav,nav/peak-1,units*capital,value/nav])
   }
   out.push({ex:exposure/(b-a),case:input[a][0],rule,capital,end:cash,recovery,btc,fees:fees*capital,path,hit,loss,mdd,first,spent,buys,avg,empty,sold})
  }
 }
 return out
}
if(typeof module!=='undefined')module.exports=replayLab
