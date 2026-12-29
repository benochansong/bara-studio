import { it, expect } from 'vitest'
import { resolve } from 'node:path'
import { inspectMedia } from '../../src/main/media/analysis'
import {
  active,
  contentLength,
  newProject,
  type Project,
  type TimelineClip as Clip
} from '../../src/shared/project'
import { decode, encode } from '../../src/main/services/files'
import { applyCommand, makeSequence } from '../../src/renderer/src/timeline/commands'
import { planEdit, type Edit } from '../../src/renderer/src/timeline/editing'
import {
  handles,
  trimPreview,
  type Adjustment,
  type Edge,
  type TrimKind
} from '../../src/renderer/src/timeline/trim'
import { gaps, union } from '../../src/renderer/src/timeline/ripple'
import { endOf, portion } from '../../src/renderer/src/timeline/ranges'
import { SequenceProvider, mediaTime } from '../../src/renderer/src/preview/provider'
import { fps, rational } from '../../src/renderer/src/features/time'

const p = newProject()
for (const n of ['frames.mp4', 'alpha.png', 'tone.wav'])
  p.mediaAssets.push(await inspectMedia(resolve('tests/fixtures', n)))
const a = p.mediaAssets[0]
a.metadata.hasAudio = true
a.metadata.duration = 5
a.metadata.frameRate = 30
const lane = (q: Project, id = 'V1') => active(q).tracks.find((t) => t.id === id)!
const items = (q: Project, id = 'V1') => lane(q, id).clips
const add = (q = p, i = 0, start = 0) =>
  applyCommand(q, {
    type: 'place',
    input: {
      payload: { kind: 'bara-media', projectId: p.id, assetIds: [p.mediaAssets[i].id] },
      start,
      seconds: 5,
      mode: 'bothAV',
      audio: i === 2 ? 'A2' : 'A1',
      video: i === 1 ? 'V2' : 'V1'
    }
  }).project
const base = add()
const edit = (q: Project, op: Edit, confirmed = true) =>
  applyCommand(q, { type: 'edit', op, confirmed, sequenceId: active(q).id }).project
const cut = (q: Project, frame: number, track = 'V1') =>
  edit(q, { kind: 'split', ids: items(q, track).map((c) => c.id), linked: true, frame })
const three = cut(cut(base, 50), 100),
  id = items(three)[1].id
