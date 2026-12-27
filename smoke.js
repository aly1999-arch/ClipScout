import {execFileSync} from 'node:child_process'
import {mkdtempSync,readdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {clip} from './agent.js'
process.chdir(mkdtempSync(join(tmpdir(),'clipscout-')))
execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=320x180:rate=12','-f','lavfi','-i','sine=frequency=440','-t','16','sample.mp4'])
writeFileSync('sample.srt','1\n00:00:00,500 --> 00:00:15,500\nTest captions on this sample.')
clip('sample.mp4','sample.srt')
const path=join('out',readdirSync('out')[0],'clip-1.mp4')
const {streams,format}=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path]))
const v=streams.find(s=>s.codec_type==='video')
assert.equal(v.width,1080)
assert.equal(v.height,1920)
assert.ok(streams.some(s=>s.codec_type==='audio'))
assert.ok(Math.abs(format.duration-15)<0.3)
console.log('Render passed',process.cwd())
