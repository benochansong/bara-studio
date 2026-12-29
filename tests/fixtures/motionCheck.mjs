import { readFileSync } from 'node:fs'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const folder = 'test-output/BARA_STUDIO_ANIMATION_TEST/',
  file = folder + 'Exports/BARA_STUDIO_ANIMATION_TEST.mp4'
function extract(f, ...args) {
  return execFileSync('resources/ffmpeg/win32-x64/ffmpeg.exe', ['-v', 'error', '-i', f, ...args, '-'], {
    windowsHide: true,
    maxBuffer: 68000000
  })
}
const signal = (f) => new Float32Array(extract(f, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le').buffer)
const sum = signal(folder + 'Media/Music.wav'),
  mix = signal(file)
const delay = (f, n) => {
  let peak = -Infinity,
    best = 0
  for (let i = -1600; i <= 1600; i++) {
    let x = 0
    for (let j = -2400; j < 4800; j++) x -= (f[n + i + j] - sum[n + j]) ** 2
    if (x > peak) {
      peak = x
      best = i
    }
  }
  return best
}

const shifts = [5, 15, 30, 45, 55].map((t) => delay(mix, t * 48000))
const { measured, changes } = JSON.parse(readFileSync('verification/animation/comparison.json', 'utf8'))
const rot = extract(
  file,
  '-vf',
  'trim=start_frame=450:end_frame=600,setpts=PTS-STARTPTS,scale=480:270',
  '-pix_fmt',
  'rgb24',
  '-f',
  'rawvideo'
)
const points = []
for (let n = 0; n < 150; n++) {
  let count = 0,
    x = 0,
    y = 0
  for (let i = 0; i < 480 * 270; i++) {
    const j = (n * 480 * 270 + i) * 3
    if (rot[j] > 192 && rot[j + 1] > 78 && rot[j + 1] < 184 && rot[j + 2] < 137) {
      x += i % 480
      y += Math.floor(i / 480)
      count++
    }
  }
  if (!count) continue
  points.push((Math.atan2(y / count - 134.5, x / count - 239.5) * 180) / Math.PI)
}
const degrees = points.slice(1).reduce((acc, v, i) => acc + ((v - points[i] + 540) % 360) - 180, 0)
const sub = extract(
  file.replace('.mp4', '_60FPS.mp4'),
  '-vf',
  'scale=320:180',
  '-f',
  'rawvideo',
  '-pix_fmt',
  'rgb24'
)
const bytes = 320 * 180 * 3
const gap = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / bytes
const half = Array.from({ length: 89 }, (_, i) =>
  gap(sub.subarray(i * bytes, (i + 1) * bytes), sub.subarray((i + 1) * bytes, (i + 2) * bytes))
)
const reports = folder + 'Reports/'
const report = JSON.parse(readFileSync(reports + 'Render_Report.json', 'utf8'))
const metrics = {
  degrees,
  points: points.length,
  shifts,
  halfFrames: half.length + 1,
  averageAdjacentMAE: half.reduce((s, v) => s + v, 0) / half.length
}
console.log(metrics)
assert.equal(report.frames, 1800)
assert.equal(report.duration, 60)
assert.ok(shifts.every((x) => Math.abs(x) < 48))
assert.ok(Math.abs(degrees - 720) < 2)
assert.equal(sub.length, 90 * bytes)
assert.ok(half.filter((x) => x > 0.02).length > 85)
writeFileSync(
  reports + 'Animation_Render_Report.json',
  JSON.stringify({ ...report, metrics, changes, measured }, null, 2)
)
const montage = createCanvas(640, 180 * 6),
  c = montage.getContext('2d')
for (const [i, n] of [185, 375, 487, 793, 1050, 1320].entries()) {
  for (const [j, label] of ['preview', 'output'].entries()) {
    const frame = await loadImage(folder + 'Frames/' + label + '-' + String(n).padStart(4, '0') + '.png')
    c.drawImage(frame, j * 320, 180 * i)
  }
}
writeFileSync('verification/animation/compare.png', montage.toBuffer('image/png'))
writeFileSync(
  reports + 'Preview_Export_Comparison.md',
  [
    '# 프로그램 모니터와 출력 프레임',
    '',
    '320×180 RGB 채널별 절대차 평균이다. 프레임별 속성은 Animation_Render_Report.json에 있다.',
    '',
    '|프레임|미리보기|MP4|평균 차이|',
    '|---|---|---|---|',
    ...measured.map(({ n, mae }) => {
      const key = String(n).padStart(4, '0')
      return (
        '|' +
        n +
        '|[보기](../Frames/preview-' +
        key +
        '.png)|[보기](../Frames/output-' +
        key +
        '.png)|' +
        mae.toFixed(3) +
        '|'
      )
    })
  ].join('\n')
)
