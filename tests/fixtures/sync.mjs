import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const folder = 'test-output/BARA_STUDIO_FIRST_RENDER/Exports/BARA_STUDIO_',
  file = folder + 'FIRST_RENDER.mp4'
function extract(f, ...args) {
  return execFileSync('resources/ffmpeg/win32-x64/ffmpeg.exe', ['-v', 'error', '-i', f, ...args, '-'], {
    windowsHide: true,
    maxBuffer: 32000000
  })
}
const patch = extract(file, '-vf', 'crop=80:6:140:924,scale=1:1', '-pix_fmt', 'rgb24', '-f', 'rawvideo')
assert.equal(patch.length, 1800 * 3)
const signal = (f) => new Float32Array(extract(f, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le').buffer)
const a = signal(folder + 'A3_SFX.wav'),
  mix = signal(file),
  wav = signal(folder + 'Full_Mix.wav')
const parts = ['A1_Narration', 'A2_Music', 'A4_Ambience'].map((k) => signal(folder + k + '.wav'))
const sum = new Float32Array(a.length)
for (let i = 0; i < a.length; i++) sum[i] = a[i] + parts.reduce((v, p) => v + p[i], 0)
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
const rows = [5, 15, 30, 45, 55].map((t) => {
  const n = t * 30,
    i = t * 48000,
    green = [-1, 0, 5, 6].map((d) => patch[(n + d) * 3 + 1])
  return {
    t,
    n,
    green,
    a3: a.findIndex((v, j) => j >= i - 500 && Math.abs(v) > 0.001) - i,
    wav: delay(wav, i),
    aac: delay(mix, i)
  }
})
console.log(rows)
writeFileSync('verification/render/sync.json', JSON.stringify(rows, null, 2))
for (const row of rows) {
  assert.ok(row.green[0] < 190 && row.green[1] > 190 && row.green[2] > 190 && row.green[3] < 190)
  assert.ok(Math.abs(row.a3) <= 3 && Math.abs(row.wav) <= 4 && Math.abs(row.aac) <= 48)
}
