import {topics} from './topics.mjs'
export const defaults={youtube:[],twitch:[],region:'US,GB,BR',language:'',charts:true,liveSearch:false,minutes:30,auto:false}
export function settings(input={}){
  const o={...defaults,...input}
  for(const name of ['youtube','twitch']){
    if(!Array.isArray(o[name])||o[name].length>20) throw Error('Use up to 20 channels per platform.')
    o[name]=[...new Set(o[name].map(s=>String(s).trim().replace(/^@/,'')).filter(Boolean))]
    const pattern=name==='youtube'?/^[\p{L}\p{N}_.-]{1,64}$/u:/^[a-zA-Z0-9_]{1,25}$/
    if(o[name].some(s=>!pattern.test(s))) throw Error('Enter handles, not channel links.')
  }
  if(typeof o.region!=='string') throw Error('Enter YouTube country codes.')
  const codes=[...new Set(o.region.split(',').map(v=>v.trim().toUpperCase()))]
  if(codes.length>5||codes.some(c=>!/^[A-Z]{2}$/.test(c))) throw Error('Use 1 to 5 two-letter country codes separated by commas.')
  o.region=codes.join(',')
  if(typeof o.language!=='string'||!/^([a-z]{2})?$/.test(o.language)) throw Error('Enter a two-letter Twitch language code or leave it blank.')
  if(!Number.isInteger(o.minutes)||o.minutes<10||o.minutes>1440) throw Error('Choose 10 to 1440 minutes.')
  for(const k of ['charts','liveSearch','auto']) if(typeof o[k]!=='boolean') throw Error('Invalid switch')
  return Object.fromEntries(Object.keys(defaults).map(k=>[k,o[k]]))
}
async function json(url,options={}){
  const r=await fetch(url,{...options,signal:AbortSignal.timeout(15000),redirect:'error'})
  if(!r.ok) throw Error('HTTP '+r.status+(r.status===429?' · Rate limited':r.status===403?' · Check API access and quota':''))
  return r.json()
}
let token,expires=0
export async function helix(path,params,userToken=''){
  const {TWITCH_CLIENT_ID:client_id,TWITCH_CLIENT_SECRET:client_secret}=process.env
  if(!client_id) throw Error('Set TWITCH_CLIENT_ID')
  if(!userToken && (!token||expires<Date.now())){
    if(!client_secret) throw Error('Set TWITCH_CLIENT_SECRET')
    const auth=await json('https://id.twitch.tv/oauth2/token',{method:'POST',body:new URLSearchParams({client_id,client_secret,grant_type:'client_credentials'})})
    token=auth.access_token
    expires=Date.now()+(auth.expires_in-120)*1000
  }
  const url=new URL('https://api.twitch.tv/helix/'+path)
  for(const [k,v] of Object.entries(params)) for(const value of [].concat(v)) url.searchParams.append(k,value)
  try{
    const response=await json(url,{headers:{'Client-Id':client_id,Authorization:'Bearer '+(userToken||token)}})
    return response.data
  }catch(e){if(e.message.includes('401')) expires=0; throw e}
}
async function yt(path,params){
  const url=new URL('https://www.googleapis.com/youtube/v3/'+path)
  url.search=new URLSearchParams({...params,key:process.env.YOUTUBE_API_KEY})
  return (await json(url)).items||[]
}

