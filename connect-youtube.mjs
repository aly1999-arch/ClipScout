import {readFileSync,writeFileSync,renameSync,existsSync,rmSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'

export async function connect(key,dir,request=fetch){
  key=key?.trim()
  if(!key || !/^[A-Za-z0-9_-]{20,128}$/.test(key)) return 'Check the key. Paste only its value.'
  const path=join(dir,'.env')
  const original=existsSync(path)?readFileSync(path,'utf8'):''
  const url=new URL('https://www.googleapis.com/youtube/v3/videos')
  url.search=new URLSearchParams({part:'id',chart:'mostPopular',maxResults:1,key})
  try{
    const res=await request(url,{redirect:'error',signal:AbortSignal.timeout(20000)})
    if(!res.ok) return 'Google returned HTTP '+res.status+'. Check the key, YouTube Data API v3 access and quota.'
    if(!Array.isArray((await res.json()).items)) return 'Unexpected Google response. Please retry.'
  }catch{return 'Could not reach Google. Check your connection and retry.'}
  const setting='YOUTUBE_API_KEY='+key
  const pattern=/^[ \t]*(?:export[ \t]+)?YOUTUBE_API_KEY[ \t]*=[^\r\n]*/gm
  const next=original.match(pattern)?original.replace(pattern,setting):original+(original&&!original.endsWith('\n')?'\n':'')+setting+'\n'
  const tmp=path+'.'+randomUUID()
  try{
    writeFileSync(tmp,next,{flag:'wx',mode:0o600})
    if((existsSync(path)?readFileSync(path,'utf8'):'')!==original) return 'Configuration changed. Retry.'
    renameSync(tmp,path)
  }finally{rmSync(tmp,{force:true})}
  return null
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const key=process.env.CLIPSCOUT_SETUP_KEY
  delete process.env.CLIPSCOUT_SETUP_KEY
  const problem=await connect(key,import.meta.dirname).catch(()=>'Cannot read or write the local configuration.')
  if(problem){console.error(problem);process.exitCode=1}
  else console.log('YouTube connected. Open the Studio address below and click Scan now.')
}
