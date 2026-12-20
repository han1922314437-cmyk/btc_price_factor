import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {align,compare} from '../app/strategy/joint.mjs'
const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url)))
const prices=read('../../public/research/replay.json')
const input=align(prices,read('../app/strategy/joint.json'),null)
const run=(boost,cost=1)=>compare(input,{boost,cost,capital:100000,years:5,limit:30})
test('五年窗口复现，双信号 3 与 4 个百分点的回撤边界',()=>{
 const a=run(3)
 assert.equal(a.count,63)
 assert.equal(a.results[1].annual.toFixed(4),'0.2120')
 assert.equal(a.results[1].worst.toFixed(4),'0.2947')
 assert.equal(a.results[1].breaches,0)
 assert.equal(run(4).results[1].breaches,14)
 assert.equal(run(3,2).results[1].worst.toFixed(4),'0.2958')
})
test('本地按 UTC 日交集读取，不把缺项当成复苏',()=>{
 const start=prices[1][0]
 const q=align(prices,null,{bottom:{start,data:[[0,0,0,.79,7],[0,0,0,.9,-1]]},recovery:{start,data:[Array(14).fill(true),Array(14).fill(null)]}})
 assert.equal(q.data.length,2)
 assert.equal(q.missing,1)
 assert.equal(q.s[1][2],null)
})
