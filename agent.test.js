import {test} from 'node:test'
import assert from 'node:assert/strict'
import {select,parse,rank,captions,discover} from './agent.js'
const now=Date.now()
const video=(id,age,views,duration='PT12M')=>({id,snippet:{publishedAt:new Date(now-age*3600000)},statistics:{viewCount:views},contentDetails:{duration}})
test('fresh long uploads ranked by hourly views',()=>{
  assert.deepEqual(rank([video('old',75,90000),video('slow',20,2000),video('fast',2,900),video('short',1,9000,'PT50S')],now).map(x=>x.id),['fast','slow'])
})
test('nonoverlapping clips',()=>{
  const picks=select(Array.from({length:30},(_,i)=>({start:i*4,end:i*4+4,text:'How?'})))
  assert.equal(picks.length,3)
  for(const p of picks) assert.ok(p.end-p.start<=55 && p.end-p.start>=15 && picks.every(q=>p===q||q.end<=p.start||q.start>=p.end))
})
test('long silence breaks clips',()=>assert.deepEqual(select([{start:0,end:9,text:'a'},{start:16,end:25,text:'b'}]),[]))
test('SRT resets to zero and splits at five words',()=>{
  const c=parse('1\r\n00:01:05,500 --> 00:01:23,500\r\nComo fazer isso em casa hoje?')
  const split=parse(captions(c,select(c)[0]))
  assert.deepEqual(split.map(s=>[s.start,s.end]),[[0,15],[15,18]])
})
test('mock creator discovery resolves playlist and deduplicates',async t=>{
  process.env.YOUTUBE_API_KEY='mock'
  const replies=[[{contentDetails:{relatedPlaylists:{uploads:'list'}}}],[{contentDetails:{videoId:'a'}},{contentDetails:{videoId:'a'}}],[video('a',1,77)]]
  const stub=t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>({items:replies.shift()})}))
  assert.equal((await discover(['@test']))[0].id,'a')
  assert.equal(stub.mock.calls[2].arguments[0].searchParams.get('id'),'a')
})
