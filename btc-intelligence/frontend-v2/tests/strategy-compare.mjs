import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import replay from '../../public/js/replay.js'
const {sets}=JSON.parse(readFileSync(new URL('../app/strategy/study.json',import.meta.url)))
test('相同起点对照与空仓等待',()=>{
  const data=[['2019-12-31',100,0],['2020-01-01',100,0],['2020-01-02',80,0],['2020-01-03',120,0]]
  const [base,copy,wait]=replay(data,100000,1,2,['B1','copy','wait'],{dailyInterest:1},{
    copy:()=>({cash})=>cash,wait:()=>()=>0
  })
  assert.equal(base.end,copy.end)
  assert.equal(base.mdd,copy.mdd)
  assert.equal(wait.first,-1)
  assert.equal(wait.end,1)
  assert(Math.abs(base.end-1.2*.999**2)<1e-10)
})
test('所有期限及样本覆盖一致，无超额投资',()=>{
 for(const [key,s] of Object.entries(sets)){
   assert.equal(Object.keys(s.table).length,key.startsWith('chain')?104:99)
   assert.equal(s.table.D12[3],0)
   assert.equal(s.table.B1[5],0)
   for(const row of Object.values(s.table)){
     assert(row.every(Number.isFinite))
     assert(row[1]<=row[2])
     assert(row.slice(1,7).every(x=>x>=0&&x<=1))
   }
 }
})
