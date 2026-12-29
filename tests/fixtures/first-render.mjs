import { studioArt } from './art.mjs'
// Procedural test assets for the editor. Final assembly runs through the app's own render pipeline.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
const root = resolve('test-output/BARA_STUDIO_FIRST_RENDER/Media')
mkdirSync(root, { recursive: true })
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const { png, backdrop, mark, type, gradient, white, blue, mint, pi, tau, sin, cos, createCanvas } =
  studioArt(root)
function waves(c, t, k, opacity = 1) {
  c.save()
  c.globalAlpha = opacity
  const g = c.createLinearGradient(0, 0, 1920, 0)
  g.addColorStop(0, '#447dff00')
  g.addColorStop(0.4, '#5d8eff')
  g.addColorStop(0.75, k === 1 ? '#a08bff' : '#58e7d2')
  g.addColorStop(1, '#4084fe')
  c.strokeStyle = g
  for (let i = 0; i < 40; i++) {
    c.beginPath()
    c.lineWidth = i % 6 === 0 ? 2.5 : 1.25
    for (let x = 0; x <= 1940; x += 8) {
      const u = x / 1920
      const y =
        620 +
        sin(t + u * 6 + i * 0.06) * 120 +
        (i - 20) * 7 +
        sin(u * 9 - t * 0.8 + i * 0.032) * 220 * u +
        sin(u * 15 + t + i * 0.04) * 80 * u
      c.lineTo(x, y)
    }
    c.stroke()
  }
  c.restore()
}
function rings(c, t, k) {
  c.save()
  c.translate(1330, 535)
  c.rotate(t * 0.19)
  for (let i = 0; i < 76; i++) {
    const f = i / 76
    c.strokeStyle = 'hsla(' + (k ? 217 + 52 * f : 165 + 59 * f) + ',95%,73%,' + (0.26 + 0.64 * f) + ')'
    c.lineWidth = i % 10 === 0 ? 3 : 1.65
    c.beginPath()
    const y = sin(t + f * 5) * 32
    c.ellipse(
      cos(t + f * 6) * 74,
      y,
      355 - 60 * cos(t + f * 6),
      95 + 55 * sin(t * 0.45 + f * 6),
      f * pi * 1.7 + t * 0.25,
      0,
      tau
    )
    c.stroke()
  }
  c.restore()
}
function chapter(c, n, one, two, tag) {
  mark(c, 112, 84, 0.42)
  type(c, 'BARA STUDIO', 172, 117, 31)
  type(c, '0' + n + '    /    07', 1804, 117, 26, '#9bb1d8', false, 'right')
  type(c, '0' + n + '    ───    ' + tag, 112, 375, 28, mint)
  type(c, one, 104, 520, 125)
  type(c, two, 104, 655, 125, '#87abff')
  c.fillStyle = '#ffffff2b'
  c.fillRect(112, 958, 1696, 3)
  c.fillStyle = blue
  c.fillRect(112, 958, (1696 * n) / 7, 4)
}
png('Intro', (c) => {
  mark(c, 384, 436, 1.5)
  type(c, 'BARA STUDIO', 582, 567, 143)
  type(c, 'P H A S E   0 1     /     E D I T O R   T E S T', 960, 681, 28, mint, true, 'center')
})
png('End', (c) => {
  mark(c, 886, 235, 1.5)
  type(c, 'BARA STUDIO', 960, 567, 148, white, true, 'center')
  type(c, 'AI-Powered Video Creation Studio', 960, 654, 46, '#c5d6fa', false, 'center')
  type(c, 'P H A S E   1   T E S T', 960, 818, 29, mint, true, 'center')
})
png(
  'Plate',
  (c) => {
    backdrop(c)
    waves(c, 3, 0, 0.3)
  },
  1440,
  810
)
png('Orbit', (c) => rings(c, 1.1, 1), 1280, 720)
png(
  'Signal',
  (c) => {
    c.strokeStyle = mint
    c.lineWidth = 4
    c.beginPath()
    c.arc(1330, 535, 422, 0, tau)
    c.stroke()
    c.fillStyle = white
    c.beginPath()
    c.arc(1752, 535, 14, 0, tau)
    c.fill()
  },
  960,
  540
)
png('Flash', (c) => {
  c.fillStyle = mint
  c.fillRect(112, 920, 144, 12)
  c.fillStyle = white
  c.fillRect(264, 920, 34, 12)
})
for (const [i, a, b, tag] of [
  [2, 'Video', 'editing', 'CUTS'],
  [3, 'Image', 'composition', 'ALPHA'],
  [4, 'Multi-track', 'editing', 'LAYERS'],
  [5, 'Precision', 'editing', 'RETIME'],
  [6, 'Audio', 'mixing', 'FOUR TRACKS']
])
  png('Chapter ' + i, (c) => chapter(c, i, a, b, tag))
