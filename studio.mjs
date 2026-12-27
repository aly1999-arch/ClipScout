import {isWebM} from './media.mjs'
import {suggest} from './ollama.mjs'
import {validateCaptions} from './subtitle-check.mjs'
import {createServer} from 'node:http'
import {diagnose} from './doctor.mjs'
import {fork} from 'node:child_process'
import {createReadStream,mkdirSync,existsSync,readFileSync,writeFileSync,renameSync,statSync,readdirSync,copyFileSync,rmSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {settings,research} from './radar.mjs'
import {classify,maxBytes,receive} from './ingest.mjs'
const here=fileURLToPath(new URL('.',import.meta.url))
if(existsSync('.env')) process.loadEnvFile('.env')
const port=Number(process.env.PORT||4173)
const root=resolve('out','studio'), host='127.0.0.1:'+port
const token=randomUUID()
mkdirSync(root,{recursive:true})
const load=(file,fallback)=>existsSync(file)?JSON.parse(readFileSync(file,'utf8')):fallback
function save(file,data){
  writeFileSync(file+'.tmp',JSON.stringify(data))
  renameSync(file+'.tmp',file)
}
const file=k=>join(root,k+'.json')
const folder=id=>join(root,id)
const manifest=j=>join(folder(j.id),'project.json')
let config=settings(load(file('config'),{}))
let radar=load(file('radar'),{list:[],events:[],errors:[],previous:{},at:0})
const jobs=new Map(),queue=[]
let thinking=false
let active,scanning=false,ingesting=0,nextScan=Date.now()
const pending=j=>['queued','running','receiving'].includes(j.phase)
function update(j,patch){
  Object.assign(j,patch)
  save(manifest(j),j)
}
for(const id of readdirSync(root)){
  if(!/^[a-f0-9-]{36}$/.test(id)) continue
  const job=load(manifest({id}),null)
  if(!job||job.id!==id) continue
  if(pending(job)) update(job,{phase:'failed',status:'Interrupted. Retry if the source was saved.'})
  jobs.set(id,job)
}
const {tools}=diagnose()

async function scan(){
  if(scanning) return
  scanning=true
  try{
    const result=await research(config,radar.previous)
    result.events=[...result.events,...radar.events].filter(e=>Date.now()-e.at<96*3600000).slice(0,100)
    radar=result
    save(file('radar'),radar)
  }catch(e){radar.errors=[e.message]}
  finally{scanning=false;nextScan=Date.now()+config.minutes*60000}
}
function validateOptions(o={}){
  const {count=3,target=32,layout='fit',style='pulse'}=o
  if(!Number.isInteger(count)||count<1||count>10||!Number.isInteger(target)||target<15||target>55||
    !['center','motion','fit'].includes(layout)||!['pulse','plain','off'].includes(style)) throw Error('Check export settings.')
  return {count,target,layout,style,reviewFirst:o.reviewFirst===true}
}
function project(title,options={},extra={}){
  const j={id:randomUUID(),created:Date.now(),title:String(title||'Recording').slice(0,160),options:validateOptions(options),
    phase:'receiving',status:'Waiting for source',clips:[],...extra}
  mkdirSync(folder(j.id))
  jobs.set(j.id,j)
  update(j,{})
  return j
}
function work(){
  if(active||!queue.length) return
  const {j,source,trim,options}=queue.shift()
  update(j,{phase:'running',status:'Starting'})
  const child=fork(join(here,'worker.mjs'),[],{windowsHide:true})
  active=child
  child.on('message',m=>{
    if(m.done) update(j,{phase:'ready',status:'Ready for review'})
    else if(m.error) update(j,{phase:'failed',status:m.error})
    else if(m.clip) update(j,{clips:[...j.clips,m.clip]})
    else if(m.report) update(j,{report:m.report})
    else if(m.status) update(j,{status:m.status})
  })
  child.on('error',e=>update(j,{phase:'failed',status:e.message}))
  child.on('close',()=>{
    if(j.phase==='running') update(j,{phase:'failed',status:'Worker stopped. Check memory and free disk space.'})
    active=null
    work()
  })
  child.send({dir:folder(j.id),offset:j.clips.length,source,trim,options:options||j.options})
}
function enqueue(j,source,trim,options){
  update(j,{phase:'queued',status:'Queued'})
  queue.push({j,source,trim,options})
  work()
}
const seen=new Map()
function inbox(){
  if(process.env.WATCH_INBOX!=='1'||!existsSync('inbox')||active||queue.length) return
  for(const entry of readdirSync('inbox',{withFileTypes:true})){
    if(!entry.isFile()||!/\.(mp4|mov|webm)$/i.test(entry.name)) continue
    const src=resolve('inbox',entry.name),srt=src.slice(0,src.lastIndexOf('.'))+'.srt',st=statSync(src)
    const signature=[entry.name,st.size,st.mtimeMs,existsSync(srt)?statSync(srt).mtimeMs:0].join('|')
    if([...jobs.values()].some(j=>j.signature===signature)||!st.size||st.size>maxBytes) continue
    if(seen.get(src)!==signature){seen.set(src,signature);continue}
    if(!existsSync(srt)&&!tools.Whisper) continue
    const j=project(entry.name,{},{signature})
    try{
      copyFileSync(src,join(folder(j.id),'source.mp4'))
      if(existsSync(srt)) copyFileSync(srt,join(folder(j.id),'source.srt'))
      enqueue(j)
    }catch(e){update(j,{phase:'failed',status:e.message})}
    break
  }
}
const isMain=process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)
const ticker=setInterval(()=>{
  if(!isMain) return
  if(config.auto && Date.now()>=nextScan) void scan()
  try{inbox()}catch(e){console.error('Inbox:',e.message)}
},15000)
ticker.unref()
if(isMain && config.auto) void scan()

