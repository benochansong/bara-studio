import { createCanvas } from '@napi-rs/canvas'
import { join, resolve } from 'node:path'
import { writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const root = resolve('verification/time')
const file = (name) => join(root, name)
mkdirSync(root, { recursive: true })
const probe = (args) => execFileSync(ff, ['-v', 'error', '-n', ...args], { windowsHide: true })
const w = 640,
  h = 360,
  c = createCanvas(w, h),
  ctx = c.getContext('2d')
function paint(i) {
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function text(x, y, s, size, color = '#dbedff') {
    ctx.font = 'bold ' + size + 'px Consolas'
    ctx.fillStyle = color
    ctx.fillText(s, x, y)
  }
  rect(0, 0, w, h, '#0b152b')
  for (let j = 0; j < w; j += 32) rect(j, 0, 1, h, '#1c3049')
  for (let j = 0; j < h; j += 32) rect(0, j, w, 1, '#1c3049')
  text(32, 40, 'BARA   /   SOURCE CLOCK', 15, '#85a4c8')
  text(32, 86, 'F ' + String(i).padStart(4, '0'), 42)
  text(330, 85, (i / 30).toFixed(3).padStart(6, '0') + ' s', 32, '#4ae2d9')
  for (let j = 0; j < 10; j++) rect(32 + j * 24, 108, 20, 16, (i >> j) & 1 ? 'white' : '#08090a')
  if (i % 30 === 0) rect(550, 30, 46, 46, '#ffce67')
  rect(32, 207, 576, 2, '#3979ff')
  const x = 64 + ((i * 4) % 512),
    y = 208 + Math.sin(i / 28) * 40
  ctx.beginPath()
  ctx.arc(x, y, 28, 0, Math.PI * 2)
  ctx.fillStyle = '#f0b346'
  ctx.fill()
  text(x - 18, y + 8, '>>', 26, '#142448')
  text(32, 307, '+X   ' + String(x).padStart(3, '0') + ' px        120 px/s      >>>', 17)
  rect(32, 322, 576, 4, '#244674')
  rect(32, 322, (576 * (i % 120)) / 120, 4, '#54e0cb')
}
if (!existsSync(file('Motion.mp4'))) {
  const p = spawn(
    ff,
    [
      '-v',
      'error',
      '-n',
      '-f',
      'rawvideo',
      '-s',
      '640x360',
      '-pix_fmt',
      'rgba',
      '-r',
      '30',
      '-i',
      '-',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '11',
      '-g',
      '30',
      '-pix_fmt',
      'yuv420p',
      file('Motion.mp4')
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] }
  )
  const end = once(p, 'close')
  for (let i = 0; i < 900; i++) {
    paint(i)
    if (!p.stdin.write(Buffer.from(c.data()))) await once(p.stdin, 'drain')
  }
  p.stdin.end()
  if ((await end)[0]) throw Error('encode')
}
for (const [name, sec] of [
  ['Pilot', 30],
  ['Reference', 60],
  ['Long', 1200]
]) {
  const target = file(name + '.wav')
  if (!existsSync(target))
    probe([
      '-f',
      'lavfi',
      '-i',
      'aevalsrc=0.22*sin(2*PI*440*t)+if(lt(mod(t\\,1)\\,0.025)\\,0.46*sin(2*PI*1800*t)\\,0):s=48000:d=' + sec,
      '-ac',
      '1',
      '-c:a',
      'pcm_s16le',
      target
    ])
}
for (const [i, id] of [
  'TIME_REMAP_DEMO',
  'DURATION_MATCH_TEST',
  'SPEED_AUDIO_TEST',
  'TIME_LONGFORM'
].entries()) {
  const dir = resolve('test-output/BARA_' + id, 'Media')
  mkdirSync(dir, { recursive: true })
  for (const name of ['Motion.mp4', ['Reference', 'Reference', 'Pilot', 'Long'][i] + '.wav']) {
    if (!existsSync(join(dir, name))) copyFileSync(file(name), join(dir, name))
  }
  if (i === 1 || i === 3)
    for (let j = 0; j < 5; j++) {
      const path = join(dir, 'Still' + j + '.png')
      paint(j * 73 + 12)
      if (!existsSync(path)) writeFileSync(path, c.toBuffer('image/png'))
    }
}

const diag = resolve('test-output/BARA_TIME_DIAGNOSTICS/Media')
mkdirSync(diag, { recursive: true })
if (!existsSync(join(diag, 'Motion.mp4'))) copyFileSync(file('Motion.mp4'), join(diag, 'Motion.mp4'))
for (const rate of [120, 240, 0]) {
  const target = join(diag, rate ? 'Rate' + rate + '.mp4' : 'Variable.mp4')
  if (!existsSync(target))
    probe([
      '-i',
      file('Motion.mp4'),
      '-frames:v',
      rate ? String(rate * 2) : '90',
      '-vf',
      rate ? 'settb=1/' + rate + ',setpts=N' : 'settb=1/30,setpts=if(lt(N\\,30)\\,N\\,30+(N-30)*2)',
      '-enc_time_base',
      '1/' + (rate || 30),
      '-fps_mode',
      'passthrough',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '10',
      '-g',
      '30',
      target
    ])
}
