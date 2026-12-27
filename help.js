const docs=['SETUP.md','CLIPPING.md','AI-GUIDE.md']
const article=document.querySelector('#article'),contents=document.querySelector('#contents')
const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n}
function inline(parent,line){
  const parts=line.split(/(\*\*.+?\*\*|\x60[^\x60]+\x60|\[[^\]]+\]\([^)]+\))/g)
  for(const part of parts){
    const match=part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if(match){
      const [,label,href]=match
      const a=el('a',label)
      if(docs.includes(href)) a.href='#'+href
      else if(/^https:\/\//.test(href)){a.href=href;a.rel='noreferrer';a.target='_blank'}
      else if(['example-captions.srt','example-picks.json'].includes(href)){a.href='/guides/'+href;a.download=href}
      parent.append(a)
    }else if(part.startsWith('**')) parent.append(el('strong',part.slice(2,-2)))
    else if(part.startsWith('\x60')) parent.append(el('code',part.slice(1,-1)))
    else parent.append(part)
  }
}
let revision=0
async function display(){
  const version=++revision
  const name=docs.includes(location.hash.slice(1))?location.hash.slice(1):docs[0]
  const response=await fetch('/guides/'+name)
  if(!response.ok)throw Error()
  const text=await response.text()
  if(version!==revision)return
  contents.replaceChildren()
  article.replaceChildren()
  for(const a of document.querySelectorAll('nav a')) a.classList.toggle('active',a.hash==='#'+name)
  let block
  for(const line of text.split(/\r?\n/)){
    if(line.startsWith('\x60\x60\x60')){
      if(block){
        const c=el('button','Copy')
        const snippet=block.textContent.trimEnd()
        c.onclick=async()=>{try{await navigator.clipboard.writeText(snippet);c.textContent='Copied'}catch{c.textContent='Select text to copy'}}
        article.append(c)
        block=null
      }else{block=el('pre');article.append(block)}
    }else if(block)block.append(line+'\n')
    else if(line.startsWith('# '))article.append(el('h1',line.slice(2)))
    else if(line.startsWith('## ')){
      const heading=el('h2',line.slice(3)),b=el('button',heading.textContent)
      b.onclick=()=>heading.scrollIntoView()
      contents.append(b)
      article.append(heading)
    }else if(line.trim()){
      const p=el(line.startsWith('> ')?'blockquote':'p')
      inline(p,line.replace(/^> /,'').replace(/^- /,'• '))
      article.append(p)
    }
  }
  window.scrollTo(0,0)
}
function show(){display().catch(()=>article.textContent='Guide unavailable. Open SETUP.md in the project folder.')}
window.addEventListener('hashchange',show)
show()
