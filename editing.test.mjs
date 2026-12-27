import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync,mkdtempSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {makeBrief,readPicks} from './editor.mjs'
import {suggest} from './ollama.mjs'
import {authorize,persist} from './twitch-auth.mjs'
import {verify} from './connections.mjs'
import {validateCaptions} from './subtitle-check.mjs'
import {highlights} from './montage.mjs'
import {transcript} from './scoring.mjs'
import {aiPanel,editorPanel} from './review.js'

const file=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const words=transcript(file('example-captions.srt'),18)
const example=file('example-picks.json')
const brief=makeBrief(words,0,18)
const response=cuts=>JSON.stringify({cuts})
const cut=(first,last)=>({first,last,title:'Title',why:'Reason'})
test('documented AI example maps line IDs to the real source seconds',()=>{
  assert.equal(brief.lines.length,7)
  const [p]=readPicks('\x60\x60\x60json\n'+example+'\n\x60\x60\x60',brief.lines)
  assert.deepEqual([p.start,p.end],[0,15])
  assert.match(p.quote,/spot it/)
  assert.doesNotMatch(p.quote,/footage/)
  assert.deepEqual(readPicks(response([]),brief.lines),[])
  assert.ok(file('AI-GUIDE.md').includes(example.trim()))
})
test('an excerpt is bounded and every line maps to the original recording',()=>{
  const large=Array.from({length:1500},(_,i)=>({start:i,end:i+1,word:'Test.'}))
  const b=makeBrief(large,50,1500)
  assert.equal(b.lines[0].start,50)
  assert.equal(b.lines.length,100)
  assert.throws(()=>makeBrief([],0,18))
  assert.throws(()=>makeBrief(words,-1,18))
  assert.throws(()=>makeBrief(words,19,18))
})
test('invalid, overlapping, implausible and malformed AI results cannot be used',()=>{
  for(const s of ['plain text','null',response([cut('1',2)]),response([cut(0,1)]),response([cut(1,8)]),response([cut(1,3),cut(3,4)]),response([cut(5,5)]),response([{...cut(1,2),title:'x'.repeat(101)}])]){
    assert.throws(()=>readPicks(s,brief.lines))
  }
  assert.throws(()=>readPicks(response([cut(1,1)]),[{start:0,end:120}]))
})
test('Ollama requests a local schema and validates the answer',async()=>{
  const calls=[]
  const picks=await suggest(words,18,{from:0,goal:'Find a tip'},async(url,options)=>{
    assert.equal(new URL(url).origin,'http://127.0.0.1:11434')
    assert.equal(options.redirect,'error')
    calls.push(JSON.parse(options.body))
    return url.endsWith('show')?Response.json({details:{format:'gguf'}}):Response.json({message:{content:example}})
  },'test:latest')
  assert.equal(calls.length,2)
  assert.equal(calls[1].format.properties.cuts.maxItems,3)
  assert.match(calls[1].messages[0].content,/Find a tip/)
  assert.equal(picks[0].end,15)
})
test('remote or unidentified models never get a transcript',async()=>{
  for(const info of [{remote_model:'elsewhere',details:{format:'gguf'}},{}]){
    const calls=[]
    await assert.rejects(suggest(words,18,{from:0},async(url,options)=>{
      calls.push(JSON.parse(options.body))
      return Response.json(info)
    },'test'))
    assert.deepEqual(calls,[{model:'test'}])
  }
})
test('uncaptioned selection includes an action peak and stays within recording bounds',()=>{
  const motion=Array(125).fill(0)
  motion[67]=46
  const picks=highlights({duration:125,motion,volume:Array(125).fill(-60)})
  assert.equal(picks[0].peak,67)
  for(const p of picks){
    assert.ok(p.start>=0&&p.end<=125)
    assert.ok(picks.every(q=>p===q||p.end<=q.start||q.end<=p.start))
  }
})
test('caption corrections use clip-relative timing',()=>{
  const original=file('example-captions.srt')
  assert.equal(validateCaptions(original,18),original)
  assert.throws(()=>validateCaptions(original,4))
  assert.throws(()=>validateCaptions(original.replace('00:00:03,000','00:00:04,000'),18))
  assert.throws(()=>validateCaptions('nonsense',18))
})
test('optional connection check skips absent credentials and suppresses service errors containing keys',async()=>{
  const env={YOUTUBE_API_KEY:'test-credential',TWITCH_CLIENT_ID:'client',TWITCH_CLIENT_SECRET:'secret',OLLAMA_MODEL:'example'}
  assert.deepEqual(await verify({}),[])
  const r=await verify(env,async url=>{
    if(String(url).includes('googleapis'))throw Error(String(url))
    if(String(url).includes('oauth2'))return Response.json({access_token:'secret-token'})
    if(String(url).includes('streams'))return Response.json({data:[]})
    return Response.json({details:{format:'gguf'}})
  })
  assert.deepEqual(r.map(x=>x.ok),[false,true,true])
  assert.doesNotMatch(JSON.stringify(r),/test-credential|secret/)
})
test('Twitch device flow waits, validates owner scope, and keeps existing settings',async()=>{
  const results=[{device_code:'device',user_code:'code',expires_in:90,interval:5},{message:'authorization_pending'},{access_token:'fake-token'},{user_id:'42',client_id:'abc',scopes:['channel:manage:clips']}]
  const value=await authorize('abc','owner',(code,scope)=>{
    assert.equal(code,'code')
    assert.equal(scope,'channel:manage:clips')
  },async url=>{
    assert.equal(new URL(url).origin,'https://id.twitch.tv')
    const reply=results.shift()
    return Response.json(reply,{status:reply.message?400:200})
  },async()=>{})
  const path=join(mkdtempSync(join(tmpdir(),'twitch-test-')),'.env')
  const original='PORT=4350\nTWITCH_EDITOR_TOKEN=old\n'
  writeFileSync(path,original)
  persist(path,original,value)
  assert.equal(readFileSync(path,'utf8'),'PORT=4350\nTWITCH_EDITOR_TOKEN=fake-token\nTWITCH_EDITOR_ID=42\n')
  assert.throws(()=>persist(path,original,value))
})
test('Twitch denies a mismatched app and missing editor permission',async()=>{
  for(const account of [{client_id:'different',scopes:['editor:manage:clips']},{client_id:'abc',scopes:[]}]){
    const responses=[{device_code:'device',user_code:'code',expires_in:60},{access_token:'fake-token'},{...account,user_id:'13'}]
    await assert.rejects(authorize('abc','editor',()=>{},async()=>Response.json(responses.shift()),async()=>{}),/Unexpected account/)
  }
})
test('guide links, UI controls and npm commands stay in sync',()=>{
  const html=file('studio.html')+aiPanel({wordCount:12})+editorPanel()+file('ui.js')
  const commands=JSON.parse(file('package.json')).scripts
  for(const page of ['README.md','CLIPPING.md','SETUP.md','AI-GUIDE.md','CONTRIBUTING.md','AGENTS.md']){
    const doc=file(page)
    for(const match of doc.matchAll(/\]\(([^)#]+)(?:#[^)]+)?\)/g)){
      if(!match[1].startsWith('https://')) assert.ok(existsSync(new URL(match[1],import.meta.url)),match[1])
    }
    for(const match of doc.matchAll(/npm run ([a-z:-]+)/g)) assert.ok(commands[match[1]],match[1])
  }
  for(const match of file('review.js').matchAll(/\$\('(\w+)'\)/g))assert.ok(html.includes('id="'+match[1]+'"'),match[1])
})