export function measure(rows,old={},now=Date.now()){
  const previous={},events=[]
  for(const [k,s] of Object.entries(old)) if(now-s.seen<96*3600000) previous[k]=s
  const list=[]
  for(const row of new Map(rows.map(x=>[x.key,x])).values()){
    const live=row.type==='live'
    const age=(now-Date.parse(row.date))/3600000
    if(!Number.isFinite(age)||age<-.05||(!live&&age>72)) continue
    const base=previous[row.key]
    const interval=base?(now-base.at)/3600000:0
    const known=row.views!=null&&Number.isFinite(row.views)
    const pace=known&&!live?Math.round(row.views/Math.max(.5,age)):null
    let recent=null,change=null
    if(known && base?.type===row.type && base.views!=null && interval>=1/12 && interval<24){
      if(live) change=row.views-base.views
      else if(row.views>=base.views) recent=Math.round((row.views-base.views)/interval)
    }
    const fresh=!base || base.type!==row.type
    previous[row.key]=!fresh&&interval>=0&&interval<1/12 ? {...base,seen:now} : {at:now,seen:now,type:row.type,views:row.views}
    const score=live?row.views||0:Math.round((recent==null?pace||0:.7*recent+.3*pace)*Math.pow(.5,Math.max(0,age)/36))
    list.push({...row,pace,recent,change,score,fresh})
    if(fresh) events.push({at:now,key:row.key,type:row.type,creator:row.creator,title:row.title,url:row.url})
  }
  return {list:list.sort((a,b)=>b.score-a.score),previous,events}
}
export async function research(config,old={},now=Date.now()){
  const cfg=settings(config), errors=[],rows=[]
  async function attempt(label,fn){
    try{await fn()}catch(e){errors.push(label+' · '+e.message.slice(0,110))}
  }
  async function youtube(){
    if(!process.env.YOUTUBE_API_KEY) return errors.push('YouTube · Set YOUTUBE_API_KEY to scan')
    const ids=new Set(),part='snippet,contentDetails,statistics,liveStreamingDetails'
    const markets=new Map()
    function append(items,region){
      for(const {id,snippet:s,contentDetails:d,statistics:t,liveStreamingDetails:l} of items){
        if(!s||s.liveBroadcastContent==='upcoming') continue
        if(!markets.has(id)) markets.set(id,[])
        if(region) markets.get(id).push(region)
        const live=s.liveBroadcastContent==='live'&&!l?.actualEndTime
        const views=live?l?.concurrentViewers:t?.viewCount
        rows.push({key:'yt:'+id,regions:markets.get(id),type:live?'live':'upload',platform:'YouTube',handle:s.channelId,creator:s.channelTitle,title:s.title,
          date:(live?l?.actualStartTime:l?.actualEndTime)||s.publishedAt,views:views==null?null:Number(views),
          url:'https://www.youtube.com/watch?v='+id,duration:d?.duration})
      }
    }
    if(cfg.charts) for(const regionCode of cfg.region.split(',')){
      await attempt('YouTube chart '+regionCode,async()=>append(await yt('videos',{part,chart:'mostPopular',regionCode,maxResults:50}),regionCode))
    }
    for(const forHandle of cfg.youtube){
      await attempt('YouTube @'+forHandle,async()=>{
        const channelFilter=/^UC[\w-]{22}$/.test(forHandle)?{id:forHandle}:{forHandle}
        const [channel]=await yt('channels',{part:'contentDetails',...channelFilter})
        if(!channel) throw Error('Channel not found')
        const playlistId=channel.contentDetails.relatedPlaylists.uploads
        for(const item of await yt('playlistItems',{part:'contentDetails',playlistId,maxResults:25})) ids.add(item.contentDetails.videoId)
        if(cfg.liveSearch) for(const item of await yt('search',{part:'id',channelId:channel.id,type:'video',eventType:'live',maxResults:10})) ids.add(item.id.videoId)
      })
    }
    const queue=[...ids]
    while(queue.length) await attempt('YouTube details',async()=>append(await yt('videos',{part,id:queue.splice(0,50).join(',')})))
  }
  async function twitch(){
    if(!process.env.TWITCH_CLIENT_ID||!process.env.TWITCH_CLIENT_SECRET) return errors.push('Twitch · Set app ID and secret to scan')
    async function streams(params){
      const list=await helix('streams',params)
      for(const s of list) rows.push({key:'live:'+s.id,type:'live',platform:'Twitch',handle:s.user_login,creator:s.user_name,title:s.title,date:s.started_at,
        category:s.game_name,views:s.viewer_count,url:'https://www.twitch.tv/'+s.user_login})
    }
    if(cfg.charts) await attempt('Twitch top',()=>streams({first:30,...(cfg.language?{language:cfg.language}:{})}))
    if(!cfg.twitch.length) return
    await attempt('Twitch live',()=>streams({user_login:cfg.twitch,first:100}))
    const users=await helix('users',{login:cfg.twitch})
    for(const s of cfg.twitch) if(!users.some(u=>u.login.toLowerCase()===s.toLowerCase())) errors.push('Twitch @'+s+' · Channel not found')
    for(const u of users){
      await attempt('Twitch videos @'+u.login,async()=>{
        const videos=await helix('videos',{user_id:u.id,first:15,sort:'time'})
        for(const v of videos) {
          if(v.stream_id&&rows.some(s=>s.key==='live:'+v.stream_id)) continue
          rows.push({key:'vod:'+v.id,type:'upload',platform:'Twitch',handle:u.login,creator:u.display_name,title:v.title,date:v.published_at,
            views:v.view_count,url:'https://www.twitch.tv/videos/'+v.id,duration:v.duration})
        }
      })
      await attempt('Twitch clips @'+u.login,async()=>{
        const clips=await helix('clips',{broadcaster_id:u.id,started_at:new Date(now-72*3600000).toISOString(),ended_at:new Date(now).toISOString(),first:15})
        for(const c of clips) {
          rows.push({key:'clip:'+c.id,type:'highlight',platform:'Twitch',handle:u.login,creator:u.display_name,title:c.title,date:c.created_at,
            views:c.view_count,url:'https://clips.twitch.tv/'+c.id,broadcaster:u.id,duration:c.duration})
          const parent=rows.find(v=>v.key==='vod:'+c.video_id)
          if(parent&&Number.isFinite(c.vod_offset)) (parent.markers??=[]).push(c.vod_offset)
        }
      })
    }
  }
  await Promise.all([attempt('YouTube',youtube),attempt('Twitch',twitch)])
  const measured=measure(rows,old,now)
  return {...measured,topics:topics(measured.list),errors,at:now}
}
