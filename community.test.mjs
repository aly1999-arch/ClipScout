import {test} from 'node:test'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {connect} from './connect-youtube.mjs'
import {settings,research} from './radar.mjs'
import {diagnose} from './doctor.mjs'

test('new installs have no personal watchlist and old region settings still work',()=>{
  const fresh=settings()
  assert.deepEqual(fresh.youtube,[])
  assert.deepEqual(fresh.twitch,[])
  assert.equal(fresh.language,'')
  assert.equal(fresh.auto,false)
  assert.equal(settings({region:'BR',language:'pt'}).region,'BR')
  assert.equal(settings({region:'us, GB, BR,US'}).region,'US,GB,BR')
  for(const region of ['USA','',null,'BR,,GB','GB,US,MX,BR,DE,JP'])
    assert.throws(()=>settings({region}))
})
test('cross-region charts deduplicate, preserve provenance and tolerate a failed country',async t=>{
  const now=Date.now()
  process.env.YOUTUBE_API_KEY='mock'
  delete process.env.TWITCH_CLIENT_ID
  const calls=[]
  t.mock.method(globalThis,'fetch',async url=>{
    const region=url.searchParams.get('regionCode')
    calls.push(region)
    if(region==='DE') return new Response(null,{status:403})
    return Response.json({items:[{id:'same',snippet:{publishedAt:new Date(now-3600000).toISOString()},statistics:{viewCount:'50'}}]})
  })
  const r=await research({region:'US,DE,BR,US'},{},now)
  assert.deepEqual(calls,['US','DE','BR'])
  assert.equal(r.list.length,1)
  assert.deepEqual(r.list[0].regions,['US','BR'])
  assert.equal(r.list[0].views,50)
  assert.equal(r.events.length,1)
  assert.ok(r.errors.some(e=>e.includes('DE')&&e.includes('403')))
})
test('verified credentials preserve other settings and failed verification leaves the file unchanged',async()=>{
  const d=mkdtempSync(join(tmpdir(),'scout-setup-'))
  const file=join(d,'.env'),key='fake-for-unit-testing-only'
  const original='PORT=4234\r\nYOUTUBE_API_KEY=\r\nWATCH_INBOX=0\r\n'
  writeFileSync(file,original)
  for(const request of [async()=>new Response(null,{status:403}),async()=>{throw Error('offline')}]){
    assert.ok(await connect(key,d,request))
    assert.equal(readFileSync(file,'utf8'),original)
  }
  assert.equal(await connect(key,d,async(url,options)=>{
    assert.equal(url.origin,'https://www.googleapis.com')
    assert.equal(options.redirect,'error')
    return Response.json({items:[]})
  }),null)
  assert.equal(readFileSync(file,'utf8'),original.replace('KEY=','KEY='+key))
  assert.deepEqual(readdirSync(d),['.env'])
})
test('setup diagnostics never return credential values',()=>{
  const missing='clipscout-tool-not-installed'
  const {tools}=diagnose({WHISPER:missing,YTDLP:missing,FFMPEG:missing,YOUTUBE_API_KEY:'private-example'})
  assert.deepEqual(tools,{FFmpeg:false,Whisper:false,'yt-dlp':false,YouTube:true,Twitch:false})
})
