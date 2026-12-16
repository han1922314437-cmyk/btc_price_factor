const fs=require('fs');
const els={};
function el(id){ if(!els[id]) els[id]={id,innerHTML:'',textContent:'',value:'0',checked:false,max:'13',hidden:true,dataset:{},classList:{toggle(){}},listeners:{},
  addEventListener(t,f){(this.listeners[t]=this.listeners[t]||[]).push(f)}, setAttribute(){}, focus(){}, closest(){return null}}; return els[id]; }
const ids=['dd-ds-val','dd-da-val','dd-ds','dd-da','dd-cap-note','dd-sample-note','dd-scatter','dd-rows','dd-table-note','dd-drawer','dd-drawer-close','dd-drawer-overlay','dd-drawer-body','dd-archive','dd-root','dd-p-eq','dd-p-pos','dd-p-dd','dd-path-note','dd-path-card','dd-sum','dd-onlyrisk','dd-frontier'];
let lastOpt=null; let clicks={};
function mkChart(){return {group:'',setOption(o){if(o.grid&&o.grid.left===52)lastOpt=o},dispatchAction(){},resize(){},on(n,f){clicks[n]=f},isDisposed:()=>false};}
global.document={readyState:'complete',getElementById:(i)=>el(i),querySelector:(s)=>el(s.replace('#','')),querySelectorAll:()=>[],addEventListener(){}};
ids.forEach(el);
global.window={location:{hash:'#drawdown'},echarts:{init:()=>mkChart(),connect(){}}};
global.ResizeObserver=function(){this.observe=()=>{}};
global.fetch=(u)=>Promise.resolve({json:()=>Promise.resolve(JSON.parse(fs.readFileSync('public/'+u,'utf8')))});
eval(fs.readFileSync('public/js/pareto.js','utf8').replace('module.exports','void 0'));
global.Pareto=window.Pareto; eval(fs.readFileSync('public/js/drawdown.js','utf8'));
setTimeout(async ()=>{
  window.Drawdown.show();
  await new Promise(r=>setTimeout(r,200));
  console.log('summary:', els['dd-sum'].textContent);
  console.log('series:', lastOpt.series.map(s=>s.name+':'+s.data.length).join(' | '));
  // toggle only-risk
  els['dd-onlyrisk'].checked=true; els['dd-onlyrisk'].listeners.change.forEach(f=>f({target:els['dd-onlyrisk']}));
  console.log('after onlyrisk summary:', els['dd-sum'].textContent);
  // click a research point
  const pt=lastOpt.series.find(s=>s.name.startsWith('研究策略')).data[0];
  clicks.click({data:pt});
  console.log('hl set', window && 'ok');
  console.log('frontier pts', (lastOpt.series.find(s=>s.name.startsWith('有效前沿'))||{data:[]}).data.length);
},100);
