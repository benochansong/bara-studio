import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const decode = (file, ...args) =>
  execFileSync(ff, ['-loglevel', 'error', '-i', file, ...args, 'pipe:1'], {
    maxBuffer: 128000000,
    windowsHide: true
  })
const audio = (file) => {
  const bytes = decode(file, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le')
  return new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4)
}
export function inspect(name, frames, withVoice = false) {
  const root = resolve('test-output', name),
    file = join(root, 'Exports', name + '.mp4')
  const rgb = decode(file, '-an', '-vf', 'scale=64:36:flags=area', '-pix_fmt', 'rgb24', '-f', 'rawvideo')
  const size = 64 * 36 * 3,
    blacks = [],
    stalls = [],
    lags = []
  assert.equal(rgb.length / size, frames)
  let prev
  for (let i = 0; i < frames; i++) {
    const frame = rgb.subarray(i * size, (i + 1) * size)
    if (frame.every((v) => v <= 10)) blacks.push(i)
    if (prev && prev.equals(frame)) stalls.push(i)
    prev = frame
  }
  if (withVoice) {
    const actual = audio(file),
      music = audio(join(root, 'Media', 'Music.wav')),
      voice = audio(join(root, 'Media', 'Narration Test.wav'))
    for (let sec = 5; sec < 60; sec += 5) {
      let peak = -1,
        offset = 0
      for (let lag = -1600; lag <= 1600; lag++) {
        let xy = 0,
          xx = 0,
          yy = 0
        for (let j = sec * 48000 - 4800; j < sec * 48000 + 4800; j += 3) {
          const x = actual[j + lag],
            y = music[j] + voice[j % (9 * 48000)]
          xy += x * y
          xx += x * x
          yy += y * y
        }
        const corr = xy / Math.sqrt(xx * yy)
        if (corr > peak) {
          peak = corr
          offset = lag
        }
      }
      lags.push({ sec, peak, offset })
    }
  }
  return { name, frames, blacks, unchangedConsecutive: stalls.length, lags }
}
if (process.argv[2] === 'transitions') {
  const stats = [
    inspect('BARA_TRANSITION_DEMO', 1800, true),
    inspect('BARA_TRANSITION_SHOWCASE', 1770),
    inspect('BARA_AUTO_TRANSITION_100', 15000)
  ]
  writeFileSync('verification/transitions/continuity.json', JSON.stringify(stats, null, 2))
  console.log(JSON.stringify(stats).slice(0, 1200))
  assert(stats[0].lags.every((v) => v.peak > 0.94 && Math.abs(v.offset) < 5))
}

if (process.argv[2] === 'titles') {
  const stats = [
    inspect('BARA_TITLE_DESIGN_DEMO', 1800, true),
    inspect('BARA_TITLE_SHOWCASE', 2400),
    inspect('BARA_TITLE_SHOWCASE_VERTICAL', 2400),
    inspect('BARA_RANKING_DEMO', 900),
    inspect('BARA_TEXT_STRESS_TEST', 15000)
  ]
  writeFileSync('verification/titles/continuity.json', JSON.stringify(stats, null, 2))
  console.log(JSON.stringify(stats).slice(0, 1500))
  assert(stats[0].lags.every((v) => v.peak > 0.94 && Math.abs(v.offset) < 5))
}
