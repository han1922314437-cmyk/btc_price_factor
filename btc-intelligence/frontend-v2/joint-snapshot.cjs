// Store only derived states, never raw on-chain series.
const fs=require('node:fs'), signals=require('./.daily/signals.json')
const dates=Object.keys(signals).filter(d=>signals[d][0]>0&&d>='2016-02-29').sort()
for (const [i,d] of dates.entries()){
 if(Date.parse(d)-Date.parse(dates[0])!==i*86400000)throw Error('Non-contiguous MVRV')
}
// One byte per day encoded as base64.
const bytes=dates.map(d=>{const [m,f,r]=signals[d];return (m<.7?2:m<1?1:0)+(f===7?4:f<0?8:0)+(r===true?16:r===null?32:0)})
fs.writeFileSync('app/strategy/joint.json',JSON.stringify({start:dates[0],end:dates.at(-1),codes:Buffer.from(bytes).toString('base64')}))
