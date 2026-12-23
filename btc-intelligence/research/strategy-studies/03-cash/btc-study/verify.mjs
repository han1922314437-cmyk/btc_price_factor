import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
const root=process.argv[2],read=f=>JSON.parse(fs.readFileSync(path.join(root,f)))
const {align,compare}=await import(path.join(root,'app/strategy/joint.mjs'))
const aligned=align(read('../public/research/replay.json'),null,{bottom:read('../public/data/local/series/bottom_history.json'),recovery:read('../public/data/local/series/recovery.json')})
const rows=fs.readFileSync('windows.csv','utf8').split('\n').slice(1).map(x=>x.split(','))
let count=0
for(const years of [1,3,5]){
const {runs}=compare(aligned,{capital:100000,years,cost:1,boost:3,limit:30})
for(const x of runs.filter(x=>['Swing','dual','fixed'].includes(x.rule))){
const y=rows.find(([t,k,d])=>+t===years&&k===(x.rule==='dual'?'old':x.rule)&&d===x.case)
assert(Math.abs(+y[3]-x.end*100000)<1e-5)
assert(Math.abs(+y[5]-x.mdd*100)<1e-5)
count++
}}
console.log(count,'matched')
