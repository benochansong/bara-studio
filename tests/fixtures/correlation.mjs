import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const run = (args) =>
  execFileSync(ff, ['-v', 'error', '-nostdin', ...args], { windowsHide: true, maxBuffer: 160 * 1024 * 1024 })
export const pcm = (file) => {
  const bytes = run(['-i', file, '-map', '0:a:0', '-ac', '1', '-ar', '48000', '-f', 's16le', '-'])
  return new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2)
}
export const rgb = (file, frame) =>
  run([
    '-ss',
    (frame / 30).toFixed(8),
    '-i',
    file,
    '-frames:v',
    '1',
    '-vf',
    'scale=320:180:flags=bicubic',
    '-pix_fmt',
    'rgb24',
    '-f',
    'rawvideo',
    '-'
  ])
export function measure(voice, out, where) {
  // Compare the source's strongest 0.5 s of voice with the actual AAC mix.
  const window = 24000
  let loud = -1,
    from = 0
  for (let i = 0; i + window <= voice.length; i += 4000) {
    let e = 0
    for (let n = 0; n < window; n += 8) e += voice[i + n] ** 2
    if (e > loud) {
      loud = e
      from = i
    }
  }
  const width = Math.min(voice.length - from, window)
  function correlation(delta, stride) {
    let x = 0,
      y = 0,
      xy = 0
    for (let i = from; i < from + width; i += stride) {
      const a = voice[i],
        b = out[i + where + delta] ?? 0
      x += a * a
      y += b * b
      xy += a * b
    }
    return xy / (Math.sqrt(x * y) || 1)
  }
  let offset = 0,
    peak = -1
  for (let d = -3200; d <= 3200; d += 4) {
    const r = correlation(d, 16)
    if (r > peak) {
      peak = r
      offset = d
    }
  }
  const center = offset
  peak = -1
  for (let d = center - 4; d <= center + 4; d++) {
    const r = correlation(d, 1)
    if (r > peak) {
      peak = r
      offset = d
    }
  }
  return { offset, correlation: peak }
}
