import {discover,select,clip,captions} from './agent.js'
import {existsSync,writeFileSync,mkdirSync} from 'node:fs'
const [mode,...args]=process.argv.slice(2)
try{
  if(mode==='demo'){
    const cues=Array.from({length:24},(_,i)=>({start:i*4,end:i*4+4,text:[
      'Why did my first video fail?', 'I spent hours editing the intro.',
      'But I hid the best moment.', 'People left before the reveal.',
      'So I moved it to the beginning.', 'Then I showed how it happened.',
      'The story finally made sense.', 'Start with the moment that matters.'
    ][i%8]}))
    const picks=select(cues)
    console.table(picks)
    mkdirSync('out',{recursive:true})
    writeFileSync('out/demo.srt',captions(cues,picks[0]))
  }else if(mode==='clip' && args.length) clip(...args)
  else if(['scan','batch'].includes(mode)){
    const list=await discover(args)
    console.table(list.map(({creator,title,viewsPerHour,url})=>({creator,title,viewsPerHour,url})))
    mkdirSync('out',{recursive:true})
    writeFileSync('out/ranked.json',JSON.stringify(list,null,2))
    if(mode==='batch'){
      let count=0
      for(const {id} of list){
        if(!/^[\w-]{11}$/.test(id)) continue
        const base='inbox/'+id
        if(!existsSync(base+'.mp4')) continue
        clip(base+'.mp4',existsSync(base+'.srt')?base+'.srt':undefined)
        if(++count===3) break
      }
      if(!count) console.log('No matching inbox videos. See README.md.')
    }
  }else console.log('node cli.js demo | scan [@handle ...] | batch [@handle ...] | clip video.mp4 [captions.srt]')
}catch(e){console.error(e.message);process.exitCode=1}
