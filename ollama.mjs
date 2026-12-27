import {makeBrief,readPicks} from './editor.mjs'

const format={type:'object',required:['cuts'],properties:{cuts:{type:'array',maxItems:3,items:{
  type:'object',required:['first','last','title','why'],properties:{
    first:{type:'integer'},last:{type:'integer'},title:{type:'string',maxLength:100},why:{type:'string',maxLength:240}
  }
}}}}

export async function suggest(words,duration,{from,goal},request=fetch,model=process.env.OLLAMA_MODEL){
  if(!model || /cloud/i.test(model) || !/^[\w./:-]{1,100}$/.test(model)) throw Error('Set OLLAMA_MODEL to a locally installed model in .env and restart Studio.')
  const {lines,prompt}=makeBrief(words,from,duration,goal)
  async function post(path,body){
    let response
    try{
      response=await request('http://127.0.0.1:11434/api/'+path,{
        method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(body),signal:AbortSignal.timeout(path==='show'?10000:180000)
      })
    }catch{throw Error('Ollama did not respond. Start the local service or use the copy and paste option.')}
    if(!response.ok) throw Error('Ollama HTTP '+response.status+'. Check ollama list, model name and available memory.')
    return response.json()
  }
  const info=await post('show',{model})
  if(info.remote_host||info.remote_model||!info.details?.format) throw Error('Choose a locally installed model. No transcript was sent.')
  const result=await post('chat',{model,stream:false,format,options:{temperature:0,num_ctx:8192},
    messages:[{role:'user',content:prompt}]})
  return readPicks(result.message?.content,lines)
}
