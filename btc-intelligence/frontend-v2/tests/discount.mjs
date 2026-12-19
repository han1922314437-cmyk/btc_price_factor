import * as ec from 'echarts'
import {discountSeries,DISCOUNT,discountPeriods} from '../app/discount.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
const rows=[10,20,5,20,10].map((v,i)=>['2020-01-0'+(i+1),v])
const costs=rows.map(()=>10)
for(const type of ['log','value']) test('折价交点与缩放 '+type,()=>{
 const c=ec.init(null,null,{renderer:'svg',ssr:true,width:600,height:400})
 try{
 c.setOption({animation:false,grid:{left:50,right:50,outerBoundsMode:'none'},xAxis:{type:'category',boundaryGap:false,data:rows.map(r=>r[0])},yAxis:{type,min:1,max:100},dataZoom:[{type:'inside'}],series:[{type:'line',z:5,data:rows.map(r=>r[1]),markArea:{data:[[{xAxis:0,itemStyle:{color:'#E8F5EF'}},{xAxis:4}]]}},{type:'line',id:'rp',z:4,data:costs},discountSeries(rows,costs,true)]})
 const paths=()=>c.renderToSVGString().split('\n').filter(s=>s.includes(DISCOUNT))
 const xs=()=>paths()[0].split('points="')[1].split('"')[0].split(' ').map(Number).filter((_,i)=>i%2===0)
 assert.deepEqual(xs(),type==='log'?[237.5,300,362.5,300]:[258.3,300,341.7,300])
 c.dispatchAction({type:'dataZoom',startValue:1,endValue:3})
 assert.deepEqual(xs(),type==='log'?[175,300,425,300]:[216.7,300,383.3,300])
 assert.equal(paths().length,1)
 c.setOption({series:[{id:'rp',lineStyle:{opacity:0}}]})
 assert.equal(paths().length,1)
 c.setOption({series:[discountSeries(rows,costs,false)]})
 assert.equal(paths().length,0)
 assert(c.renderToSVGString().includes('#E8F5EF'))
 c.setOption({series:[{markArea:{data:[]}},discountSeries(rows,costs,true)]})
 assert(!c.renderToSVGString().includes('#E8F5EF'))
 assert.equal(paths().length,1)
 }finally{c.dispose()}
})

test('缺失实现价格、日期断档或没有折价时不填充',()=>{
 const render=(r,c)=>discountSeries(r,c,true).renderItem({}, {coord:([x,v])=>[x,-v]}).children
 assert.equal(render(rows,[10,10,null,10,10]).length,0)
 assert.equal(render(rows,rows.map(r=>r[1])).length,0)
 assert.equal(render([rows[0],rows[2]],[10,10]).length,0)
})


test("折价区间包含首尾、等于成本即结束，未结束显示至今", () => {
  const span = "2020-01-01 至 2020-01-02 · 共 2 天"
  assert.deepEqual(discountPeriods(rows,[11,21,5,21,null]),
    [span,span,null,"2020-01-04 至今 · 已持续 1 天",null])
  assert.deepEqual(discountPeriods(rows,[11,null,6,20,10]),
    ["2020-01-01 至 2020-01-01 · 共 1 天",null,"2020-01-03 至 2020-01-03 · 共 1 天",null,null])
  assert.deepEqual(discountPeriods([rows[0],rows[2]],[11,6]),
    ["2020-01-01 至 2020-01-01 · 共 1 天","2020-01-03 至今 · 已持续 1 天"])
})
