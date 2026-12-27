import {aiPanel,editorPanel,editRange,bindReview} from './review.js'
const $=id=>document.getElementById(id)
const esc=value=>String(value??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]))
const number=n=>n==null?'—':n.toLocaleString()
const safe=url=>/^https:\/\//.test(url)?esc(url):'#'
const age=d=>{
  const m=Math.max(0,Math.round((Date.now()-new Date(d))/60000))
  return m<60?m+'m ago':m<1440?Math.floor(m/60)+'h ago':Math.floor(m/1440)+'d ago'
}
let state,page='radar',feed='live',current,jobVersion='',timer,reading=false
const toast=message=>{
  $('toast').textContent=message
  $('toast').hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>$('toast').hidden=true,5000)
}
async function api(path,data,upload=false){
  const r=await fetch('/'+path,data===undefined?{}:{
    method:upload?'PUT':'POST',headers:{'X-Studio':state.token,'Content-Type':upload?'video/mp4':'application/json'},
    body:upload?data:JSON.stringify(data)
  })
  const result=await r.json()
  if(!r.ok) throw Error(result.error||'Request failed. Refresh the page.')
  return result
}
function pageTo(p){
  page=p
  for(const section of document.querySelectorAll('main>section')) section.hidden=section.id!==p
  for(const b of document.querySelectorAll('nav button')) b.classList.toggle('on',b.dataset.page===p)
  if(state) paint()
  window.scrollTo(0,0)
}
function prefs(){
  for(const [k,v] of Object.entries(state.config)){
    if(typeof v==='boolean') $(k).checked=v
    else $(k).value=Array.isArray(v)?v.join(', '):v
  }
  $('tools').textContent=Object.entries(state.tools).map(([n,v])=>n+(v?' ✓':' missing')).join('   ·   ')
  $('settingsError').textContent=''
  $('prefs').showModal()
}
$('close').onclick=()=>$('prefs').close()
$('config').onsubmit=async e=>{
  e.preventDefault()
  const cfg={}
  for(const [k,v] of Object.entries(state.config)){
    const el=$(k)
    cfg[k]=typeof v==='boolean'?el.checked:Array.isArray(v)?el.value.split(',').filter(s=>s.trim()):k==='minutes'?Number(el.value):el.value.trim()
  }
  cfg.region=cfg.region.toUpperCase()
  cfg.language=cfg.language.toLowerCase()
  try{
    await api('settings',cfg)
    $('prefs').close()
    await api('scan',{})
    pageTo('radar')
    await refresh()
  }catch(err){$('settingsError').textContent=err.message}
}
const opts=()=>({count:Number($('count').value),target:Number($('target').value),layout:$('layout').value,style:$('style').value,reviewFirst:$('reviewFirst').checked})
function showJob(id){
  current=id
  jobVersion=''
  pageTo('library')
  return refresh()
}
$('import').onsubmit=async e=>{
  e.preventDefault()
  const video=$('video').files[0],sub=$('srt').files[0],link=$('link').value.trim()
  if(!!video===!!link) return toast('Select either a local video or a link.')
  if(sub?.size>5000000||video?.size>8*1024**3) return toast('Use an SRT under 5 MB and a video up to 8 GiB.')
  if(!state.tools.FFmpeg) return toast('Install FFmpeg and restart Studio.')
  if(sub&&opts().style==='off')return toast('Choose a caption style or clear the SRT file.')
  if(!sub&&!state.tools.Whisper&&opts().style!=='off')return toast('Select No captions, supply SRT or install Whisper.')
  $('start').disabled=true
  try{
    $('uploadStatus').textContent='Preparing project…'
    const {id}=await api('new',{title:video?.name,link,srt:await sub?.text(),options:opts(),permission:$('rights').checked})
    if(video){
      $('uploadStatus').textContent='Copying video into this project…'
      await api('upload/'+id,video,true)
    }
    $('import').reset()
    await showJob(id)
  }catch(err){toast(err.message)}
  finally{$('start').disabled=false;$('uploadStatus').textContent=''}
}
function chart(values){
  if(values.length<2)return ''
  const max=Math.max(...values,1)
  return '<svg viewBox="0 0 100 44" aria-hidden="true"><polyline fill="none" stroke="#c4fa74" stroke-width="2" points="'+values.map((v,i)=>i*99/(values.length-1)+','+(42-39*v/max)).join(' ')+'"/></svg>'
}
function drawFeed(){
  const f=state.feed,cfg=state.config
  $('last').textContent=(f.at?'Last scan '+age(f.at):'No scans yet')+'   ·   '+cfg.region+'   /   Past 72 hours'+(cfg.auto?'   ·   Every '+cfg.minutes+' min':'   ·   Manual scans')
  $('scan').disabled=state.scanning
  $('scan').textContent=state.scanning?'Scanning…':'Scan now ↗'
  $('metrics').innerHTML=[['live','Live now'],['upload','New videos'],['highlight','Twitch highlights']].map(([key,name])=>{
    const list=f.list.filter(r=>r.type===key)
    return '<div class="metric"><small>'+name+'</small><strong>'+(f.at?list.length:'—')+'</strong>'+chart(list.slice(0,20).map(v=>v.views||0))+'</div>'
  }).join('')
  for(const b of $('filters').children) b.classList.toggle('on',b.dataset.feed===feed)
  $('topics').innerHTML=(f.topics||[]).length?'<small>Across creators</small>'+f.topics.map(t=>'<button data-topic="'+esc(t.word)+'">#'+esc(t.word)+' · '+t.creators+'</button>').join(''):''
  const q=$('search').value.toLowerCase(),sort=$('sort').value
  const list=(feed==='events'?f.events:f.list.filter(v=>feed==='topic'||v.type===feed)).filter(v=>(v.title+' '+v.creator+' '+(v.category||'')).toLowerCase().includes(q))
  if(feed!=='events') list.sort((a,b)=>sort==='date'?Date.parse(b.date)-Date.parse(a.date):(b[sort]||0)-(a[sort]||0))
  $('warnings').textContent=f.errors.join('  •  ')
  if(!list.length){
    const configured=state.tools.YouTube||state.tools.Twitch
    const heading=q?'No matches':state.scanning?'Scanning creators…':!configured?'Connect your first source':!f.at?'Start your first scan':'No results in this view'
    $('results').innerHTML='<div class="empty"><h2>'+heading+'</h2><p>'+(configured?'Choose creators in Settings or scan the popular charts.':'Add YouTube or Twitch credentials in .env to discover creators. Local editing works without either service.')+'</p><button id="configure">Radar settings</button><button class="primary" data-page="make">Open clip studio →</button></div>'
    return
  }
  $('results').innerHTML=list.map((v,i)=>{
    const live=v.type==='live'
    const tracker=v.handle&&!cfg[v.platform.toLowerCase()].includes(v.handle)?' <button class="track" data-track="'+esc(v.key)+'">+ Track</button>':''
    const stat=feed==='events'?age(v.at):number(v.views)
    const detail=feed==='events'?'First seen':live?'watching'+(v.change==null?'':' · '+(v.change>=0?'+':'')+v.change):number(v.recent??v.pace)+(v.recent==null?' avg / hr':' recent / hr')
    return '<div class="result"><span class="num">'+String(i+1).padStart(2,'0')+'</span><div><span class="pill '+(live?'live':v.platform==='Twitch'?'twitch':'')+'">'+esc(v.platform||v.type)+'</span> &nbsp;'+esc(v.creator)+tracker+(v.fresh?' &nbsp;<b class="tag">NEW</b>':'')+'<h3><a target="_blank" rel="noreferrer" href="'+safe(v.url)+'">'+esc(v.title)+' ↗</a></h3><small>'+esc(v.regions?.join(' · ')||v.category||'')+' '+(v.date?age(v.date):'')+'</small></div><div><strong>'+stat+'</strong><small>'+detail+'</small></div>'+(live||feed==='events'?'<a href="'+safe(v.url)+'" target="_blank" rel="noreferrer">Open ↗</a>':'<button data-link="'+esc(v.url)+'">Clip this</button>')+'</div>'
  }).join('')
}
const download=(path,text)=>'<a class="download" download href="'+path+'">'+text+' ↓</a>'
function card(c,path,busy){
  const file=path+c.name,decision=c.decision||'pending'
  return '<article class="clip"><video controls preload="metadata" playsinline src="'+file+'.mp4"></video><div>'+
    '<div class="eyebrow">'+(c.score==null?'CUSTOM CUT':c.score+' / 100')+' · '+c.start.toFixed(1)+'–'+c.end.toFixed(1)+' s</div><h2>'+esc(c.title)+'</h2>'+
    '<div class="pills">'+(c.reasons||[]).map(r=>'<span class="pill">'+esc(r)+'</span>').join('')+'</div><p>'+esc(c.post)+'</p>'+
    '<div class="actions">'+download(file+'.mp4','MP4')+(c.style==='off'?'':download(file+'.srt','SRT'))+download(file+'.txt','Post')+'<button data-copy="'+c.name+'">Copy text</button></div>'+
    '<div class="actions"><small class="'+decision+'">'+decision+'</small>'+(busy?'':'<button data-approve="'+c.name+'">Approve</button><button data-reject="'+c.name+'">Reject</button><button data-edit="'+c.name+'">Edit cut</button>')+'</div></div></article>'
}
async function timeline(j,path){
  const data=await api(path.slice(1)+'analysis.json')
  if(current!==j.id||!$('timeline'))return
  const canvas=$('timeline'),ctx=canvas.getContext('2d'),n=data.signals.volume.length
  const width=canvas.width/n
  for(let i=0;i<n;i++){
    ctx.fillStyle='#bdf77e'
    ctx.fillRect(i*width,64,Math.max(1,width*.85),-Math.max(1,64+data.signals.volume[i]))
    ctx.fillStyle='#a6adff'
    ctx.fillRect(i*width,70,Math.max(1,width*.85),Math.min(28,data.signals.motion[i]||0))
  }
  canvas.onclick=e=>{
    const time=e.offsetX/canvas.clientWidth*data.duration
    $('corrections').value=''
    $('source').currentTime=time
    $('from').value=time.toFixed(2)
    $('to').value=Math.min(data.duration,Number((time+32).toFixed(2)))
  }
}
function drawJobs(){
  const jobs=state.jobs
  const j=jobs.find(x=>x.id===current)||jobs[0]
  current=j?.id
  $('jobs').innerHTML=jobs.map(x=>'<button class="'+(x===j?'on':'')+'" data-job="'+x.id+'">'+esc(x.title)+'<small>'+x.phase+' · '+x.clips.length+' cuts</small></button>').join('')
  if(!j){$('review').innerHTML='<div class="empty"><h2>No projects yet</h2><p>Import a recording or try the test render.</p><button data-page="make">Get started</button></div>';return}
  const version=JSON.stringify(j)
  if(version===jobVersion)return
  jobVersion=version
  const path='/files/'+j.id+'/',r=j.report
  const busy=['running','queued','receiving'].includes(j.phase)
  const tools=r&&!busy?'<details id="trim"><summary>Adjust a cut · original timeline</summary><video controls id="source" preload="metadata" src="'+path+'source.mp4"></video><canvas width="960" height="100" id="timeline"></canvas><small>Audio in green, motion in purple. Select a position to set the start.</small><div class="pair"><label>From (s)<input type="number" step=".01" id="from" value="0"></label><label>To (s)<input type="number" step=".01" id="to" value="'+Math.min(32,r.duration)+'"></label></div><div class="actions"><button id="markIn">Set start here</button><button id="markOut">Set end here</button></div>'+editorPanel()+'</details>':''
  $('review').innerHTML='<div class="panel"><h2>'+esc(j.title)+'</h2><p class="'+(j.phase==='failed'?'bad':'')+'">'+esc(j.status)+'</p>'+
    (j.reference?'<a target="_blank" rel="noreferrer" href="'+safe(j.reference)+'">'+esc(j.credit||'Source')+' ↗</a>':'')+
    (r?'<p>'+esc(r.summary)+'</p><small>'+r.duration.toFixed(1)+'s · '+esc(r.timing)+'</small><div class="actions">'+download(path+'analysis.json','Analysis')+download(path+'words.json','Transcript')+'</div>':'')+
    (r?.fallback?'<p>Speech was sparse. Picks use sound and motion. Check captions on each cut.</p>':'')+
    (tools?aiPanel(r):'')+tools+(j.phase==='failed'&&j.hasSource?'<label>Optional replacement SRT<input type="file" id="replace" accept=".srt"></label><button id="retry">Retry analysis</button>':'')+
    ((!busy||j.status==='Waiting for source')?'<div class="actions"><button id="remove">Delete project</button></div>':'')+'</div>'+j.clips.map(c=>card(c,path,busy)).join('')
  if(tools) bindReview(j,api,state.ollama,toast)
  if(tools) timeline(j,path).catch(e=>toast(e.message))
}
function paint(){
  $('total').textContent=state.jobs.length||''
  $('health').textContent=(state.tools.FFmpeg?'FFmpeg ready':'FFmpeg missing')+'   ·   '+state.jobs.filter(j=>['running','queued'].includes(j.phase)).length+' active or queued'+(state.inbox?'   ·   Inbox on':'')
  if(page==='radar') drawFeed()
  if(page==='library') drawJobs()
}
async function refresh(){
  if(reading)return
  reading=true
  try{
    const next=await api('state')
    if(state && state.feed.at!==next.feed.at && next.feed.at){
      const fresh=next.feed.list.filter(r=>r.fresh)
      toast(fresh.length+' new discoveries · '+next.feed.list.length+' results')
    }
    state=next
    paint()
  }catch(err){toast(err.message)}
  finally{reading=false}
}
$('search').oninput=$('sort').onchange=drawFeed
document.addEventListener('click',async e=>{
  const b=e.target.closest('button')
  if(!b||!state)return
  const d=b.dataset,id=b.id,j=state.jobs.find(x=>x.id===current)
  try{
    if(d.page)return pageTo(d.page)
    if(d.feed){feed=d.feed;$('search').value='';return drawFeed()}
    if(d.topic){feed='topic';$('search').value=d.topic;return drawFeed()}
    if(d.track){
      const row=state.feed.list.find(v=>v.key===d.track)
      const provider=row.platform.toLowerCase()
      await api('settings',{...state.config,[provider]:[...state.config[provider],row.handle]})
      toast('Tracking '+row.creator+' starting next scan')
      return await refresh()
    }
    if(d.link){$('import').reset();$('link').value=d.link;return pageTo('make')}
    if(d.job)return showJob(d.job)
    if(id==='settings'||id==='configure')return prefs()
    if(id==='scan')await api('scan',{})
    else if(id==='sample'){b.disabled=true;return await showJob((await api('sample',{options:opts()})).id)}
    else if(d.copy){await navigator.clipboard.writeText(j.clips.find(c=>c.name===d.copy).post);return toast('Post text copied')}
    else if(d.approve||d.reject)await api('review/'+current,{name:d.approve||d.reject,decision:d.approve?'approved':'rejected'})
    else if(id==='remove'&&confirm('Delete this local project, its source copy and all exported clips?'))await api('remove/'+current,{confirm:current})
    else if(id==='retry')await api('retry/'+current,{srt:await $('replace').files[0]?.text()})
    else if(id==='markIn'||id==='markOut'){
      $('corrections').value=''
      $(id==='markIn'?'from':'to').value=Math.min(j.report.duration,Number($('source').currentTime.toFixed(2)))
    }else if(id==='cut'){
      await api('trim/'+current,{start:Number($('from').value),end:Number($('to').value),
        title:$('headline').value,corrected:$('corrections').value.trim()===$('corrections').dataset.original?'':$('corrections').value.trim(),
        options:{layout:$('reframe').value,style:$('restyle').value}})
    }else if(d.edit){
      const c=j.clips.find(c=>c.name===d.edit)
      editRange(c)
      if(c.style!=='off'){
        const box=$('corrections')
        const res=await fetch('/files/'+j.id+'/'+c.name+'.srt')
        if(res.ok){
          const text=await res.text()
          if(box.isConnected&&!box.value&&Number($('from').value)===c.start&&Number($('to').value)===c.end){
            box.value=text
            box.dataset.original=c.corrected?'':box.value.trim()
          }
        }
      }
    }else return
    await refresh()
  }catch(err){toast(err.message)}
  finally{if(id==='sample')b.disabled=false}
})
pageTo('radar')
await refresh()
setInterval(refresh,4000)
