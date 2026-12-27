import {readFileSync,writeFileSync,renameSync,rmSync,existsSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {setTimeout as wait} from 'node:timers/promises'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

export async function authorize(client_id,role,show,request=fetch,sleep=wait){
  if(!client_id||!['owner','editor'].includes(role)) throw Error('Choose a role and set TWITCH_CLIENT_ID.')
  const scopes=role==='owner'?'channel:manage:clips':'editor:manage:clips'
  async function post(path,params){
    const response=await request('https://id.twitch.tv/oauth2/'+path,{method:'POST',body:new URLSearchParams(params),redirect:'error',signal:AbortSignal.timeout(15000)})
    const data=await response.json()
    if(response.ok||['authorization_pending','slow_down'].includes(data.message))return data
    throw Error('Twitch did not approve this request.')
  }
  const device=await post('device',{client_id,scopes})
  if(!device.device_code||!device.user_code||!(device.expires_in>0)) throw Error('No activation code.')
  show(device.user_code,scopes)
  const deadline=Date.now()+Math.min(device.expires_in,1800)*1000
  let interval=Math.max(5,Number(device.interval)||5)
  while(Date.now()<deadline){
    await sleep(interval*1000)
    if(Date.now()>=deadline) break
    const data=await post('token',{client_id,scopes,device_code:device.device_code,grant_type:'urn:ietf:params:oauth:grant-type:device_code'})
    if(data.message==='slow_down') interval+=5
    if(!data.access_token) continue
    const res=await request('https://id.twitch.tv/oauth2/validate',{headers:{Authorization:'OAuth '+data.access_token},signal:AbortSignal.timeout(15000),redirect:'error'})
    if(!res.ok) throw Error('Validation failed.')
    const account=await res.json()
    if(account.client_id!==client_id||!account.scopes?.includes(scopes)||!/^\d+$/.test(account.user_id)||!/^[a-zA-Z0-9_.-]+$/.test(data.access_token)) throw Error('Unexpected account or permission.')
    return {TWITCH_EDITOR_ID:account.user_id,TWITCH_EDITOR_TOKEN:data.access_token}
  }
  throw Error('Activation expired.')
}

export function persist(file,original,entries){
  let text=original
  for(const key of ['TWITCH_EDITOR_ID','TWITCH_EDITOR_TOKEN']){
    const pattern=new RegExp('^[ \\t]*(?:export[ \\t]+)?'+key+'[ \\t]*=[^\\r\\n]*','gm')
    const setting=key+'='+entries[key]
    text=text.match(pattern)?text.replace(pattern,setting):text.trimEnd()+'\n'+setting+'\n'
  }
  const tmp=file+'.'+randomUUID()
  try{
    writeFileSync(tmp,text,{flag:'wx',mode:0o600})
    if(readFileSync(file,'utf8')!==original) throw Error('Configuration changed.')
    renameSync(tmp,file)
  }finally{rmSync(tmp,{force:true})}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const role=process.argv[2]
  if(!existsSync('.env')||!['owner','editor'].includes(role)){
    console.error('Create .env with TWITCH_CLIENT_ID and run npm run twitch:authorize -- owner or npm run twitch:authorize -- editor.')
    process.exitCode=1
  }else{
    try{
      const original=readFileSync('.env','utf8')
      process.loadEnvFile('.env')
      const entries=await authorize(process.env.TWITCH_CLIENT_ID,role,(code,scope)=>{
        console.log('Optional Twitch permission:',scope)
        console.log('Visit https://www.twitch.tv/activate and enter',code,'only on Twitch. Approve only your own app. Press Ctrl+C to cancel.')
      })
      persist('.env',original,entries)
      console.log('Saved the validated editor ID and access token in .env. Restart Studio. Repeat authorization when the token expires.')
    }catch{
      console.error('Authorization failed or expired. Check Twitch app settings, network, permissions and .env. No new credentials saved.')
      process.exitCode=1
    }
  }
}
