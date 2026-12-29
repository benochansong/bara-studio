import { readFileSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pcm, measure, rgb } from './correlation.mjs'
import assert from 'node:assert/strict'
for (const id of process.argv.slice(2)) {
  const root = resolve('test-output', id),
    movie = join(root, 'Exports', id + '.mp4')
  const p = JSON.parse(readFileSync(join(root, id + '.barastudio'), 'utf8')).project,
    s = p.sequences[0]
  const d = s.narration,
    u = s.sync,
    t = d.placed.timing,
    cues = s.captions.tracks[0].cues
  const take = (i) => d.segments[i].takes.find((x) => x.id === t[i].take)
  const startError = [],
    endError = []
  for (const [i, c] of cues.entries()) {
    const k = take(i).quality
    const lo = Math.max(0, (t[i].start + k.leading) / 1600 - u.config.lead * 0.03)
    const hi = Math.min(u.duration, (t[i].end - k.trailing) / 1600 + u.config.tail * 0.03)
    startError.push(Math.abs(c.startFrame - lo))
    endError.push(Math.abs(c.endFrame - hi))
  }
  const out = pcm(movie),
    long = u.duration === 36000
  const samples = long ? [0, 45, 91, 137, 182] : u.scenes.map((a) => t.findIndex((x) => x.id === a.lines[0]))
  const audio = samples.map((i) => {
    const m = p.mediaAssets.find((x) => x.id === take(i).asset)
    const voice = pcm(resolve(root, m.relativePath))
    assert.equal(voice.length, t[i].end - t[i].start)
    return { index: i, start: t[i].start, ...measure(voice, out, t[i].start) }
  })
  const windows = []
  if (long)
    for (const f of [0, 9000, 18000, 27000, 35970]) {
      const n = f === 35970 ? 29 : 15
      const a = rgb(movie, f + n),
        b = rgb(join(root, 'Exports', 'Window' + f + '.mp4'), n)
      assert.equal(a.length, 320 * 180 * 3)
      assert.equal(a.length, b.length)
      const mae = a.reduce((sum, v, j) => sum + Math.abs(v - b[j]), 0) / a.length
      windows.push({ frame: f + n, mae })
    }
  const result = {
    frames: u.duration,
    lastSample: t.at(-1).end,
    maxStartErrorFrames: Math.max(...startError),
    maxEndErrorFrames: Math.max(...endError),
    audio,
    windows
  }
  writeFileSync(join(root, 'Reports', 'OutputSync.json'), JSON.stringify(result, null, 2))
  console.log(id, result)
  assert(result.maxStartErrorFrames <= 1 && result.maxEndErrorFrames <= 1)
  assert(audio.every((x) => Math.abs(x.offset) <= 1600 && x.correlation > 0.65))
  assert(windows.every((x) => x.mae < 8))
}
