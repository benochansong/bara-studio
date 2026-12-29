import { it, expect } from 'vitest'
import { active, contentLength } from '../../src/shared/project'
import { snapshotForRender } from '../../src/shared/render'
import { plan, segments, timeAt, frameAt, sec } from '../../src/main/render/plan'
import { panFilter, soundFilters } from '../../src/main/render/graph'
import { options, ratio } from '../../src/shared/engine'
import { scale } from '../../src/main/engine/codec'
import { p, added, clips, src, cmd, cut } from './historyFixture'
const original = cmd(p, { type: 'place', input: src() })
const input = (project = original, start = 0, end = 150, output = {}) =>
  snapshotForRender({ project, range: { start, end }, output })
const tr = (q = original, id = 'V1') => active(q).tracks.find((v) => v.id === id)!
const r = original.settings.frameRate
it('refuses an empty sequence and invalid boundaries', () => {
  expect(() => input(p)).toThrow()
  for (const [a, b] of [
    [0, 0],
    [1, 1],
    [80, 1],
    [-1, 1],
    [0, 151],
    [0.2, 10]
  ])
    expect(() => input(original, a, b)).toThrow()
})
it('detaches the job from subsequent edits and nested mutations', () => {
  const q = structuredClone(original),
    job = input(q)
  clips(q)[0].transform.x = 250
  expect(plan(job).video[0].clip.transform.x).toBe(0)
  expect(() => {
    clips(job.project)[0].transform.x = 55
  }).toThrow()
  expect(Object.isFrozen(job.output)).toBe(true)
})
it('turns an A/V pair into exactly one picture and one audio item', () => {
  const v = plan(input())
  expect(v.audio).toHaveLength(1)
  expect(v.video).toHaveLength(1)
  expect(v.video[0].clip.linkedGroupId).toBe(v.audio[0].clip.linkedGroupId)
  expect(v.samples).toBe(240000)
  expect(v.frames).toBe(150)
  expect(v.errors).toEqual([])
})
it('subrange across a linked cut retains exclusive source boundaries', () => {
  const q = cmd(original, cut(original, 70)),
    v = plan(input(q, 69, 71))
  for (const pair of [v.video, v.audio]) {
    expect(pair.map((x) => [x.start, x.end])).toEqual([
      [69, 70],
      [70, 71]
    ])
    expect(timeAt(pair[0].clip, 70, r)).toBeCloseTo(timeAt(pair[1].clip, 70, r))
    expect(timeAt(pair[1].clip, 71, r)).toBeCloseTo(71 / 30)
  }
  expect(plan(input(q, 70, 71)).video).toHaveLength(1)
})
it('keeps transparent images above the base and preserves gaps', () => {
  const q = cmd(original, { type: 'place', input: src(1, 5, 'V2') })
  const v = plan(input(q, 0, 45))
  expect(v.video.map((x) => x.clip.type)).toEqual(['video', 'image'])
  expect(v.video[1].start).toBe(5)
  expect(v.video[1].end).toBe(35)
  const delayed = cmd(p, { type: 'place', input: src(1, 45) })
  expect(plan(input(delayed, 0, 45)).warnings).toEqual(
    expect.arrayContaining(['silence', 'background', 'empty'])
  )
})
it.each(['visible', 'enabled', 'locked', 'clip', 'opacity'])('track and clip state %s', (key) => {
  const q = structuredClone(original),
    v = tr(q)
  if (key === 'enabled' || key === 'visible') v[key] = false
  else if (key === 'locked') v.locked = true
  else if (key === 'opacity') v.clips[0].transform.opacity = 0
  else v.clips[0].enabled = false
  expect(plan(input(q)).video).toHaveLength(key === 'locked' ? 1 : 0)
})
it('flags effects and keyframes with the actual clip id', () => {
  const v = plan(input(added))
  expect(v.errors.map((e) => e.split('|')[0])).toEqual(['effect', 'keyframes'])
  expect(v.errors.every((e) => e.endsWith(clips(added)[0].id))).toBe(true)
})
it.each(['24', '25', '30', '60', '24000/1001', '30000/1001', '60000/1001'])(
  'conserves frame and sample totals at %s fps',
  (fps) => {
    const v = plan(input(original, 0, 150, { fps }))
    expect(v.frames).toBe(Math.round(ratio(fps) * 5))
    const marks = [0, 1, 3, 15, 51, 112, 150].map((n) => frameAt(n, r, ratio(fps)))
    expect(marks.slice(1).reduce((sum, n, i) => sum + n - marks[i], 0)).toBe(v.frames)
    expect(v.samples).toBe(48000 * 5)
  }
)
it.each([0.25, 0.5, 1, 2, 4])('maps source rate %s and clamps freeze time', (speed) => {
  const c = structuredClone(clips(original)[0])
  Object.assign(c, { sourceSeconds: { start: 1, end: 5 }, startFrame: 4, playbackRate: speed })
  expect(timeAt(c, 34, r)).toBe(1 + speed)
  c.holdSeconds = 3.25
  expect(timeAt(c, 34, r)).toBe(3.25)
  expect(timeAt(c, 90, r)).toBe(3.25)
})
it('checks source lengths, held frames, container compatibility and muted tracks', () => {
  const q = structuredClone(original),
    c = clips(q)[0]
  c.sourceSeconds = { start: 1, end: 2 }
  expect(plan(input(q)).errors[0]).toMatch(/^range/)
  c.holdSeconds = 1
  expect(plan(input(q)).errors).toEqual([])
  expect(plan(input(q, 0, 30, { format: 'webm' })).errors).toContain('incompatible')
  tr(q, 'A1').muted = true
  expect(plan(input(q, 0, 30, { format: 'wav', audio: 'pcm_s24le' })).errors).toContain('noAudio')
})
it('respects multiple solos, mute, individual stems and explicit selection', () => {
  const q = structuredClone(original)
  for (const k of ['A2', 'A3', 'A4']) tr(q, k).clips = [{ ...clips(q, 'A1')[0], trackId: k, id: k }]
  expect(plan(input(q)).audio).toHaveLength(4)
  tr(q, 'A2').solo = tr(q, 'A4').solo = true
  expect(plan(input(q)).audio.map((x) => x.track.id)).toEqual(['A2', 'A4'])
  tr(q, 'A2').muted = true
  expect(plan(input(q)).audio.map((x) => x.track.id)).toEqual(['A4'])
  const stem = plan({
    ...input(q, 0, 150, { format: 'wav', audio: 'pcm_s24le' }),
    tracks: ['A2'],
    includeMuted: true
  })
  expect(stem.audio[0].track.id).toBe('A2')
  expect(stem.video).toHaveLength(0)
  expect(stem.samples).toBe(240000)
  expect(plan({ ...input(q), clips: ['A4'] }).audio).toHaveLength(1)
})
it.each([0.25, 0.5, 2, 4])('builds precise retime, gain, pan, resample and bypass filters at %sx', (v) => {
  const q = structuredClone(original),
    a = clips(q, 'A1')[0]
  if (a.type !== 'audio') throw Error()
  a.audio.gainDb = -3
  a.playbackRate = v
  tr(q, 'A1').volume = -3
  tr(q, 'A1').pan = 50
  const cfg = input(q, 0, 30),
    item = plan(cfg).audio[0]
  const ops = soundFilters(item, cfg, 44100)
  expect(ops).toContain('aresample=44100')
  expect(ops).toContain('volume=0.501187234')
  expect(ops).toContain(panFilter(50))
  expect(ops.filter((x) => x.startsWith('atempo='))).toHaveLength(Math.abs(Math.log2(v)))
  expect(soundFilters(item, { ...cfg, raw: true }, 48000).join(',')).not.toMatch(/volume=|pan=/)
})
it.each(['fit', 'fill', 'stretch', 'original'])('scaling %s handles portrait and square', (fit) => {
  for (const height of [1080, 1920]) {
    const op = scale(options.parse({ width: 1080, height, fit }))
    expect(op).toContain(
      fit === 'fill' ? 'crop=' : fit === 'fit' ? 'pad=' : fit === 'original' ? 'null' : 'scale='
    )
  }
})
it('splits 4096 edits without holes or overlaps', () => {
  const q = structuredClone(original),
    v = tr(q),
    c = v.clips[0]
  v.clips = Array.from({ length: 4096 }, (_, i) => ({
    ...c,
    id: 'part' + i,
    startFrame: 30 * i,
    durationFrames: 30
  }))
  const n = contentLength(active(q)),
    job = plan(input(q, 0, n)),
    spans = segments(job)
  expect(spans.length).toBeGreaterThan(100)
  expect(spans.at(-1)!.end).toBe(n)
  expect(
    spans.every(
      (s, i) => s.start === (spans[i - 1]?.end ?? 0) && s.items.length <= 26 && sec(s.end - s.start, r) <= 300
    )
  ).toBe(true)
  expect(job.video).toHaveLength(4096)
})
