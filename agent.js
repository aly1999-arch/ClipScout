import {spawnSync} from 'node:child_process'
import {readFileSync, writeFileSync, mkdirSync, existsSync} from 'node:fs'
import {resolve,basename,extname} from 'node:path'

export function rank(items, now=Date.now()){
  return items.map(({id,snippet:s,statistics:t,contentDetails:d})=>{
    const hours=(now-Date.parse(s.publishedAt))/3600000
    const [,h,m,sec]=/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d.duration)||[]
    const duration=(+h||0)*3600+(+m||0)*60+(+sec||0)
    return {id,creator:s.channelTitle,title:s.title,hours,duration,
      viewsPerHour:Math.round(Number(t.viewCount)/Math.max(1,hours)),
      url:'https://youtu.be/'+id}
  }).filter(v=>v.hours>=0 && v.hours<=72 && v.duration>180 && Number.isFinite(v.viewsPerHour))
    .sort((a,b)=>b.viewsPerHour-a.viewsPerHour)
}

export async function discover(handles){
  const key=process.env.YOUTUBE_API_KEY
  if(!key) throw Error('Set YOUTUBE_API_KEY in your terminal or use demo.')
  async function api(path,params){
    const url=new URL('https://www.googleapis.com/youtube/v3/'+path)
    url.search=new URLSearchParams({...params,key})
    const res=await fetch(url,{signal:AbortSignal.timeout(20000)})
    if(!res.ok) throw Error(path+' returned HTTP '+res.status+'; check API key and quota.')
    return (await res.json()).items||[]
  }
  const ids=new Set()
  for(const forHandle of handles){
    const [channel]=await api('channels',{part:'contentDetails',forHandle})
    if(!channel){console.warn('Unknown channel',forHandle);continue}
    const playlistId=channel.contentDetails.relatedPlaylists.uploads
    for(const i of await api('playlistItems',{part:'contentDetails',playlistId,maxResults:25}))
      ids.add(i.contentDetails.videoId)
  }
  const part='snippet,statistics,contentDetails'
  if(!handles.length) return rank(await api('videos',{part,chart:'mostPopular',regionCode:process.env.REGION||'BR',maxResults:50}))
  const videos=[], queue=[...ids]
  while(queue.length) videos.push(...await api('videos',{part,id:queue.splice(0,50).join(',')}))
  return rank(videos)
}

const seconds=t=>t.replace(',','.').split(':').reduce((s,n)=>60*s+Number(n),0)
export function parse(srt){
  const cues=srt.trim().split(/\r?\n\s*\r?\n/).map(block=>{
    const lines=block.split(/\r?\n/)
    const i=lines.findIndex(l=>l.includes('-->'))
    if(i<0) throw Error('Expected SRT timestamps')
    const [start,end]=lines[i].trim().split(/\s+-->\s+/).map(seconds)
    const text=lines.slice(i+1).join(' ').replace(/<[^>]*>|[{}\\]/g,'').trim()
    if(!(start>=0 && end>start && text)) throw Error('Invalid SRT cue')
    return {start,end,text}
  })
  return cues.sort((a,b)=>a.start-b.start)
}

export function select(cues){
  const choices=[]
  for(let i=0;i<cues.length;i++){
    const {start,text}=cues[i]
    for(let j=i;j<cues.length;j++){
      const {end}=cues[j], length=end-start
      if(length>55 || (j>i && cues[j].start-cues[j-1].end>3)) break
      if(length<15) continue
      const score=3*Number(/\?|\d|why|how|never|secret|como|por que|nunca|segredo/i.test(text))
        +2*Number(/[.!?]$/.test(cues[j].text))
        +Number(!i || /[.!?]$/.test(cues[i-1].text))-Math.abs(length-32)/10
      choices.push({start,end,score,hook:text,i,j})
    }
  }
  const picks=[]
  for(const c of choices.sort((a,b)=>b.score-a.score)){
    if(picks.every(p=>p.end<=c.start || c.end<=p.start)) picks.push(c)
    if(picks.length===3) break
  }
  return picks
}

function stamp(t){
  const ms=Math.round(t*1000)
  return new Date(ms).toISOString().slice(11,23).replace('.',',')
}
export function captions(cues,p){
  let n=0
  return cues.slice(p.i,p.j+1).flatMap(c=>{
    const words=c.text.split(/\s+/), lines=[]
    for(let k=0;k<words.length;k+=5){
      const time=a=>stamp(c.start-p.start+(c.end-c.start)*Math.min(a/words.length,1))
      lines.push(++n+'\n'+time(k)+' --> '+time(k+5)+'\n'+words.slice(k,k+5).join(' ')+'\n')
    }
    return lines
  }).join('\n')
}
function run(cmd,args,cwd){
  const r=spawnSync(cmd,args,{cwd,stdio:'inherit'})
  if(r.error || r.status!==0) throw Error(cmd+' failed. Check installation and input files.')
}
export function clip(file,sub){
  const src=resolve(file)
  if(!existsSync(src)) throw Error('Missing video '+src)
  const dir=resolve('out',basename(src,extname(src))+'-'+Date.now())
  mkdirSync(dir,{recursive:true})
  if(!sub){
    run('ffmpeg',['-v','error','-i',src,'-vn','-ar','16000','-ac','1','speech.wav'],dir)
    run('whisper',['speech.wav','--model','base','--output_format','srt','--fp16','False'],dir)
    sub=resolve(dir,'speech.srt')
  }
  const cues=parse(readFileSync(sub,'utf8')), picks=select(cues)
  if(!picks.length) throw Error('Need 15-55 seconds of continuous captioned speech.')
  writeFileSync(resolve(dir,'review.json'),JSON.stringify(picks,null,2))
  for(const [index,p] of picks.entries()){
    const name='clip-'+(index+1)
    writeFileSync(resolve(dir,name+'.srt'),captions(cues,p))
    const filter='[0:v]split=2[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:2[bg];[b]scale=1080:1920:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,subtitles='+name+".srt:force_style='Fontname=Arial,Fontsize=16,Bold=1,Outline=2,MarginV=64,MarginL=35,MarginR=35,Alignment=2'[v]"
    run('ffmpeg',['-v','error','-ss',String(p.start),'-i',src,'-t',String(p.end-p.start),'-filter_complex',filter,'-map','[v]','-map','0:a:0','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-af','loudnorm=I=-16:TP=-1.5:LRA=11','-ar','48000','-movflags','+faststart',name+'.mp4'],dir)
  }
  console.log('Review your clips in',dir)
}