const adjust = (kind: TrimKind, delta: number, edge: Edge = 'start', i = 1): Adjustment => ({
  kind,
  delta,
  linked: true,
  points: [{ id: items(three)[i].id, edge }]
})
function valid(q: Project) {
  const clips = active(q).tracks.flatMap((t) => t.clips)
  expect(new Set(clips.map((c) => c.id)).size).toBe(clips.length)
  for (const c of clips) {
    expect(c.startFrame).toBeGreaterThanOrEqual(0)
    expect(c.durationFrames).toBeGreaterThan(0)
    if (c.sourceSeconds) {
      expect(c.sourceSeconds.start).toBeGreaterThanOrEqual(0)
      expect(c.sourceSeconds.end).toBeLessThanOrEqual(5 + 1e-6)
    }
    if (c.linkedGroupId) expect(clips.filter((v) => v.linkedGroupId === c.linkedGroupId)).toHaveLength(2)
  }
}
it.each([0, 150])('ignores cut at boundary %i', (f) => expect(cut(base, f)).toBe(base))
it.each([1, 30, 149])('splits linked video with independent groups at %i', (f) => {
  const q = cut(base, f),
    v = items(q)
  valid(q)
  expect(v[0].durationFrames + v[1].durationFrames).toBe(150)
  expect(v[0].linkedGroupId).not.toBe(v[1].linkedGroupId)
  expect(v[1].sourceSeconds!.start).toBeCloseTo(f / 30)
  expect(items(q, 'A1')[1].linkedGroupId).toBe(v[1].linkedGroupId)
  expect(contentLength(active(q))).toBe(150)
})
it.each([
  ['V2', 1],
  ['A2', 2]
] as const)('splits non-video on %s', (track, i) => {
  const q = add(p, i)
  expect(items(cut(q, 3, track), track)[1].durationFrames).toBe(items(q, track)[0].durationFrames - 3)
})
it('keeps transform, effects, audio, metadata and local keyframes', () => {
  const q = structuredClone(base),
    c = items(q)[0]
  c.transform.rotation = 23
  c.effects = [{ id: 'e', type: 'grade', enabled: true, params: { a: 1 } }]
  c.metadata = { tag: 'test' }
  c.keyframes = [
    { frame: 15, property: 'x', value: 2 },
    { frame: 35, property: 'x', value: 8 }
  ]
  const [l, r] = items(cut(q, 30))
  expect(l.keyframes).toHaveLength(1)
  expect(r.keyframes[0].frame).toBe(5)
  expect(r).toMatchObject({
    transform: c.transform,
    effects: c.effects,
    metadata: c.metadata,
    assetId: c.assetId
  })
})
it('blocks compound edits on a locked partner and rejects invalid frames', () => {
  const q = structuredClone(three)
  lane(q, 'A1').locked = true
  const old = encode(q)
  expect(() => cut(q, 10)).toThrow('trackLocked')
  expect(() => edit(q, adjust('roll', 10))).toThrow('trackLocked')
  expect(() => edit(q, adjust('slip', 10))).toThrow('trackLocked')
  expect(encode(q)).toEqual(old)
  expect(() => cut(three, 4.5)).toThrow()
  expect(() => edit(three, adjust('trim', NaN))).toThrow()
})
it.each(['start', 'end'] as const)('shortens and extends a trim on %s', (edge) => {
  const d = edge === 'start' ? 15 : -15
  const q = edit(three, adjust('trim', d, edge))
  expect(items(q)[1].durationFrames).toBe(35)
  expect(items(q)[1].sourceSeconds![edge]).toBeCloseTo(((edge === 'start' ? 50 : 100) + d) / 30)
  const r = edit(q, adjust('trim', -d * 3, edge))
  expect(items(r)[1].durationFrames).toBe(50)
  expect(items(edit(three, adjust('trim', d * 10, edge)))[1].durationFrames).toBe(1)
})
it.each(['start', 'end'] as const)('ripple at %s closes time and restores media', (edge) => {
  const d = edge === 'start' ? 12 : -12
  const q = edit(three, adjust('ripple', d, edge))
  expect(contentLength(active(q))).toBe(138)
  expect(items(q)[1].startFrame).toBe(50)
  expect(items(q)[2].startFrame).toBe(88)
  expect(items(q)[2].sourceSeconds).toEqual(items(three)[2].sourceSeconds)
  const back = edit(q, adjust('ripple', -d, edge))
  expect(contentLength(active(back))).toBe(150)
  expect(items(back)[1].sourceSeconds!.start).toBeCloseTo(50 / 30)
  valid(back)
})
it.each([-99, -10, 10, 99])('rolls a shared cut, clamps both handles, delta %i', (n) => {
  const q = edit(three, adjust('roll', n))
  expect(items(q)[0].durationFrames).toBe(Math.max(1, Math.min(99, 50 + n)))
  expect(items(q)[1].sourceSeconds!.start).toBeCloseTo(items(q)[0].sourceSeconds!.end)
  expect(endOf(items(q)[1])).toBe(100)
  valid(q)
})
it.each([-100, -10, 10, 100])('slips a linked interval while keeping duration, delta %i', (n) => {
  const q = edit(three, adjust('slip', n))
  expect(items(q)[1]).toMatchObject({
    durationFrames: 50,
    startFrame: 50,
    sourceInFrame: Math.max(0, Math.min(100, 50 + n))
  })
  expect(items(q, 'A1')[1].sourceSeconds).toEqual(items(q)[1].sourceSeconds)
  valid(q)
})
it.each([-75, -5, 8, 71])('slides a middle clip without touching its source, delta %i', (n) => {
  const q = edit(three, adjust('slide', n)),
    v = items(q)
  expect(v[1].durationFrames).toBe(50)
  expect(v[1].sourceSeconds).toEqual(items(three)[1].sourceSeconds)
  expect(v[1].startFrame).toBe(endOf(v[0]))
  expect(endOf(v[1])).toBe(v[2].startFrame)
  expect(contentLength(active(q))).toBe(150)
  valid(q)
})
it('refuses unsupported slide and slip without changing other lanes', () => {
  const pic = add(p, 1)
  expect(() =>
    edit(pic, {
      kind: 'slip',
      points: [{ id: items(pic, 'V2')[0].id, edge: 'start' }],
      linked: true,
      delta: 1
    })
  ).toThrow('noSlip')
  expect(() => edit(three, adjust('slide', 5, 'start', 0))).toThrow('adjacentRequired')
})
it('changes still duration numerically and rejects invalid edits', () => {
  const q = add(p, 1),
    id = items(q, 'V2')[0].id
  const op: Edit = { kind: 'duration', id, frames: 900, linked: true, ripple: false }
  expect(items(edit(q, op), 'V2')[0].durationFrames).toBe(900)
  for (const frames of [0, 3.14, -1, NaN]) expect(() => edit(q, { ...op, frames })).toThrow()
})
it('protects other tracks and handles sync exclusions when ripple crosses content', () => {
  const q = add(three, 1)
  const op = adjust('ripple', 10)
  expect(() => edit(q, op, false)).toThrow('confirmMultiple')
  expect(items(edit(q, op), 'V2').map((c) => c.durationFrames)).toEqual([50, 90])
  lane(q, 'V2').locked = true
  expect(() => edit(q, op)).toThrow('trackLocked')
  const unsynced = edit(q, { kind: 'sync', tracks: ['V2'], enabled: false })
  expect(items(edit(unsynced, op), 'V2')).toEqual(items(q, 'V2'))
})
it('ordinary delete leaves a gap, ripple merges overlapping selections once', () => {
  const op: Edit = { kind: 'remove', ids: [id], linked: true, ripple: false }
  const q = edit(three, op)
  expect(gaps(active(q))).toEqual([[50, 100]])
  expect(items(q, 'A1')).toHaveLength(2)
  expect(contentLength(active(edit(three, { ...op, ripple: true })))).toBe(100)
  const closed = edit(q, { kind: 'closeGap', frame: 54, track: 'V1' })
  expect(items(closed, 'A1')[1].startFrame).toBe(50)
  expect(contentLength(active(closed))).toBe(100)
  expect(
    union([
      [10, 25],
      [5, 22],
      [50, 55],
      [51, 65]
    ])
  ).toEqual([
    [5, 25],
    [50, 65]
  ])
  const r = edit(three, { ...op, ripple: true, ids: [items(three)[0].id, items(three)[2].id] })
  expect(items(r)[0].startFrame).toBe(0)
  expect(contentLength(active(r))).toBe(50)
  expect(r.mediaAssets).toBe(three.mediaAssets)
})
it('preserves hidden and muted material in sequence gap calculations', () => {
  const q = edit(three, { kind: 'remove', ids: [id], linked: true, ripple: false })
  const r = add(q, 1)
  lane(r, 'V2').visible = false
  expect(gaps(active(r))).toEqual([])
  expect(gaps(active(r), 'V1')).toEqual([[50, 100]])
  expect(() => edit(q, { kind: 'closeGap' }, false)).toThrow('confirmMultiple')
  expect(contentLength(active(edit(q, { kind: 'closeGap' })))).toBe(100)
})
it.each(['lift', 'extract'] as const)('performs range edit %s', (kind) => {
  const q = edit(base, { kind, range: [31, 42], tracks: ['V1', 'A1'] })
  const [l, r] = items(q)
  expect(endOf(l)).toBe(31)
  expect(r.startFrame).toBe(kind === 'lift' ? 42 : 31)
  expect(r.sourceInFrame).toBe(42)
  valid(q)
})
it.each([0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4])(
  'runs rate %f without changing source duration',
  (speed) => {
    const frames = Math.round(150 / speed),
      c = items(base)[0]
    const q = edit(base, {
      kind: 'duration',
      id: c.id,
      frames,
      speed,
      ripple: true,
      linked: true,
      pitch: false
    })
    const v = items(q)[0]
    expect(v.durationFrames).toBe(frames)
    expect(v.sourceSeconds).toEqual(c.sourceSeconds)
    expect(items(q, 'A1')[0].playbackRate).toBe(speed)
    expect(mediaTime(new SequenceProvider(q).at(5).visual!, 5, q.settings.frameRate)).toBeCloseTo(
      (5 * speed) / 30
    )
    expect(decode(encode(q)).sequences).toEqual(q.sequences)
  }
)
it('calculates source handles at 200 percent and rejects excessive speed', () => {
  const c = items(three)[1]
  expect(handles(three, { ...c, playbackRate: 2 })).toEqual({ left: 25, right: 25 })
  expect(() =>
    edit(three, { kind: 'duration', id: c.id, frames: 5, ripple: false, linked: true, speed: 10 })
  ).toThrow('speedLimit')
})
it.each([false, true])(
  'freezes, persists source time, silences the interval and removes hold (replace %s)',
  (replace) => {
    const q = edit(base, {
      kind: 'hold',
      frame: 30,
      id: items(base)[0].id,
      frames: 90,
      replace,
      audio: 'silence'
    })
    const restored = decode(encode(q)),
      c = items(restored)[1],
      view = new SequenceProvider(restored)
    expect(c.holdSeconds).toBe(1)
    expect(mediaTime(view.at(105).visual!, 105, q.settings.frameRate)).toBe(1)
    expect(view.at(75).layers?.filter((l) => !l.muted)).toHaveLength(0)
    expect(contentLength(active(q))).toBe(replace ? 150 : 240)
    expect(items(q, 'A1').at(-1)!.startFrame).toBe(120)
    expect(contentLength(active(edit(restored, { kind: 'removeHold', id: c.id })))).toBe(150)
    valid(q)
  }
)
it.each([23.976, 24, 25, 29.97, 30, 50, 59.94, 60])(
  'maps 60fps footage in a %f sequence without cumulative drift',
  (n) => {
    const q = structuredClone(p)
    q.settings.frameRate = rational(n)
    q.mediaAssets[0].metadata.frameRate = 60
    const r = add(q)
    const c = items(r)[0]
    let part = c
    for (let i = 1; i < 50; i++) part = portion(r, part, i, endOf(c))
    expect(part.sourceSeconds!.start).toBeCloseTo(49 / fps(q.settings.frameRate), 9)
    expect(part.sourceRate!.num).toBe(60)
    expect(part.sourceSeconds!.end).toBe(5)
  }
)
it('replays deterministic randomized valid cuts, rolls, slips and slides', () => {
  let seed = 131
  const sample = (max: number) => {
    seed = (seed * 48271) % 2147483647
    return seed % max
  }
  for (let i = 0; i < 60; i++) {
    const f = sample(149) + 1
    const split = cut(base, f)
    expect(items(split).reduce((s, c) => s + c.durationFrames, 0)).toBe(150)
    const kind = (['roll', 'slip', 'slide'] as const)[sample(3)]
    const q = edit(three, adjust(kind, sample(161) - 80))
    expect(contentLength(active(q))).toBe(150)
    valid(q)
  }
})
it.each([100, 500, 1000, 5000])('benchmarks 2-hour 24-track edits, %i clips', (n) => {
  const q = structuredClone(p),
    s = makeSequence('2h', p.settings, 20, 4)
  q.activeSequenceId = s.id
  q.sequences = [s]
  const list: Clip[] = []
  for (let i = 0; i < n; i++) {
    const track = s.tracks[i % 20],
      c = {
        ...items(base)[0],
        trackId: track.id,
        id: 'b' + i,
        linkedGroupId: undefined,
        startFrame: Math.floor((i * (216000 - 150)) / (n - 1))
      }
    track.clips.push(c)
    list.push(c)
  }
  const op: Adjustment = { kind: 'trim', points: [{ id: 'b0', edge: 'end' }], delta: -2, linked: false }
  trimPreview(q, op)
  const measure = (fn: () => unknown, count = 5) => {
    const t = performance.now()
    for (let j = 0; j < count; j++) fn()
    return +((performance.now() - t) / count).toFixed(3)
  }
  expect(contentLength(s)).toBe(216000)
  console.info(
    'EDIT_BENCH',
    JSON.stringify({
      n,
      split: measure(() => planEdit(q, { kind: 'split', ids: ['b0'], linked: false, frame: 65 })),
      trim: measure(() => trimPreview(q, op), 100),
      ripple: measure(() => planEdit(q, { ...op, kind: 'ripple' })),
      remove: measure(() =>
        planEdit(q, { kind: 'remove', ids: list.slice(0, 50).map((c) => c.id), linked: false, ripple: false })
      ),
      gaps: measure(() => gaps(s)),
      provider: measure(() => new SequenceProvider(q).at(90000)),
      memory: Math.round(process.memoryUsage().heapUsed / 1048576)
    })
  )
})

