import {execFileSync} from 'node:child_process'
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

const silentDir=mkdtempSync(join(tmpdir(),'clipscout-silent-'))
const silent=join(silentDir,'source.mp4')
execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-i',src,'-an','-c:v','copy','-t','6',silent])
const silentReport=analyze(silent,silentDir,{})
assert.equal(silentReport.hasAudio,false)
assert.equal(silentReport.wordCount,0)
assert.ok(silentReport.signals.volume.every(db=>db===-90))
assert.ok(silentReport.picks.length)
const output=render(silent,silentDir,{start:1,end:5},'silent',{})
assert.equal(output.style,'off')
const check=probe(join(silentDir,'silent.mp4'))
assert.ok(check.aac && Math.abs(check.duration-4)<.45)
const quietDir=mkdtempSync(join(tmpdir(),'clipscout-quiet-'))
const withTrack=join(silentDir,'silent.mp4')
const quietReport=analyze(withTrack,quietDir,{})
assert.equal(quietReport.hasAudio,true)
assert.equal(quietReport.wordCount,0)
render(withTrack,quietDir,{start:quietReport.duration-3,end:quietReport.duration},'tail',{})
assert.ok(probe(join(quietDir,'tail.mp4')).aac)
console.log('Video-only input and short silent AAC tail passed')
