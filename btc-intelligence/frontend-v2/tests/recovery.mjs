import {test} from 'node:test'
import assert from 'node:assert/strict'
import {studyStats} from '../public/recovery-stats.mjs'
test('收益按日历期限分别计数，触发价为跌幅基准',()=>{
 const rows=Array.from({length:181},()=>[100])
 for(const i of [0,60,150]){rows[i][12]=[true];rows[i][13]=true;rows[i+1][13]=false}
 rows[5][0]=150;rows[25][0]=75;rows[90][0]=110;rows[180][0]=130
 const s=studyStats(rows,[0,60,150],[90,180])
 assert.deepEqual(s.samples,[2,1,2])
 assert.equal(s.worst,.25)
 assert.equal(s.avg,.125)
 assert.equal(s.early,.5)
 assert.equal(s.late,1)
 assert.equal(s.records[2].early,null)
})
test('窗口内缺价只排除跌幅，未知日不增加持续天数',()=>{
 const rows=Array.from({length:91},()=>[100])
 rows[0][12]=[true];rows[0][13]=true;rows[1][0]=null;rows[2][13]=true;rows[3][13]=false
 const s=studyStats(rows,[0],[90,180])
 assert.deepEqual(s.samples,[1,0,0])
 assert.equal(s.records[0].length,2)
 assert.equal(s.avg,null)
 assert.equal(s.late,null)
})
