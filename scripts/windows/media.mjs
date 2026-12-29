import { join } from 'node:path'
import fs from 'node:fs'
import { run, reports, write, resources, ffdir, verifyTool } from './common.mjs'
const folder = join(resources, ffdir)
const ff = join(folder, 'ffmpeg.exe')
verifyTool(ff, 'ffmpeg')
const encoders = run(ff, ['-hide_banner', '-encoders'])
const attempts = {}
for (const codec of [
  'libx264',
  ...['h264', 'hevc', 'av1'].flatMap((v) => ['amf', 'qsv', 'nvenc'].map((k) => v + '_' + k))
]) {
  if (!encoders.includes(codec)) {
    attempts[codec] = 'unavailable'
    continue
  }
  const start = Date.now()
  try {
    run(
      ff,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=s=1920x1080:r=30:c=navy',
        '-frames:v',
        '15',
        '-c:v',
        codec,
        '-threads',
        '4',
        '-f',
        'null',
        '-'
      ],
      { timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] }
    )
    attempts[codec] = { success: true, ms: Date.now() - start }
  } catch (e) {
    attempts[codec] = {
      success: false,
      reason: String(e.stderr)
        .split('\n')[0]
        .replace(/ @ [a-z0-9]+/gi, '')
        .slice(0, 160)
    }
  }
}
const test = fs.mkdtempSync(join(process.cwd(), 'test-output/미디어 58-'))
run(ff, [
  '-v',
  'error',
  '-f',
  'lavfi',
  '-i',
  'color=s=1920x1080:r=30:c=teal',
  '-frames:v',
  '4',
  join(test, '이미지 %03d.png')
])
const out = join(test, '테스트 영상.mp4')
run(ff, [
  '-v',
  'error',
  '-framerate',
  '30',
  '-i',
  join(test, '이미지 %03d.png'),
  '-f',
  'lavfi',
  '-i',
  'anullsrc=sample_rate=48000:channel_layout=stereo',
  '-shortest',
  '-c:a',
  'aac',
  '-c:v',
  'libx264',
  '-pix_fmt',
  'yuv420p',
  out
])
run(ff, ['-v', 'error', '-i', out, '-f', 'null', '-'])
const streams = JSON.parse(
  run(join(folder, 'ffprobe.exe'), [
    '-v',
    'error',
    '-show_entries',
    'stream=codec_name,width,height,channels,sample_rate,nb_frames',
    '-of',
    'json',
    out
  ])
)
write(join(reports, 'MEDIA_TEST.json'), { attempts, ...streams })
console.log(attempts)
