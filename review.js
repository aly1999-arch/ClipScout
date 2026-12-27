import {makeBrief,readPicks} from './editor.mjs'
const $=id=>document.getElementById(id)

export function aiPanel(report){
  if(report.wordCount===0) return '<p>Audio and motion only. Use the timeline or import again with speech captions for AI review.</p>'
  return '<details class="assistant"><summary>Find moments with AI</summary>'+
    '<p>Review up to five minutes or 100 lines at a time. Only share transcript text you have permission to share.</p>'+
    '<label>Start at source second<input type="number" min="0" id="aiFrom" value="0"></label>'+
    '<label>Editing brief<input id="goal" maxlength="350" placeholder="Find one complete story for a new viewer"></label>'+
    '<div class="actions"><button id="build">Prepare excerpt</button><button id="copyBrief">Copy prompt</button><button id="local">Ask local Ollama</button></div>'+
    '<p id="aiInfo"></p><label>Prompt preview<textarea id="prompt" readonly rows="6"></textarea></label>'+
    '<label>Paste the JSON reply from your assistant<textarea id="answer" rows="4" spellcheck="false" placeholder="Paste JSON only"></textarea></label>'+
    '<button id="readPicks">Check suggestions</button><p id="advice" role="status"></p><div id="ideas"></div></details>'
}

export function editorPanel(){
  return '<label>Post title (optional)<input id="headline" maxlength="100" placeholder="Use the first sentence"></label>'+
    '<div class="pair"><label>Framing<select id="reframe"><option value="fit">Full frame</option><option value="center">Center crop</option><option value="motion">Motion center</option></select></label>'+
    '<label>Caption style<select id="restyle"><option value="pulse">Word highlight</option><option value="plain">Plain</option><option value="off">No captions</option></select></label></div>'+
    '<label>Optional replacement SRT for this cut<textarea spellcheck="false" id="corrections" rows="4" maxlength="50000" placeholder="Leave blank to reuse source timing"></textarea></label>'+
    '<small>Use seconds relative to this clip. Choosing a new range clears the edited SRT. Every render makes a new file.</small>'+
    '<div class="actions"><button id="preview">Preview range</button><button id="cut" class="primary">Render new cut</button></div>'
}
export function editRange(c,seek=true){
  $('trim').open=true
  $('from').value=c.start
  $('to').value=c.end
  $('headline').value=c.title||''
  $('corrections').value=''
  $('corrections').dataset.original=''
  if(c.layout) $('reframe').value=c.layout
  if(c.style) $('restyle').value=c.style
  if(seek){
    $('source').currentTime=c.start
    $('trim').scrollIntoView({block:'start'})
  }
}
export function bindReview(j,api,localEnabled,toast){
  const player=$('source')
  $('reframe').value=j.options.layout
  $('restyle').value=j.options.style
  let stop=null
  player.ontimeupdate=()=>{
    if(stop!==null&&player.currentTime>=stop){player.pause();stop=null}
  }
  $('preview').onclick=async()=>{
    const start=Number($('from').value),end=Number($('to').value)
    if(start<0||end<=start||end>j.report.duration)return toast('Check your range against the source duration.')
    stop=end
    player.currentTime=start
    try{await player.play()}catch{toast('This browser cannot play the source. Try H.264/AAC MP4.')}
  }
  for(const id of ['from','to']) $(id).oninput=()=>{$('corrections').value='';stop=null}
  if(!$('build'))return
  const root=$('ideas')
  let words,brief,revision=0
  function reset(){
    revision++
    brief=null
    for(const id of ['prompt','answer']) $(id).value=''
    for(const id of ['advice','aiInfo']) $(id).textContent=''
    root.replaceChildren()
  }
  $('aiFrom').oninput=$('goal').oninput=reset
  $('answer').oninput=()=>{root.replaceChildren();$('advice').textContent=''}
  async function build(){
    const rev=revision
    words??=await api('files/'+j.id+'/words.json')
    if(!root.isConnected || rev!==revision) throw Error('Excerpt changed. Prepare it again.')
    brief=makeBrief(words,Number($('aiFrom').value),j.report.duration,$('goal').value)
    $('prompt').value=brief.prompt
    const last=brief.lines.at(-1)
    $('aiInfo').textContent=brief.lines.length+' lines through '+last.end.toFixed(2)+'s. Keep this excerpt until you finish reviewing the reply.'
    return brief
  }
  function choices(picks){
    root.replaceChildren()
    $('advice').textContent=picks.length?'Choose a range, preview it and adjust before rendering.':'No complete moment found. Try a different start time.'
    for(const c of picks){
      const box=document.createElement('article')
      const heading=document.createElement('h3'),reason=document.createElement('p'),quote=document.createElement('p'),use=document.createElement('button')
      heading.textContent=c.title
      reason.textContent=c.why
      quote.textContent=c.quote
      use.textContent='Use '+c.start.toFixed(2)+' to '+c.end.toFixed(2)+' s'
      use.onclick=()=>editRange(c)
      box.append(heading,reason,quote,use)
      root.append(box)
    }
  }
  function action(id,fn){
    const b=$(id)
    b.onclick=async()=>{
      const rev=revision
      b.disabled=true
      $('advice').textContent=''
      try{await fn(rev)}
      catch(e){if(root.isConnected && rev===revision)$('advice').textContent=e.message}
      finally{b.disabled=false}
    }
  }
  action('build',build)
  action('copyBrief',async()=>{
    const excerpt=brief||await build()
    try{await navigator.clipboard.writeText(excerpt.prompt)}
    catch{throw Error('Select and copy the prompt preview manually.')}
    toast('Prompt copied. Review it before sharing.')
  })
  action('readPicks',async()=>{
    root.replaceChildren()
    const excerpt=brief||await build()
    choices(readPicks($('answer').value,excerpt.lines))
  })
  action('local',async rev=>{
    root.replaceChildren()
    if(!localEnabled) throw Error('Set OLLAMA_MODEL in .env and restart, or use Copy prompt with your own assistant.')
    await build()
    $('advice').textContent='Waiting for the local model…'
    const data=await api('suggest/'+j.id,{from:Number($('aiFrom').value),goal:$('goal').value})
    if(root.isConnected && rev===revision)choices(data.picks)
  })
}
