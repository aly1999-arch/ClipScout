import {test} from 'node:test'
import assert from 'node:assert/strict'
import {settings,measure,research} from './radar.mjs'
import {classify,receive,ingest} from './ingest.mjs'
import {subtitles,pick,transcript,describe} from './scoring.mjs'
import {mkdtempSync,readFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Readable} from 'node:stream'

test('watchlist validates intervals, strips @ and deduplicates',()=>{
  assert.deepEqual(settings({youtube:[' @demo','demo']}).youtube,['demo'])
  assert.throws(()=>settings({minutes:0}))
  assert.throws(()=>settings({twitch:['https://example.org']}))
})
test('video velocity persists between short scans and live deltas stay separate',()=>{
  const now=Date.now(),date=new Date(now-2*3600000)
  const rows=[{key:'yt:1',type:'upload',views:40,date},{key:'live:1',type:'live',views:90,date},{key:'yt:1',type:'upload',views:40,date}]
  const first=measure(rows,{},now)
  assert.equal(first.events.length,2)
  const second=measure(rows,first.previous,now+60000)
  assert.deepEqual(second.events,[])
  rows[0].views=rows[2].views=140
  rows[1].views=78
  const third=measure(rows,second.previous,now+1800000)
  assert.equal(third.list.find(r=>r.type==='upload').recent,200)
  assert.equal(third.list.find(r=>r.type==='live').change,-12)
  assert.equal(measure([{...rows[0],date:new Date(now-73*3600000)}],{},now).list.length,0)
})
test('research integrates live YouTube, Twitch highlights and matching VOD offsets even when chart is unavailable',async t=>{
  const now=Date.now(),date=new Date(now-60000).toISOString()
  Object.assign(process.env,{YOUTUBE_API_KEY:'mock',TWITCH_CLIENT_ID:'mock',TWITCH_CLIENT_SECRET:'mock'})
  t.mock.method(globalThis,'fetch',async link=>{
    const {pathname,searchParams}=new URL(link)
    if(searchParams.has('chart'))return {ok:false,status:403}
    const data={
      '/youtube/v3/channels':{items:[{id:'channel',contentDetails:{relatedPlaylists:{uploads:'list'}}}]},
      '/youtube/v3/playlistItems':{items:[{contentDetails:{videoId:'x'}}]},
      '/youtube/v3/search':{items:[{id:{videoId:'y'}}]},
      '/youtube/v3/videos':{items:[{id:'x',snippet:{publishedAt:date},statistics:{viewCount:'50'}},{id:'y',snippet:{liveBroadcastContent:'live',publishedAt:date},liveStreamingDetails:{concurrentViewers:'12'}}]},
      '/oauth2/token':{access_token:'test',expires_in:3600},
      '/helix/users':{data:[{id:'9',login:'name'}]},
      '/helix/streams':{data:[{id:'1',user_login:'name',viewer_count:10,started_at:date}]},
      '/helix/videos':{data:[{id:'2',published_at:date,view_count:50}]},
      '/helix/clips':{data:[{id:'3',video_id:'2',vod_offset:30,created_at:date,view_count:35}]}
    }[pathname]
    if(!data) throw Error('Unhandled endpoint')
    return {ok:true,json:async()=>data}
  })
  const report=await research({region:'BR',youtube:['abc'],twitch:['name'],liveSearch:true},{},now)
  assert.equal(report.errors.length,1)
  assert.match(report.errors[0],/403/)
  assert.equal(report.list.length,5)
  assert.equal(report.list.find(r=>r.key==='yt:y').views,12)
  assert.deepEqual(report.list.find(r=>r.key==='vod:2').markers,[30])
})
test('imports canonicalize video IDs and restrict third-party hosts',()=>{
  assert.equal(classify('https://youtu.be/abcdefghijk?list=222').url,'https://www.youtube.com/watch?v=abcdefghijk')
  assert.equal(classify('https://www.twitch.tv/videos/123').kind,'video')
  assert.equal(classify('https://clips.twitch.tv/AbC-123').kind,'twitch')
  assert.equal(classify('https://media.example/a.mp4?sig=x','media.example').kind,'direct')
  for(const url of ['http://media.example/a','https://x.media.example/a','https://user@media.example/a','https://youtube.com.evil.example/watch?v=abcdefghijk','https://twitch.tv/streamer'])
    assert.throws(()=>classify(url,'media.example'))
})
test('incomplete transfers and HTML cannot become MP4s',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'ingest-'))
  await assert.rejects(receive(Readable.from([Buffer.alloc(4)]),dir))
  t.mock.method(globalThis,'fetch',async()=>new Response('<html>'))
  await assert.rejects(ingest({kind:'direct',url:'https://media.example/test'},dir))
  assert.deepEqual(readdirSync(dir),[])
  await receive(Readable.from([Buffer.alloc(80)]),dir)
  assert.equal(readFileSync(join(dir,'source.mp4')).length,80)
})
test('timed word output clips partial cues and strips style overrides',()=>{
  const words=transcript({segments:[{words:[{word:'olá',start:1,end:2},{word:' {\\b1}mundo',start:2,end:3}]}]},3)
  const {srt,ass}=subtitles(words,{start:1.5,end:2.7})
  assert.match(srt,/00:00:00,000 --> 00:00:01,200/)
  assert.ok(!ass.includes('{\\b1}'))
  assert.match(ass,/\\c&H/)
  assert.equal(ass.split('Dialogue:').length,3)
  assert.match(describe(words).title,/olá/)
})
test('selection favors motion, crowd markers and clean endings without overlapping',()=>{
  const words=Array.from({length:90},(_,i)=>({start:i,end:i+.95,word:i%15===14?'Done!':'word'+i}))
  const data={volume:words.map(()=>-26),motion:words.map((_,i)=>i>=60?40:0),duration:90}
  const picks=pick(words,data,{target:30,markers:[74],count:2})
  assert.ok(picks[0].reasons.includes('Twitch highlight'))
  assert.ok(picks[0].reasons.includes('Visual action'))
  assert.equal(picks.length,2)
  assert.ok(picks[0].start>=picks[1].end)
  assert.throws(()=>pick([{start:0,end:1,word:'Hi'},{start:32,end:33,word:'Hello'}],data))
})

