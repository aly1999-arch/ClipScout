import {parse} from './agent.js'

export function validateCaptions(text,duration){
  if(typeof text!=='string'||text.length>50000) throw Error('Paste up to 50,000 characters of clip-relative SRT.')
  const cues=parse(text)
  let last=0
  for(const c of cues){
    if(c.start<last-.001||c.end>duration+.01||c.end-c.start<.04) throw Error('Check SRT timing. Cues must be ordered, non-overlapping and inside this cut, starting from second zero.')
    last=c.end
  }
  return text
}
