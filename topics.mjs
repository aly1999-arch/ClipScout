const common=new Set('com que para por uma não mais live vivo oficial hoje como full jogo video vídeo highlights stream twitch shorts watch your from this what with have that will into only then when when best parto parte part game novo nova youtube agora react reacts official online sobre 2026'.split(' '))

// A topic needs independent creators. Count one vote per title and token.
export function topics(rows) {
  const tags=new Map()
  for(const r of rows){
    const tokens=(r.title||'').toLowerCase().match(/[\p{L}\d]{3,}/gu)||[]
    for(const word of new Set(tokens)){
      if(common.has(word)||/^\d+$/.test(word)) continue
      const tag=tags.get(word)||{word,count:0,creators:new Set(),fresh:0}
      tag.count++
      tag.creators.add(r.creator)
      if(r.fresh) tag.fresh++
      tags.set(word,tag)
    }
  }
  return [...tags.values()].filter(t=>t.creators.size>=2)
    .map(t=>({...t,creators:t.creators.size}))
    .sort((a,b)=>b.creators-a.creators||b.fresh-a.fresh||b.count-a.count).slice(0,8)
}
