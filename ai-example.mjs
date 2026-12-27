import {makeBrief,readPicks} from './editor.mjs'
import {transcript} from './scoring.mjs'
import {readFileSync} from 'node:fs'

const srt=readFileSync(new URL('./example-captions.srt',import.meta.url),'utf8')
const {lines,prompt}=makeBrief(transcript(srt,18),0,18,'Teach one camera trick without losing the explanation.')
if(process.argv[2]){
  const result=readPicks(readFileSync(process.argv[2],'utf8'),lines)
  console.log(JSON.stringify(result,null,2))
}else console.log(prompt)
