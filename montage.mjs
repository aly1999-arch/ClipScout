// Dialogue-free fallback. Compare peaks against their own recording, not other creators.
export function highlights({duration,motion,volume},{target=32,count=3}={}){
  if(duration<2) throw Error('Choose at least two seconds of footage.')
  const length=Math.min(target,duration)
  const windows=[]
  for(let i=0;i<Math.ceil(duration);i++){
    const action=Math.min(1,(motion[i]||0)/48)
    const sound=Math.max(0,Math.min(1,((volume[i]??-90)+55)/45))
    const start=Math.max(0,Math.min(duration-length,i-length*.55))
    windows.push({start,end:Math.min(duration,start+length),score:Math.round(55*action+45*sound),
      reasons:[action>sound?'Movement peak':'Sound peak','Check context'],peak:i})
  }
  const selected=[]
  for(const w of windows.sort((a,b)=>b.score-a.score)){
    if(selected.some(s=>s.start<w.end&&w.start<s.end)) continue
    selected.push(w)
    if(selected.length===count) break
  }
  return selected
}
