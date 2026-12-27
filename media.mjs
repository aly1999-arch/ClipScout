import {highlights} from './montage.mjs'
import {copyFileSync,openSync,readSync,closeSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {readFileSync,writeFileSync,existsSync,rmSync,mkdirSync,renameSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {transcript,pick,describe,subtitles} from './scoring.mjs'

const ff=process.env.FFMPEG || 'ffmpeg'
const limit=4*3600
function run(command,args,cwd,maxBuffer=8*1024*1024) {
  const r=spawnSync(command,args,{cwd,maxBuffer,windowsHide:true,timeout:4*3600000})
  if(r.error || r.status!==0) {
    if(r.error?.code==='ENOENT') throw Error('Missing '+command+'. See the installation guide.')
    throw Error(command+' failed: '+(r.error?.code||r.stderr?.toString().slice(-420)||r.status))
  }
  return r.stdout
}
export function isWebM(src){
  const file=openSync(src,'r')
  try{
    const sig=Buffer.alloc(4)
    readSync(file,sig,0,4,0)
    return sig.readUInt32BE(0)===0x1a45dfa3
  }finally{closeSync(file)}
}
const input=src=>['-nostdin','-v','error','-protocol_whitelist','file,pipe','-f',isWebM(src)?'matroska':'mov','-i',src]
export function probe(src){
  const r=spawnSync(ff,['-nostdin','-hide_banner',...input(src).slice(3)],{encoding:'utf8',windowsHide:true,timeout:30000})
  if(r.error?.code==='ENOENT') throw Error('FFmpeg missing. Install FFmpeg with libass and restart.')
  const info=r.stderr||''
  const m=/Duration: (\d+):(\d+):([\d.]+)/.exec(info)
  const v=/Video: ([^,\s]+)[^\r\n]*?\b(\d{2,5})x(\d{2,5})\b/.exec(info)
  if(!m||!v) throw Error('Expected a complete MP4, MOV or WebM with a video track.')
  const duration=+m[1]*3600 + +m[2]*60 + +m[3]
  if(duration<2 || duration>limit+1) throw Error('Use a recording between 2 seconds and 4 hours.')
  return {duration,width:+v[2],height:+v[3],codec:v[1],hasAudio:info.includes('Audio:'),aac:info.includes('Audio: aac')}
}
export function signals(src,duration,hasAudio=true){
  const size=48*27, fps=3
  const frames=run(ff,[...input(src),'-t',String(duration),'-vf','fps=3,scale=48:27,format=gray','-an','-f','rawvideo','pipe:1'],undefined,64*1024*1024)
  // Some WebM headers include trailing time with no decoded frames.
  const decoded=frames.length/size/fps
  if(duration-decoded>.45) duration=decoded
  const motion=Array(Math.ceil(duration)).fill(0)
  let x=0,weight=0
  for(let i=size;i+size<=frames.length;i+=size){
    let change=0
    for(let j=0;j<size;j++){
      const diff=Math.abs(frames[i+j]-frames[i+j-size])
      change+=diff
      if(diff>24){x+=(j%48+.5)*diff;weight+=diff}
    }
    const sec=Math.floor(i/size/fps)
    if(sec<motion.length) motion[sec]=Math.max(motion[sec],Math.round(change/size))
  }
  if(!frames.length) throw Error('Empty video stream')
  if(!hasAudio) return {duration,volume:motion.map(()=>-90),motion,focus:weight?x/weight/48:.5}
  const pcm=run(ff,[...input(src),'-t',String(duration),'-vn','-ar','4000','-ac','1','-f','s16le','pipe:1'],undefined,120*1024*1024)
  if(!pcm.length) throw Error('Empty audio stream')
  const volume=[]
  for(let i=0;i<pcm.length;i+=8000){
    let squared=0
    const bytes=Math.min(pcm.length-i,8000)
    for(let j=0;j<bytes;j+=2) squared+=(pcm.readInt16LE(i+j)/32768)**2
    volume.push(Math.round(10*Math.log10(Math.max(1e-9,squared/(bytes/2)))))
  }
  return {duration,volume,motion,focus:weight?x/weight/48:.5}
}
function transcribe(src,dir){
  const wav=join(dir,'speech.wav')
  try{
    run(ff,[...input(src),'-vn','-ar','16000','-ac','1','-y',wav],dir)
    run(process.env.WHISPER||'whisper',['speech.wav','--model',process.env.WHISPER_MODEL||'base','--output_format','json','--word_timestamps','True','--verbose','False','--fp16','False'],dir,32*1024*1024)
    return JSON.parse(readFileSync(join(dir,'speech.json'),'utf8'))
  }finally{rmSync(wav,{force:true})}
}
export function analyze(src,dir,config={},progress=()=>{}){
  mkdirSync(dir,{recursive:true})
  const info=probe(src)
  progress('Measuring motion and audio')
  const data=signals(src,info.duration,info.hasAudio)
  info.duration=data.duration
  const sidecar=join(dir,'source.srt')
  const clean=config.style==='off'||(!existsSync(sidecar)&&data.volume.every(v=>v<=-85))
  if(!clean) progress(existsSync(sidecar)?'Reading captions':'Transcribing speech')
  const raw=clean?null:existsSync(sidecar)?readFileSync(sidecar,'utf8'):transcribe(src,dir)
  const words=clean?[]:transcript(raw,info.duration)
  writeFileSync(join(dir,'words.json'),JSON.stringify(words))
  let picks, fallback=false
  try{picks=clean?highlights(data,config):pick(words,data,config)}
  catch(error){
    if(!error.message.startsWith('No continuous speech window')) throw error
    fallback=true
    picks=highlights(data,config)
  }
  const report={...info,...describe(words),timing:clean?'No captions':typeof raw==='string'?'Estimated from SRT':'Whisper words',
    fallback,wordCount:words.length,
    focus:data.focus,signals:{volume:data.volume,motion:data.motion},picks}
  writeFileSync(join(dir,'analysis.json'),JSON.stringify(report))
  return report
}
export function render(src,dir,range,name,config={}){
  const {start,end}=range
  const {duration,focus,hasAudio=true,signals}=JSON.parse(readFileSync(join(dir,'analysis.json')))
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>duration+.001||end-start<2||end-start>90.001)
    throw Error('Cut must be 2–90 seconds within the source.')
  let excerpt=[],srt='',ass=''
  if(config.style!=='off'){
    if(config.corrected){
      const corrected=transcript(config.corrected,end-start)
      const result=subtitles(corrected,{start:0,end:end-start},config.style)
      srt=result.srt
      ass=result.ass
      excerpt=corrected
    }else{
      const words=JSON.parse(readFileSync(join(dir,'words.json')))
      excerpt=words.filter(w=>w.start<end&&w.end>start)
      if(excerpt.length){
        const result=subtitles(words,range,config.style)
        srt=result.srt
        ass=result.ass
      }
    }
  }
  if(srt){
    writeFileSync(join(dir,name+'.srt'),srt)
    writeFileSync(join(dir,name+'.ass'),ass)
  }
  const info=describe(excerpt)
  if(range.title||!info.title){
    info.title=range.title||'Highlight at '+start.toFixed(1)+'s'
    info.post=info.title+'\n\n'+info.keywords.slice(0,3).map(k=>'#'+k).join(' ')
  }
  const meta={...range,...info,name,layout:config.layout||'fit',style:srt?config.style||'pulse':'off',corrected:!!config.corrected}
  writeFileSync(join(dir,name+'.txt'),meta.post+'\n')
  const fit='[0:v]split=2[a][b];[a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=9:2,scale=1080:1920[bg];[b]scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2'
  const center=config.layout==='motion'?Math.max(.2,Math.min(.8,focus)):.5
  const crop='[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:iw*'+center+'-ow/2:(ih-oh)/2'
  const filter=(['motion','center'].includes(config.layout)?crop:fit)+',setsar=1'+(srt?',ass='+name+'.ass':'')+'[v]'
  const file=name+'.partial.mp4'
  // Short silent tails can produce non-finite output from loudnorm.
  const quiet=!hasAudio || signals?.volume?.slice(Math.floor(start),Math.ceil(end)).every(db=>db<=-85)
  const silence=hasAudio?[]:['-f','lavfi','-i','anullsrc=channel_layout=stereo:sample_rate=48000']
  run(ff,['-y','-ss',String(start),...input(src),...silence,'-t',String(end-start),'-filter_complex',filter,'-map','[v]','-map',hasAudio?'0:a:0':'1:a:0','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-af',quiet?'anull':'loudnorm=I=-16:TP=-1.5:LRA=11','-c:a','aac','-ar','48000','-movflags','+faststart',file],dir)
  const check=probe(join(dir,file))
  if(check.width!==1080||check.height!==1920||!check.aac||check.codec!=='h264'||Math.abs(check.duration-(end-start))>.45)
    throw Error('Export failed audio, codec, duration or dimensions check.')
  renameSync(join(dir,file),join(dir,name+'.mp4'))
  writeFileSync(join(dir,name+'.json'),JSON.stringify({...meta,check},null,2))
  return meta
}

export function sample(dir){
  copyFileSync(new URL('./example-captions.srt',import.meta.url),join(dir,'source.srt'))
  run(ff,['-nostdin','-v','error','-f','lavfi','-i','testsrc2=size=640x360:rate=15','-f','lavfi','-i','sine=frequency=430:sample_rate=44100','-af',"volume='if(between(t,9,12),0.15,0.025)':eval=frame",'-t','18','-c:v','libx264','-preset','ultrafast','-c:a','aac','-y',resolve(dir,'source.mp4')],dir)
}
