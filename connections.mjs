import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

export async function verify(env,request=fetch){
  const results=[]
  async function check(label,enabled,fn){
    if(!enabled) return
    let last=0
    async function get(url,options={}){
      const res=await request(url,{...options,redirect:'error',signal:AbortSignal.timeout(20000)})
      last=res.status
      if(!res.ok) throw Error()
      return res.json()
    }
    try{
      if(!await fn(get)) throw Error()
      results.push({label,ok:true,message:'verified'})
    }catch{
      results.push({label,ok:false,message:last>=400?'HTTP '+last+' — check access, scopes and quota':last?'check configuration, user, or installed model':'unreachable or incomplete settings'})
    }
  }
  await check('YouTube',env.YOUTUBE_API_KEY,async get=>{
    const url=new URL('https://www.googleapis.com/youtube/v3/videos')
    url.search=new URLSearchParams({part:'id',chart:'mostPopular',maxResults:1,key:env.YOUTUBE_API_KEY})
    return Array.isArray((await get(url)).items)
  })
  const {TWITCH_CLIENT_ID:client_id,TWITCH_CLIENT_SECRET:client_secret,TWITCH_EDITOR_TOKEN:editor,TWITCH_EDITOR_ID:user,OLLAMA_MODEL:model}=env
  await check('Twitch discovery',client_id||client_secret,async get=>{
    if(!client_id||!client_secret) return false
    const auth=await get('https://id.twitch.tv/oauth2/token',{method:'POST',body:new URLSearchParams({client_id,client_secret,grant_type:'client_credentials'})})
    if(!auth.access_token) return false
    const result=await get('https://api.twitch.tv/helix/streams?first=1',{headers:{'Client-Id':client_id,Authorization:'Bearer '+auth.access_token}})
    return Array.isArray(result.data)
  })
  await check('Twitch clip token',editor||user,async get=>{
    if(!client_id||!editor||!user) return false
    const data=await get('https://id.twitch.tv/oauth2/validate',{headers:{Authorization:'OAuth '+editor}})
    return data.user_id===user && data.client_id===client_id && data.scopes?.some(s=>['editor:manage:clips','channel:manage:clips'].includes(s))
  })
  await check('Local Ollama model',model,async get=>{
    if(/cloud/i.test(model))return false
    const info=await get('http://127.0.0.1:11434/api/show',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model})})
    return info.details?.format&&!info.remote_host&&!info.remote_model
  })
  return results
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(existsSync('.env')) process.loadEnvFile('.env')
  const results=await verify(process.env)
  if(!results.length) console.log('No discovery or AI services configured. Local editing is available without accounts.')
  for(const r of results) console.log(r.label,r.message)
  if(results.some(r=>!r.ok)) process.exitCode=1
}
