import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
const file = resolve('test-output/BARA_TIME_DIAGNOSTICS/Exports/BARA_TIME_DIAGNOSTICS')
function run(suffix, filter) {
  return execFileSync(
    resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
    [
      '-v',
      'error',
      '-i',
      file + suffix + '.mp4',
      '-an',
      '-vf',
      filter,
      '-pix_fmt',
      'gray',
      '-f',
      'rawvideo',
      '-'
    ],
    { windowsHide: true, maxBuffer: 32000000 }
  )
}
function barcode(buf) {
  const a = []
  for (let n = 0; n < buf.length; n += 14400) {
    let x = 0
    for (let i = 0; i < 10; i++) if (buf[n + 29 * 160 + 10 + i * 6] > 120) x |= 1 << i
    a.push(x)
  }
  return a
}
const frames = barcode(run('', 'scale=160:90:flags=area'))
const zoom = barcode(run('_extreme', 'scale=160:90:flags=area'))
const mask = run('', 'trim=end_frame=90,scale=640:360')
const data = JSON.parse(readFileSync('verification/time/BARA_TIME_REMAP_DEMO.json', 'utf8'))
const tests = {}
function check(name, a, fn) {
  const bad = a.map((actual, i) => ({ i, actual, expected: fn(i) })).filter((v) => v.actual !== v.expected)
  tests[name] = { frames: a.length, errors: bad.length, examples: bad.slice(0, 5) }
}
check('reverse', frames.slice(0, 90), (i) => 89 - i)
check('loop', frames.slice(90, 180), (i) => i % 30)
check(
  'motion samples',
  frames.slice(180, 270).filter((_, i) => !(i % 2)),
  (i) => i
)
check('vfr', frames.slice(270, 390), (i) => (i < 30 ? i : 30 + Math.floor((i - 30) / 2)))
check('120fps', frames.slice(390, 450), (i) => 4 * i)
check('240fps', frames.slice(450, 510), (i) => 8 * i)
check('100x', frames.slice(510), (i) => i * 100)
check('0.01x', zoom, () => 0)
for (const [j, rate] of [1, 0.5, 0.25, 2, 5].entries())
  check(rate + 'x', data.slice(150 * j, 150 * (j + 1)), (i) => Math.floor(i * rate))
check('reverse5', data.slice(750, 900), (i) => 149 - i)
check('freeze', data.slice(900, 1050), () => 90)
check('pingpong', data.slice(1200, 1350), (i) => 75 - Math.abs(75 - i))
check('resume', data.slice(1650), (i) => (i < 45 ? i : i < 105 ? 45 : i - 60))
let max = 0
for (let i = 0; i < 90; i++) {
  const src = 89 - i,
    x = 64 + 4 * src,
    y = Math.round(208 + Math.sin(src / 28) * 40)
  const v = mask[i * 230400 + y * 640 + x + 18]
  max = Math.max(max, v)
}
const report = JSON.parse(readFileSync('test-output/BARA_TIME_REMAP_DEMO/Reports/Render_Report.json', 'utf8'))
const stats = Object.values(report.timeStats).flat()
const flow = stats.filter((x) => x.method === 'flow')
const n = flow.reduce((a, x) => a + x.frames, 0)
const result = {
  tests,
  maskObjectMax: max,
  flow: n,
  meanFallback: flow.reduce((a, x) => a + x.fallback * x.frames, 0) / n
}
console.log(JSON.stringify(result))
writeFileSync('verification/time/diagnostics.json', JSON.stringify(result, null, 2))
