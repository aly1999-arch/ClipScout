import {spawn} from 'node:child_process'
import {createWriteStream,statSync,renameSync,rmSync} from 'node:fs'
import {pipeline} from 'node:stream/promises'
import {join,dirname} from 'node:path'
import {helix} from './radar.mjs'

export const maxBytes=8*1024**3
export async function receive(stream,dir) {
  const part=join(dir,'incoming.part')
  let size=0
  try{
    await pipeline(stream,async function*(source){
      for await(const chunk of source){
        size+=chunk.length
        if(size>maxBytes) throw Error('8 GiB limit exceeded')
        yield chunk
      }
      if(size<32) throw Error('No media received')
    },createWriteStream(part,{flags:'wx'}))
    renameSync(part,join(dir,'source.mp4'))
  }finally{rmSync(part,{force:true})}
}
export function classify(link,hosts=process.env.MEDIA_HOSTS||''){
  let u
  try{u=new URL(link)}catch{throw Error('Enter a full HTTPS video URL.')}
  if(u.protocol!=='https:'||u.port||u.username||u.password) throw Error('Only standard HTTPS links are supported.')
  if(['youtu.be','youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)){
    const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|live)\/([^/]+)$/)?.[1]
    if(typeof id==='string' && /^[\w-]{11}$/.test(id)) return {kind:'video',url:'https://www.youtube.com/watch?v='+id}
  }
  if(['www.twitch.tv','twitch.tv'].includes(u.hostname)&&/^\/videos\/\d+$/.test(u.pathname)) return {kind:'video',url:'https://www.twitch.tv'+u.pathname}
  if(u.hostname==='clips.twitch.tv' && /^\/[\w-]+$/.test(u.pathname)) return {kind:'twitch',id:u.pathname.slice(1)}
  if(hosts.toLowerCase().split(',').map(s=>s.trim()).includes(u.hostname)) return {kind:'direct',url:u.href}
  throw Error('Use a YouTube video, Twitch VOD, clips.twitch.tv link, or configure MEDIA_HOSTS for this MP4 host.')
}
async function download(url,dir){
  const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(3600000)})
  if(!r.ok||!r.body||Number(r.headers.get('content-length'))>maxBytes) throw Error('MP4 request failed or exceeded 8 GiB. Check access and URL expiry.')
  if(!/^(video\/(mp4|quicktime)|application\/octet-stream)\b/i.test(r.headers.get('content-type')||'')) throw Error('Expected an MP4 download, not a webpage.')
  await receive(r.body,dir)
}
async function downloader(url,dir){
  const args=['--ignore-config','--no-playlist','--no-progress','--no-cache-dir','--no-plugin-dirs','--max-filesize','8G',
    '--match-filter','!is_live & duration <= 14400','--retries','2','--socket-timeout','20',
    '-f','bv[ext=mp4][height<=1080]+ba[ext=m4a]/b[ext=mp4][height<=1080]','--merge-output-format','mp4',
    '-o','download.mp4','--',url]
  if(process.env.FFMPEG) args.unshift('--ffmpeg-location',dirname(process.env.FFMPEG))
  const env=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(path|home|systemroot|temp|tmp|userprofile|localappdata|appdata|pathext|lang)$/i.test(k)))
  await new Promise((ok,fail)=>{
    const child=spawn(process.env.YTDLP||'yt-dlp',args,{cwd:dir,windowsHide:true,timeout:3600000,env,stdio:'ignore'})
    child.on('error',()=>fail(Error('Install yt-dlp or upload a local copy.')))
    child.on('close',code=>code===0?ok():fail(Error('Import failed. Check permissions, duration and yt-dlp installation or upload the original.')))
  })
  const out=join(dir,'download.mp4')
  let size
  try{size=statSync(out).size}catch{throw Error('No supported recording found. Live broadcasts are excluded.')}
  if(!size||size>maxBytes) throw Error('Recording is empty or too large.')
  renameSync(out,join(dir,'source.mp4'))
}
export async function ingest(source,dir){
  if(source.kind==='video') return downloader(source.url,dir)
  if(source.kind==='direct') return download(source.url,dir)
  const {TWITCH_EDITOR_ID:editor_id,TWITCH_EDITOR_TOKEN:token}=process.env
  if(!editor_id || !token) throw Error('Twitch downloads require TWITCH_EDITOR_ID and TWITCH_EDITOR_TOKEN. You can upload the original instead.')
  const [clip]=await helix('clips',{id:source.id},token)
  if(!clip) throw Error('Twitch clip unavailable')
  const [data]=await helix('clips/downloads',{broadcaster_id:clip.broadcaster_id,editor_id,clip_id:clip.id},token)
  const url=data?.landscape_download_url||data?.portrait_download_url
  if(!url || new URL(url).protocol!=='https:') throw Error('No authorized Twitch download returned')
  return download(url,dir)
}