it('keeps unrelated audio intact after inserting, resizing and removing a silent hold', () => {
  const q = add(base, 2, 45)
  const held = edit(q, {
    kind: 'hold',
    frame: 30,
    id: items(q)[0].id,
    frames: 15,
    replace: false,
    audio: 'silence'
  })
  const h = items(held)[1]
  const longer = edit(held, { kind: 'duration', id: h.id, frames: 45, ripple: true, linked: true })
  expect(items(longer, 'A1')[1].startFrame).toBe(75)
  expect(items(longer, 'A2')).toEqual(items(q, 'A2'))
  const final = edit(longer, { kind: 'removeHold', id: h.id })
  expect(items(final, 'A2')).toEqual(items(q, 'A2'))
  expect(items(final, 'A1')[1].startFrame).toBe(30)
})
it('keeps media assets on full delete, and disabled clips still protect their occupied span', () => {
  const off = applyCommand(base, { type: 'enabled', ids: [items(base)[0].id], enabled: false }).project
  expect(new SequenceProvider(off).at(20).visual).toBeUndefined()
  expect(gaps(active(off), 'V1')).toEqual([])
  const q = edit(off, { kind: 'remove', ids: [items(off)[0].id], linked: true, ripple: false })
  expect(contentLength(active(q))).toBe(0)
  expect(q.mediaAssets).toEqual(p.mediaAssets)
})
it('retains complete transaction data and guards stale or offline requests', () => {
  const op: Edit = { kind: 'split', ids: [items(base)[0].id], frame: 35, linked: true }
  const command = { type: 'edit' as const, op, sequenceId: active(base).id }
  const result = applyCommand(base, command)
  expect(result.transaction?.created).toHaveLength(2)
  expect(result.transaction?.affected).toEqual(['V1', 'A1'])
  expect(result.before).toBe(base)
  expect(() => applyCommand(base, { ...command, sequenceId: 'stale' })).toThrow('invalidDrop')
  expect(() => applyCommand(base, { ...command, offline: [a.id] })).toThrow('missingSource')
})
