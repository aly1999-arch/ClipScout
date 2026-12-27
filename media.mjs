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
const input=src=>['-nostdin','-v','error','-protocol_whitelist','file,pipe','-f','mov','-i',src]
export function probe(src){
  const r=spawnSync(ff,['-nostdin','-hide_banner',...input(src).slice(3)],{encoding:'utf8',windowsHide:true,timeout:30000})
  if(r.error?.code==='ENOENT') throw Error('FFmpeg missing. Install FFmpeg with libass and restart.')
  const info=r.stderr||''
  const m=/Duration: (\d+):(\d+):([\d.]+)/.exec(info)
  const v=/Video: ([^,\s]+)[^\r\n]*?\b(\d{2,5})x(\d{2,5})\b/.exec(info)
  if(!m||!v||!info.includes('Audio:')) throw Error('Expected a complete MP4 or MOV with video and audio.')
  const duration=+m[1]*3600 + +m[2]*60 + +m[3]
  if(duration<2 || duration>limit+1) throw Error('Use a recording between 2 seconds and 4 hours.')
  return {duration,width:+v[2],height:+v[3],codec:v[1],aac:info.includes('Audio: aac')}
}
export function signals(src,duration){
  const size=48*27, fps=3
  const frames=run(ff,[...input(src),'-t',String(duration),'-vf','fps=3,scale=48:27,format=gray','-an','-f','rawvideo','pipe:1'],undefined,64*1024*1024)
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
  const pcm=run(ff,[...input(src),'-t',String(duration),'-vn','-ar','4000','-ac','1','-f','s16le','pipe:1'],undefined,120*1024*1024)
  if(!frames.length||!pcm.length) throw Error('Empty video or audio stream')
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
  const data=signals(src,info.duration)
  const sidecar=join(dir,'source.srt')
  progress(existsSync(sidecar)?'Reading captions':'Transcribing speech')
  const raw=existsSync(sidecar)?readFileSync(sidecar,'utf8'):transcribe(src,dir)
  const words=transcript(raw,info.duration)
  writeFileSync(join(dir,'words.json'),JSON.stringify(words))
  const picks=pick(words,data,config)
  const report={...info,...describe(words),timing:typeof raw==='string'?'Estimated from SRT':'Whisper words',
    focus:data.focus,signals:{volume:data.volume,motion:data.motion},picks}
  writeFileSync(join(dir,'analysis.json'),JSON.stringify(report))
  return report
}
export function render(src,dir,range,name,config={}){
  const {start,end}=range
  const {duration,focus}=JSON.parse(readFileSync(join(dir,'analysis.json')))
  if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>duration+.001||end-start<2||end-start>90.001)
    throw Error('Cut must be 2–90 seconds within the source.')
  const words=JSON.parse(readFileSync(join(dir,'words.json')))
  const excerpt=words.filter(w=>w.start<end&&w.end>start)
  if(!excerpt.length) throw Error('This cut contains no captions.')
  const {srt,ass}=subtitles(words,range,config.style)
  writeFileSync(join(dir,name+'.srt'),srt)
  writeFileSync(join(dir,name+'.ass'),ass)
  const meta={...range,...describe(excerpt),name,layout:config.layout||'fit',style:config.style||'pulse'}
  writeFileSync(join(dir,name+'.txt'),meta.post+'\n')
  const fit='[0:v]split=2[a][b];[a]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,boxblur=9:2,scale=1080:1920[bg];[b]scale=1080:1920:force_original_aspect_ratio=decrease:force_divisible_by=2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2'
  const center=config.layout==='motion'?Math.max(.2,Math.min(.8,focus)):.5
  const crop='[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:iw*'+center+'-ow/2:(ih-oh)/2'
  const filter=(['motion','center'].includes(config.layout)?crop:fit)+',setsar=1,ass='+name+'.ass[v]'
  const file=name+'.partial.mp4'
  run(ff,['-y','-ss',String(start),...input(src),'-t',String(end-start),'-filter_complex',filter,'-map','[v]','-map','0:a:0','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-af','loudnorm=I=-16:TP=-1.5:LRA=11','-c:a','aac','-ar','48000','-movflags','+faststart',file],dir)
  const check=probe(join(dir,file))
  if(check.width!==1080||check.height!==1920||!check.aac||check.codec!=='h264'||Math.abs(check.duration-(end-start))>.45)
    throw Error('Export failed audio, codec, duration or dimensions check.')
  renameSync(join(dir,file),join(dir,name+'.mp4'))
  writeFileSync(join(dir,name+'.json'),JSON.stringify({...meta,check},null,2))
  return meta
}

export function sample(dir){
  const lines=['How do you hide a cut in plain sight?', 'Wait until the camera starts moving.',
    'Cut right in the middle of that motion.', 'The second shot continues in the same direction.',
    'Watch again. Did you spot it?', 'Now try it on your own footage!']
  const stamp=n=>'00:00:'+String(n).padStart(2,'0')+',000'
  writeFileSync(join(dir,'source.srt'),lines.map((s,i)=>(i+1)+'\n'+stamp(i*3)+' --> '+stamp(i*3+3)+'\n'+s).join('\n\n'))
  run(ff,['-nostdin','-v','error','-f','lavfi','-i','testsrc2=size=640x360:rate=15','-f','lavfi','-i','sine=frequency=430:sample_rate=44100','-af',"volume='if(between(t,9,12),0.15,0.025)':eval=frame",'-t','18','-c:v','libx264','-preset','ultrafast','-c:a','aac','-y',resolve(dir,'source.mp4')],dir)
}
