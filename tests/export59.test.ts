import { test, expect } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { decode } from '../src/main/services/files'
import { production58 } from './production58'
import { directory59, produce, read59, run59 } from './validate59'
const scene = () => read59('Studio57-FKKpUO/Kinetic')
const root = directory59('Validation')
console.log(root)
test('01 bilingual edit', async () => {
  const p = decode(readFileSync(await production58(root), 'utf8'))
  await produce(root, 'Edit', p, 1800)
  writeFileSync('qa-results/videos/latest-edit.json', JSON.stringify({ root }))
}, 1800000)
test('02 portrait career reel', async () => {
  await produce(root, 'Shorts', read59('Phase50/Career_TOP10_Shorts/Career_TOP10_Shorts'), 900, 1080, 1920)
}, 1800000)
test('03 4K output from HD input', async () => {
  await produce(root, 'UHD', scene(), 300, 3840, 2160)
}, 1800000)
test('04 kinetic camera bake', async () => {
  await produce(root, 'Kinetic', scene(), 900)
}, 1800000)
test('05 timing card with six audio pulses', async () => {
  const p = scene()
  const s = p.sequences[0]
  const title = read59('BARA_SUBTITLE_DEMO/BARA_SUBTITLE_DEMO').sequences[0].tracks.find(
    (t) => t.id === 'V4'
  )!.clips[0]
  if (title.type !== 'text') throw Error('title required')
  const times = [5, 15, 25, 35, 45, 55]
  for (const t of s.tracks) if (t.id !== 'A1') t.clips = []
  p.mediaAssets = p.mediaAssets.filter((a) => a.type === 'audio')
  for (const n of times) {
    const v = structuredClone(title)
    v.id = randomUUID()
    v.startFrame = n * 30
    v.durationFrames = v.sourceOutFrame = 9
    v.text = { value: '████   ' + n + ' s', font: 'Malgun Gothic', color: '#ffffff', size: 144 }
    s.tracks.find((t) => t.id === 'V4')!.clips.push(v)
  }
  const out = await produce(root, 'Sync', p, 1800)
  const a = run59('ffmpeg', ['-i', out, '-ac', '1', '-f', 'f32le', '-'])
  const pulses: number[] = []
  let prev = -1e6
  for (let i = 0; i < a.length / 4; i++)
    if (Math.abs(a.readFloatLE(i * 4)) > 0.02) {
      if (i - prev > 4800) pulses.push(i / 48000)
      prev = i
    }
  expect(pulses).toHaveLength(6)
  const frames = run59('ffmpeg', ['-i', out, '-vf', 'scale=96:54', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'])
  const bright = (n: number) => frames.subarray(5184 * n, 5184 * (n + 1)).some((v) => v > 120)
  const marks = times.map((seconds, i) => ({
    seconds,
    signal: pulses[i],
    ms: 1000 * (pulses[i] - seconds),
    onset: !bright(seconds * 30 - 1) && bright(seconds * 30)
  }))
  writeFileSync(join(root, 'sync.json'), JSON.stringify(marks, null, 2))
  for (const m of marks) {
    expect(m.onset).toBe(true)
    expect(Math.abs(m.ms)).toBeLessThan(1000 / 30)
  }
  const [, audio] = JSON.parse(readFileSync(join(root, 'Sync', 'validation.json'), 'utf8')).streams
  expect(audio).toMatchObject({ sample_rate: '48000', channels: 2, codec_name: 'aac' })
}, 1800000)
