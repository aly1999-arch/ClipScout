import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {Readable,Writable} from 'node:stream'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'

const dir=mkdtempSync(join(tmpdir(),'studio-flow-'))
process.chdir(dir)
process.env.PORT='4185'
const {route}=await import('./studio.mjs')
let token
async function request(url,data,headers={}){
  const binary=Buffer.isBuffer(data)
  const req=Readable.from(data===undefined?[]:[binary?data:Buffer.from(JSON.stringify(data))])
  Object.assign(req,{url,method:binary?'PUT':data===undefined?'GET':'POST',headers:{host:'127.0.0.1:4185','x-studio':token,...headers}})
  const chunks=[]
  const res=new Writable({write(chunk,enc,cb){chunks.push(chunk);cb()}})
  res.setHeader=()=>{}
  res.writeHead=(status,h)=>{res.status=status;res.type=h['Content-Type']}
  const done=once(res,'finish')
  await route(req,res)
  await done
  const bytes=Buffer.concat(chunks)
  return {status:res.status,data:res.type==='application/json'?JSON.parse(bytes):bytes}
}
const state=async()=>(await request('/state')).data
async function ready(id){
  let last
  for(let n=0;n<600;n++){
    const job=(await state()).jobs.find(j=>j.id===id)
    if(last!==job.status)console.log(job.status)
    if(job.phase==='failed')throw Error(job.status)
    if(job.phase==='ready')return job
    last=job.status
    await wait(500)
  }
  throw Error('Timed out')
}
assert.equal((await request('/sample',{})).status,403)
token=(await state()).token
assert.equal((await request('/state',undefined,{host:'outside.test'})).status,403)
assert.equal((await request('/sample',{}, {origin:'https://example.org'})).status,403)
for(const url of ['/','/ui.js','/studio.css'])assert.equal((await request(url)).status,200)
const id=(await request('/sample',{})).data.id
const j=await ready(id)
assert.equal(j.clips.length,1)
const file='/files/'+id+'/clip-1.mp4'
const chunk=await request(file,undefined,{range:'bytes=0-63'})
assert.equal(chunk.status,206)
assert.equal(chunk.data.length,64)
assert.equal((await request('/files/'+id+'/project.json')).status,404)
await request('/review/'+id,{name:'clip-1',decision:'approved'})
await request('/trim/'+id,{start:3,end:6,options:{layout:'center'}})
const edited=await ready(id)
assert.equal(edited.clips.length,2)
assert.equal(edited.clips[0].decision,'approved')
assert.deepEqual((await request(file,undefined,{range:'bytes=0-63'})).data,chunk.data)
const source=join(dir,'out','studio',id,'source.mp4')
const second=(await request('/new',{title:'my upload',permission:true,srt:readFileSync(source.replace('.mp4','.srt'),'utf8')})).data.id
await request('/upload/'+second,readFileSync(source))
assert.equal((await ready(second)).clips.length,1)
console.log('Studio flow passed in',dir)