import {topics} from './topics.mjs'
test('a popular keyword needs more than one creator',()=>{
  const repeated={title:'Amazing finish',creator:'Alice',fresh:true}
  assert.deepEqual(topics([repeated,repeated]),[])
  assert.deepEqual(topics([repeated,{title:'Overtime finish',creator:'Bob'}]),[{word:'finish',count:2,creators:2,fresh:1}])
})
test('editor-authorized Twitch download uses the requested clip only',async t=>{
  Object.assign(process.env,{TWITCH_EDITOR_TOKEN:'local-test',TWITCH_EDITOR_ID:'9',TWITCH_CLIENT_ID:'client'})
  const dir=mkdtempSync(join(tmpdir(),'clip-download-'))
  const endpoints=[]
  t.mock.method(globalThis,'fetch',async(link,init)=>{
    const u=new URL(link)
    endpoints.push(u.pathname)
    if(u.pathname==='/video.mp4'){
      assert.ok(!init.headers?.Authorization)
      return new Response(Buffer.alloc(64),{headers:{'content-type':'video/mp4'}})
    }
    assert.equal(init.headers.Authorization,'Bearer local-test')
    if(u.pathname==='/helix/clips')return Response.json({data:[{id:'abc',broadcaster_id:'11'}]})
    assert.equal(u.searchParams.get('editor_id'),'9')
    assert.equal(u.searchParams.get('broadcaster_id'),'11')
    assert.equal(u.searchParams.get('clip_id'),'abc')
    return Response.json({data:[{landscape_download_url:'https://cdn.example/video.mp4'}]})
  })
  await ingest(classify('https://clips.twitch.tv/abc'),dir)
  assert.deepEqual(endpoints,['/helix/clips','/helix/clips/downloads','/video.mp4'])
})
