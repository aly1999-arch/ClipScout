import {parse} from './agent.js'

const plain = s => s.replace(/\{\\[^}]*\}/g,"").replace(/<[^>]*>|[{}\\\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim()
const clamp = (v,a,b) => Math.max(a,Math.min(b,v))
const endMark = /[.!?…]["'”’]*$/
const hook = /[?!]|\d|\b(why|how|never|secret|watch|wait|imagine|actually|impossible|como|por que|olha|espera|nunca|segredo|imagina|impossível)\b/i
const payoff = /\b(until|finally|won|lost|turns out|instead|actually|consegui|ganhei|perdi|finalmente|resultado|só que|então)\b|!/i

export function transcript(input, duration) {
  const cues = typeof input==='string' ? parse(input.replace(/\{\\[^}]*\}/g,"")) : input.segments
  const words=[]
  for(const cue of cues) {
    const items=cue.words?.length ? cue.words : [cue]
    for(const item of items) {
      const text=plain(item.word ?? item.text)
      if(!text || !(item.start>=0 && item.end>item.start)) continue
      const parts=text.split(' ')
      const d=(item.end-item.start)/parts.length
      for(const [i,word] of parts.entries()){
        const start=Math.max(words.at(-1)?.end||0,Number(item.start)+i*d)
        const end=Math.min(duration,Number(item.start)+(i+1)*d)
        if(end-start>=.01) words.push({start,end,word})
      }
    }
  }
  if(!words.length) throw Error('No speech in range. Supply a timed SRT for this video.')
  return words
}

// Use prefix sums to query frame transitions, loud moments and VOD markers in constant time.
function series(values,transform) {
  const prefix=[0]
  for(const v of values) prefix.push(prefix.at(-1)+transform(v))
  return (a,b)=>prefix[Math.min(values.length,Math.ceil(b))]-prefix[Math.min(values.length,Math.floor(a))]
}
export function pick(words, signals, {count=3,target=32,markers=[]}={}) {
  const {volume,motion,duration}=signals
  const sorted=volume.filter(v=>v>-70).sort((a,b)=>a-b)
  const floor=sorted[Math.floor(sorted.length*.5)]??-40
  const loud=series(volume,v=>clamp((v-floor)/8,0,1))
  const cuts=series(motion,v=>clamp(v/32,0,1))
  const quiet=series(volume,v=>Number(v<-50))
  const votes=Array(Math.ceil(duration)).fill(0)
  for(const m of markers) if(m>=0 && m<duration) votes[Math.floor(m)]++
  const applause=series(votes,v=>v)
  const min=Math.min(15,duration*.8), max=Math.min(59,duration)
  const choices=[]
  let last=-Infinity
  for(let i=0;i<words.length;i++){
    const a=words[i]
    const boundary=!i || endMark.test(words[i-1].word) || a.start-words[i-1].end>.55
    if(!boundary && a.start-last<4) continue
    last=a.start
    const start=Math.max(0,a.start-.12,words[i-1]?.end||0)
    const opener=words.slice(i,i+8).map(w=>w.word).join(' ')
    let best
    for(let j=i;j<words.length;j++){
      const w=words[j], next=words[j+1]
      if(j>i && w.start-words[j-1].end>4) break
      if(w.end-start>max+.001) break
      const end=Math.min(duration,next?.start??duration,w.end+.25,start+max), length=end-start
      if(length<min) continue
      const ends=endMark.test(w.word)||!next||next.start-w.end>.55
      const reasons=[]
      let score=38-Math.abs(length-target)*.85-quiet(start,end)/length*25
      function add(n,label){score+=n;reasons.push(label)}
      if(boundary) add(6,'Clean opening')
      if(ends) add(9,'Complete ending')
      if(hook.test(opener)) add(11,'Hook')
      if(payoff.test(words.slice(Math.max(i,j-9),j+1).map(x=>x.word).join(' '))) add(7,'Payoff')
      if(applause(start,end)) add(14,'Twitch highlight')
      const energy=loud(start,end)/length, action=cuts(start,end)/length
      score+=Math.min(12,energy*27)+Math.min(10,action*21)
      if(energy>.18) reasons.push('Voice peaks')
      if(action>.2) reasons.push('Visual action')
      if(!best || score>best.score) best={start,end,i,j,score,reasons}
    }
    if(best) choices.push(best)
  }
  const picks=[]
  for(const c of choices.sort((a,b)=>b.score-a.score)){
    if(picks.some(p=>p.start<c.end && p.end>c.start)) continue
    const opening=words.slice(c.i,c.j+1).slice(0,12).map(x=>x.word).join(' ')
    if(picks.some(p=>p.opening===opening)) continue
    picks.push({...c,score:clamp(Math.round(c.score),0,100),opening})
    if(picks.length>=count) break
  }
  if(!picks.length) throw Error('No continuous speech window. Try a transcript with fewer long gaps.')
  return picks
}

const stop=new Set('this that with from have about what when just they your then into there como para mais você isso esse essa porque pelo pela sobre muito aqui'.split(' '))
export function describe(words){
  const text=words.map(w=>w.word).join(' ')
  const freq=new Map()
  for(const token of text.toLowerCase().match(/[\p{L}\d]{4,}/gu)||[]){
    if(!stop.has(token)) freq.set(token,(freq.get(token)||0)+1)
  }
  const keywords=[...freq.keys()].sort((a,b)=>freq.get(b)-freq.get(a)).slice(0,5)
  const lines=text.split(/(?<=[!?.])\s+/).map((s,i)=>({s,i,score:keywords.filter(k=>s.toLowerCase().includes(k)).length+Number(hook.test(s))}))
  const summary=lines.sort((a,b)=>b.score-a.score).slice(0,3).sort((a,b)=>a.i-b.i).map(l=>l.s).join(' ').slice(0,480)
  const title=text.split(/(?<=[!?.])\s+/)[0].slice(0,95)
  return {title,summary,keywords,post:title+'\n\n'+keywords.slice(0,3).map(k=>'#'+k).join(' ')}
}

function time(s,ass=false){
  const t=Math.round(s*(ass?100:1000)), sec=Math.floor(t/(ass?100:1000))
  const two=n=>String(n).padStart(2,'0')
  const h=Math.floor(sec/3600)
  return (ass?h:two(h))+':'+two(Math.floor(sec/60)%60)+':'+two(sec%60)+(ass?'.'+two(t%100):','+String(t%1000).padStart(3,'0'))
}
export function subtitles(words,range,style='pulse'){
  const list=words.filter(w=>w.end>range.start && w.start<range.end).map(w=>({
    ...w,start:Math.max(0,w.start-range.start),end:Math.min(range.end,w.end)-range.start
  }))
  const groups=[]
  for(const w of list){
    const prev=groups.at(-1)
    if(!prev || prev.length>=4 || prev.map(x=>x.word).join(' ').length+w.word.length>22 ||
      w.start-prev.at(-1).end>.4 || endMark.test(prev.at(-1).word)) groups.push([w])
    else prev.push(w)
  }
  let srt='',ass='[Script Info]\nScriptType: v4.00+\nPlayResX: 1080\nPlayResY: 1920\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Base,Arial,78,&H00FFFFFF,&H00FFFFFF,&H00120B09,&H80000000,-1,0,0,0,100,100,0,0,1,6,3,2,94,145,410,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'
  for(const [n,g] of groups.entries()){
    const end=g.at(-1).end
    srt+=(n+1)+'\n'+time(g[0].start)+' --> '+time(end)+'\n'+g.map(w=>w.word).join(' ')+'\n\n'
    for(const [i,w] of g.entries()){
      const line=g.map((x,j)=>i===j && style==='pulse' ? '{\\c&H66F2C3&}'+x.word+'{\\r}' : x.word).join(' ')
      ass+='Dialogue: 0,'+time(w.start,true)+','+time(g[i+1]?.start??end,true)+',Base,,0,0,0,,'+line+'\n'
    }
  }
  return {srt,ass}
}
