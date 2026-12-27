import {spawnSync} from 'node:child_process'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

function check(binary,flag){
  const result=spawnSync(binary,['-hide_banner',flag],{windowsHide:true,timeout:15000,encoding:'utf8'})
  return result.status===0 ? result.stdout : ''
}
function installed(program,flag){
  return spawnSync(program,[flag],{windowsHide:true,timeout:15000,stdio:'ignore'}).status===0
}
export function diagnose(env=process.env){
  const ff=env.FFMPEG||'ffmpeg'
  const filters=check(ff,'-filters')
  const encoders=filters && check(ff,'-encoders')
  const requirements=['ass','loudnorm','boxblur','overlay','scale','crop','split','setsar','format','fps']
  const missing=filters ? requirements.filter(name=>!filters.split('\n').some(row=>row.trim().split(/\s+/)[1]===name)) : ['ffmpeg']
  if(filters) for(const codec of ['libx264','aac']){
    if(!encoders.split('\n').some(row=>row.trim().split(/\s+/)[1]===codec)) missing.push(codec)
  }
  const tools={
    FFmpeg:!missing.length,
    Whisper:installed(env.WHISPER||'whisper','--help'),
    'yt-dlp':installed(env.YTDLP||'yt-dlp','--version'),
    YouTube:!!env.YOUTUBE_API_KEY,
    Twitch:!!(env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET)
  }
  return {tools,missing}
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(existsSync('.env')) process.loadEnvFile('.env')
  const {tools,missing}=diagnose()
  const supported=Number(process.versions.node.split('.')[0])>=22
  console.log('Node',process.version,supported?'OK':'Upgrade to Node 22 or newer')
  console.log('Local rendering:',tools.FFmpeg?'ready':'missing '+missing.join(', ')+'; install a full FFmpeg build')
  console.log('Automatic captions:',tools.Whisper?'Whisper detected':'optional; supply an SRT instead')
  console.log('Platform links:',tools['yt-dlp']?'yt-dlp detected':'optional; upload a local video instead')
  for(const k of ['YouTube','Twitch']) console.log(k,tools[k]?'credentials configured (not tested)':'discovery optional; see settings.example')
  if(!supported || missing.length) process.exitCode=1
  else console.log('Run npm start and choose New clip > Run test render.')
}