async function body(req){
  const parts=[]
  let size=0
  for await(const part of req){
    size+=part.length
    if(size>5*1024*1024) throw Error('Captions exceed 5 MiB')
    parts.push(part)
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8')||'{}')
}
function send(res,data,status=200){
  res.writeHead(status,{'Content-Type':'application/json'})
  res.end(JSON.stringify(data))
}
function stream(req,res,path){
  const size=statSync(path).size
  const ext=path.split('.').pop()
  const type=ext==='mp4'&&isWebM(path)?'video/webm':{mp4:'video/mp4',html:'text/html; charset=utf-8',md:'text/plain; charset=utf-8',css:'text/css',js:'text/javascript',mjs:'text/javascript',json:'application/json',txt:'text/plain; charset=utf-8',srt:'application/x-subrip'}[ext]
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
  const start=range?Number(range[1]):0,end=range?.[2]?Math.min(size-1,Number(range[2])):size-1
  if(start>end) return send(res,{error:'Invalid range'},416)
  const headers={'Content-Type':type,'Content-Length':end-start+1,'Accept-Ranges':'bytes'}
  if(range) headers['Content-Range']='bytes '+start+'-'+end+'/'+size
  res.writeHead(range?206:200,headers)
  const reader=createReadStream(path,{start,end})
  res.on('close',()=>reader.destroy())
  reader.on('error',()=>res.destroy()).pipe(res)
}
function sidecar(j,srt){
  if(srt) writeFileSync(join(folder(j.id),'source.srt'),String(srt))
}

export async function route(req,res){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cross-Origin-Resource-Policy','same-origin')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
  if(req.headers.host!==host||(req.headers.origin && req.headers.origin!=='http://'+host)) return send(res,{},403)
  const path=req.url.split('?')[0]
  const [,action,id,name]=path.split('/')
  const j=jobs.get(id)
  if(req.method==='GET'){
    if(['/guides/example-captions.srt','/guides/example-picks.json'].includes(path))return stream(req,res,join(here,id))
    if(path==='/guide')return stream(req,res,join(here,'help.html'))
    if(path==='/help.js')return stream(req,res,join(here,'help.js'))
    if(['/guides/SETUP.md','/guides/AI-GUIDE.md','/guides/CLIPPING.md'].includes(path))return stream(req,res,join(here,id))
    if(path==='/') return stream(req,res,join(here,'studio.html'))
    if(['/studio.css','/ui.js','/editor.mjs','/review.js'].includes(path)) return stream(req,res,join(here,action))
    if(path==='/state'){
      const {previous,...feed}=radar
      const projects=[...jobs.values()].sort((a,b)=>b.created-a.created).map(job=>({...job,hasSource:existsSync(join(folder(job.id),'source.mp4'))}))
      return send(res,{config,feed,jobs:projects,tools,ollama:!!process.env.OLLAMA_MODEL,scanning,nextScan,token,inbox:process.env.WATCH_INBOX==='1'})
    }
    if(action==='files' && j && /^(source\.mp4|words\.json|analysis\.json|clip-\d+\.(mp4|srt|txt|json))$/.test(name))
      return stream(req,res,join(folder(id),name))
    return send(res,{},404)
  }
  if(req.headers['x-studio']!==token) return send(res,{},403)
  if(req.method==='PUT' && action==='upload' && j?.phase==='receiving' && j.status==='Waiting for source'){
    if(ingesting>=2) throw Error('Two uploads are already in progress.')
    update(j,{status:'Uploading'})
    ingesting++
    try{await receive(req,folder(j.id));enqueue(j);return send(res,{id})}
    catch(e){update(j,{phase:'failed',status:e.message});throw e}
    finally{ingesting--}
  }
  if(req.method!=='POST') return send(res,{},405)
  const data=await body(req)
  if(path==='/settings'){
    config=settings(data);save(file('config'),config)
    nextScan=Date.now()+config.minutes*60000
  }else if(path==='/scan') void scan()
  else if(path==='/sample'){
    const sample=project('Studio test · 18 seconds',data.options)
    enqueue(sample,{kind:'sample'})
    return send(res,{id:sample.id})
  }else if(path==='/new'){
    if(data.permission!==true) throw Error('Confirm permission to edit the recording.')
    if(queue.length>=20) throw Error('Queue full')
    if(data.srt&&data.options?.style==='off') throw Error('Enable captions or clear the SRT before importing.')
    if(!data.srt && data.options?.style!=='off' && !tools.Whisper) throw Error('Add SRT, install Whisper, or choose No captions.')
    const source=data.link?classify(data.link):null
    const match=source&&radar.list.find(r=>(source.kind==='video'&&r.url===source.url)||(source.kind==='twitch'&&r.key==='clip:'+source.id))
    if(match?.type==='live') throw Error('Wait for a finished recording.')
    const title=match?.title||(source?'Imported recording':data.title)
    const job=project(title,data.options,{credit:match?.creator,reference:match?.url|| (source?.kind==='video'?source.url:undefined),permissionAt:Date.now()})
    if(match?.markers) job.options.markers=match.markers
    sidecar(job,data.srt)
    if(source) enqueue(job,source)
    return send(res,{id:job.id})
  }else if(j && action==='remove' && (!pending(j)||j.status==='Waiting for source') && data.confirm===id){
    rmSync(folder(j.id),{recursive:true})
    jobs.delete(j.id)
  }else if(j&&!pending(j)){
    if(action==='suggest'&&j.report){
      if(thinking) throw Error('Wait for the current Ollama request to finish.')
      thinking=true
      try{
        const words=load(join(folder(id),'words.json'),[])
        const picks=await suggest(words,j.report.duration,data)
        return send(res,{picks})
      }finally{thinking=false}
    }else if(action==='trim'&&j.report){
      const {start,end}=data
      if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>j.report.duration||end-start<2||end-start>90) throw Error('Enter 2–90 seconds inside the video.')
      const options=validateOptions(data.options)
      const title=String(data.title||'').trim().replace(/[\u0000-\u001f]/g,' ').slice(0,100)
      if(data.corrected){
        if(options.style==='off') throw Error('Choose a caption style for corrected subtitles.')
        options.corrected=validateCaptions(data.corrected,end-start)
      }
      enqueue(j,null,{start,end,title},options)
    }else if(action==='retry'&&existsSync(join(folder(id),'source.mp4'))){
      sidecar(j,data.srt)
      enqueue(j)
    }else if(action==='review'){
      const clip=j.clips.find(c=>c.name===data.name)
      if(!clip || !['approved','rejected','pending'].includes(data.decision)) throw Error('Unknown review state.')
      clip.decision=data.decision
      update(j,{})
    }else throw Error('Unavailable operation.')
  }else throw Error('Project missing or in progress.')
  send(res,{ok:true})
}
const server=createServer({requestTimeout:3600000},(req,res)=>{
  route(req,res).catch(e=>{if(!res.headersSent) send(res,{error:e.message},400);else res.destroy()})
})
if(isMain) server.listen(port,'127.0.0.1',()=>console.log('ClipScout ready at http://'+host))