for (const [key, label] of [
  ['Slow', '0.5×   /   SLOW'],
  ['Fast', '2×   /   FAST'],
  ['Still', 'HOLD   /   02 s']
])
  png(key, (c) => type(c, label, 116, 754, 34, mint))
async function movie(name, k) {
  const path = join(root, name + '.mp4')
  if (existsSync(path)) return
  const w = 1280,
    h = 720,
    canvas = createCanvas(w, h),
    c = canvas.getContext('2d')
  const proc = spawn(
    ff,
    [
      '-v',
      'error',
      '-n',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      '1280x720',
      '-r',
      '30',
      '-i',
      'pipe:0',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '14',
      '-pix_fmt',
      'yuv420p',
      path
    ],
    { windowsHide: true, stdio: ['pipe', 'ignore', 'inherit'] }
  )
  c.scale(2 / 3, 2 / 3)
  for (let f = 0; f < 300; f++) {
    const t = f / 30
    backdrop(c, k === 2 ? 1 : 0)
    if (k === 1) rings(c, t, 0)
    else if (k === 2) waves(c, t, 1)
    else if (k === 0) {
      waves(c, t, 0, 0.18)
      gradient(c, 960 + sin(t) * 260, 470, 750, '#18235168')
    } else {
      for (let i = 0; i < 4; i++) {
        const y = 303 + i * 166
        type(c, ['A1   SIGNAL', 'A2   MUSIC', 'A3   SFX', 'A4   AIR'][i], 1000, y - 81, 25, '#b9caea')
        for (let j = 0; j < 80; j++) {
          const v = 0.5 + 0.5 * sin(i * 4 + t * 5 + j * 0.39) * cos(j * 0.028 + t * 2 + i)
          const height =
            8 +
            v *
              (i === 0
                ? t > 0.5 && t % 1 < 0.33
                  ? 94
                  : 18
                : i === 1
                  ? 76
                  : i === 2
                    ? t % 5 < 0.3
                      ? 101
                      : 4
                    : 32)
          c.fillStyle = [blue, mint, '#b09bff', '#639dcc'][i]
          c.fillRect(1000 + j * 10, y - height / 2, 6, height)
        }
      }
    }
    if (!proc.stdin.write(canvas.data())) await once(proc.stdin, 'drain')
  }
  proc.stdin.end()
  const [code] = await once(proc, 'close')
  if (code) throw Error(name)
  console.log(name)
}
const sample = 48000
function sound(name, len, fn) {
  const path = join(root, name + '.wav')
  if (existsSync(path)) return
  const n = sample * len,
    b = Buffer.alloc(44 + n * 4)
  b.write('RIFF')
  b.writeUInt32LE(b.length - 8, 4)
  b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(2, 22)
  b.writeUInt32LE(sample, 24)
  b.writeUInt32LE(sample * 4, 28)
  b.writeUInt16LE(4, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(n * 4, 40)
  for (let i = 0; i < n; i++) {
    const t = i / sample
    const a = fn(t) * Math.min(1, t * 100, (len - t) * 20) * 32767
    b.writeInt16LE(a, 44 + 4 * i)
    b.writeInt16LE(a, 46 + 4 * i)
  }
  writeFileSync(path, b, { flag: 'wx' })
}
const tone = (hz, t) => sin(tau * hz * t)
sound('Music', 60, (t) => {
  const note = [
    261.63, 392, 493.88, 587.33, 329.63, 392, 523.25, 659.25, 220, 329.63, 440, 523.25, 196, 293.66, 392,
    493.88
  ][Math.floor(t * 2) % 16]
  const local = t % 0.5
  return (
    Math.min(1, t, 60 - t) *
    (0.19 * tone(note, local) * Math.exp(-5 * local) * Math.min(1, local * 90) +
      0.095 * tone([65.41, 82.41, 110, 98][Math.floor(t / 2) % 4], t % 2) * sin((pi * (t % 2)) / 2))
  )
})
sound('Narration Test', 9, (t) =>
  t % 1 < 0.28 ? 0.23 * tone(495 + 55 * (Math.floor(t) % 4), t % 1) * sin((pi * (t % 1)) / 0.28) ** 2 : 0
)
sound('SFX', 1, (t) => 0.38 * (tone(1240, t) + 0.35 * tone(1860, t)) * Math.exp(-12 * t))
let seed = 90210,
  air = 0
sound('Ambience', 40, (t) => {
  seed = (1664525 * seed + 1013904223) >>> 0
  air = 0.97 * air + 0.03 * (seed / 2147483648 - 1)
  return 0.35 * air * (0.6 + 0.3 * sin(t))
})
for (const [i, k] of ['Atmosphere', 'Spiral', 'Wave', 'Meters'].entries()) await movie(k, i)
