import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
const root = 'test-output/Phase50',
  bin = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const hz = 6000,
  path = 'reports/audio-sync.json'
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const results = {}
function signal(file, from, duration) {
  const b = execFileSync(
    bin,
    [
      '-v',
      'error',
      '-xerror',
      '-ss',
      String(from),
      '-i',
      file,
      '-vn',
      '-t',
      String(duration),
      '-ar',
      String(hz),
      '-ac',
      '1',
      '-f',
      'f32le',
      '-'
    ],
    { windowsHide: true }
  )
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}
// Exclude source leading silence and use a 1.35 second mono reference.
// Positive delay means the output trails the original timeline.
function compare(voice, movie, start) {
  const input = signal(voice, 0.2, 1.35),
    out = signal(movie, start + 0.05, 1.65)
  let best = { correlation: -1, frames: null }
  const energy = input.reduce((v, x) => v + x * x, 0)
  if (!energy) throw Error('silent reference')
  for (let k = 0; k <= out.length - input.length; k++) {
    let xy = 0,
      yy = 0
    for (let j = 0; j < input.length; j++) {
      xy += input[j] * out[j + k]
      yy += out[j + k] ** 2
    }
    const c = xy / Math.sqrt(energy * yy)
    if (c > best.correlation) best = { correlation: c, frames: ((k - hz * 0.15) * 30) / hz }
  }
  return best
}
const names = ['BARA_CAREER_TOP10_QA', 'BARA_BALANCED_GROWTH_QA', 'TechData']
for (const id of names) {
  const dir = join(root, id),
    folder = join(dir, 'Exports')
  const name = existsSync(folder) && readdirSync(folder).find((f) => f.endsWith('.mp4'))
  if (!name) continue
  const movie = join(folder, name),
    file = join(dir, id + '.barastudio')

  const p = read(file).project,
    s = p.sequences[0]
  const lane = s.tracks.find((t) => t.id === 'A1'),
    cues = s.captions.tracks[0].cues
  const clips = lane.clips.toSorted((x, y) => x.startFrame - y.startFrame)
  assert.equal(clips.length, cues.length)
  const captionOffset = cues.map((c, i) => c.startFrame - clips[i].startFrame)
  const checks = []
  for (const index of [0, Math.floor(clips.length / 2), clips.length - 1]) {
    const c = clips[index],
      m = p.mediaAssets.find((m) => m.id === c.assetId)
    assert.equal(c.sourceInFrame, 0)
    const r = compare(m.absolutePath, movie, c.startFrame / 30)
    console.log(id, index, r)
    checks.push({ index, sourceStart: c.startFrame, cueStart: cues[index].startFrame, ...r })
  }
  results[id] = { size: readFileSyncSize(movie), checks, captionOffset, count: clips.length }
  writeFileSync(path, JSON.stringify(results, null, 2))
}
if (!process.argv.includes('--available')) {
  for (const id of names)
    assert(
      results[id]?.checks.every((t) => Math.abs(t.frames) <= 1 && t.correlation > 0.6),
      id
    )
}
import { statSync } from 'node:fs'
function readFileSyncSize(file) {
  return statSync(file).size
}
