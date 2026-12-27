import {join} from 'node:path'
import {readFileSync,existsSync} from 'node:fs'
import {analyze,render,sample} from './media.mjs'
import {ingest} from './ingest.mjs'
const progress=status=>process.send({status})
process.once('message',async task=>{
  const {dir,source,options,trim,offset}=task
  const src=join(dir,'source.mp4')
  try{
    if(!existsSync(src)){
      if(source?.kind==='sample') sample(dir)
      else if(source) {progress('Downloading recording');await ingest(source,dir)}
      else throw Error('Source missing. Please re-import.')
    }
    if(trim){
      progress('Rendering custom cut')
      process.send({clip:render(src,dir,trim,'clip-'+(offset+1),options)})
    }else{
      const analysis=analyze(src,dir,options,progress)
      const {duration,summary,keywords,timing,wordCount,fallback}=analysis
      process.send({report:{duration,summary,keywords,timing,wordCount,fallback}})
      if(!options.reviewFirst) for(const [i,pick] of analysis.picks.entries()){
        progress('Rendering '+(i+1)+' of '+analysis.picks.length)
        process.send({clip:render(src,dir,pick,'clip-'+(i+offset+1),options)})
      }
    }
    process.send({done:true})
  }catch(e){
    process.send({error:e.message.replace(/https?:\/\/\S+/g,'[link]').slice(0,520)})
  }finally{process.disconnect()}
})
