const fs0=require('fs')
const src=fs0.readFileSync('../cash-research2/run.cjs','utf8')
const engine=src.slice(0,src.indexOf('const earlier'))+src.slice(src.indexOf('const rows='),src.indexOf('const stats='))
eval(engine.replace('if(sig&&t1<0&&sig.bot)t1=i',`if(sig&&sig.bot&&(t1<0||plan.repeat&&stopped)){t1=i;t2=-1;stopped=false;streak=0}`)
.replace('sig.c>=min','(plan.clean?sig.clean:sig.c)>=min')
.replace('sig.mHi>=','sig[plan.field||"mHi"]>=')
.replace('const next=fixed','if(stopped&&level===0)level=i;const next=fixed')
.replace('stopped?0','stopped?(plan.keep||0)')
.replace('boost=next','if(change)log.push(x.d+"→"+next); boost=next')
.replace('let cash=1','let log=[];let cash=1')
.replace('return {end:cash','return {log:log.join(" "),end:cash')+';('+study.toString()+')()')
function study(){
const old=JSON.parse(fs.readFileSync('../cash-research2/audit.json'))
assert.deepEqual(old.hash,hash)
for(const x of rows){
 x.clean=r.data[x.t][12].filter((v,i)=>v&&!r.filled[i+1]?.includes(x.d)).length
 for(const [k,s] of [['three',Math.max(0,x.t-1096)],['five',Math.max(0,x.t-1826)],['all',0],['four',Math.max(0,x.t-1461)]]){
 let a=r.data.slice(s,x.t).map(y=>y[1]).filter(v=>v>0)
 x[k]=x.m>0&&a.length>=365?a.filter(z=>z<=x.m).length/a.length:0
 }
}
const result=[],split=[],match=[]
const A={u:2.5,v:2.5,repeat:true},B={...A,exit:'MVRV高分位'}
for(const C of [cases[0],cases[4],cases[6],cases[7]]){
for(const [label,plan] of Object.entries({基准:{fixed:0},持有:A,原单轮:{...B,repeat:false},退出:B,减半:{...B,keep:2.5},全历史:{...B,field:'all'},近三年:{...B,field:'three'},近五年:{...B,field:'five'},近四年:{...B,field:'four'},剔除补录:{...B,clean:true},去补录持有:{...A,clean:true}})){
for(const [k,from,to] of [['全程',months[0],rows.length-1],['首轮',months[0],months[78]],['次轮',months[78],rows.length-1]]){
let z=run(from,to,plan,C)
result.push({情景:C[0],方案:label,区间:k,开始:rows[from].d,结束:rows[to].d,年化:100*(z.end**(365/(to-from))-1),最大回撤:z.dd,终值:z.end*1e5,目标增量变化:z.log})
}
for(const y of [1,3,5]){
let ann=[],dd=[],diff=[],risk=[]
for(let j=0;j<months.length-12*y;j++){
let go=p=>run(months[j],months[j+12*y],p,C),z=go(plan),ref=go(plan.clean?{...A,clean:true}:A)
let a=100*(z.end**(1/y)-1)
ann.push(a);dd.push(z.dd);diff.push(a-100*(ref.end**(1/y)-1));risk.push(z.dd-ref.dd)
if(label==='原单轮'&&C===cases[0])match.push([y,rows[months[j]].d,a,z.dd])
}
const win=x=>x.filter(t=>t>1e-8).length,loss=x=>win(x.map(t=>-t))
split.push({情景:C[0],方案:label,年:y,窗口:dd.length,年化中位:med(ann),最差回撤:Math.max(...dd),超30:dd.filter(t=>t>30).length,年化胜:win(diff),年化负:loss(diff),回撤改善:loss(risk),回撤恶化:win(risk),年化差中位:med(diff)})
}
}
}
let prior=fs.readFileSync('../cash-research2/windows.csv','utf8').split('\n').map(l=>l.split(',')).filter(v=>v[1]==='加5退出MVRV高分位')
assert.equal(match.length,282)
match.forEach(([y,d,a,m],i)=>{let x=prior[i];assert(x[0]==y&&x[2]==d&&Math.abs(x[3]-a)<1e-6&&Math.abs(x[4]-m)<1e-6)})
csv('continuous',result);csv('rolling',split)
}
