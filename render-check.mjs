import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {analyze,render,sample,probe} from './media.mjs'
const dir=mkdtempSync(join(tmpdir(),'clipscout-'))
console.log(dir)
sample(dir)
const src=join(dir,'source.mp4')
const report=analyze(src,dir,{},console.log)
assert.ok(report.signals.motion.some(x=>x>0))
assert.ok(report.signals.volume[10]>report.signals.volume[3])
for(const [i,layout] of ['fit','motion','center'].entries()){
  const meta=render(src,dir,i?{start:2.4,end:6.9}:report.picks[0],'clip-'+i,{layout,style:i?'plain':'pulse'})
  console.log(meta.name,probe(join(dir,meta.name+'.mp4')))
  assert.match(readFileSync(join(dir,meta.name+'.srt'),'utf8'),/00:00:00,000 -->/)
}
