import { it, expect } from 'vitest'
import { resolve } from 'node:path'
import { active, newProject, type Project, type TimelineClip as Clip } from '../../src/shared/project'
import { inspectMedia } from '../../src/main/media/analysis'
import { encode, decode } from '../../src/main/services/files'
import { applyCommand, makeSequence, type Placement } from '../../src/renderer/src/timeline/commands'
import {
  createPlacementPlan,
  nearestEdge,
  indexFor,
  type Request,
  type Move,
  type Mode
} from '../../src/renderer/src/timeline/placement'
import { edgeSpeed } from '../../src/renderer/src/timeline/drag'
import { candidates } from '../../src/renderer/src/timeline/viewport'
import { endOf } from '../../src/renderer/src/timeline/ranges'
const p = newProject()
for (const name of ['frames.mp4', 'alpha.png', 'tone.wav', 'bars.mp4'])
  p.mediaAssets.push(await inspectMedia(resolve('tests/fixtures', name)))
p.mediaAssets[0].metadata.duration = 5
p.mediaAssets[0].metadata.hasAudio = true
p.mediaAssets[3].metadata.duration = 1.58
const src = (i: number, start = 0, seconds = 1): Placement => ({
  payload: { kind: 'bara-media', projectId: p.id, assetIds: [p.mediaAssets[i].id] },
  start,
  video: 'V1',
  audio: 'A1',
  seconds,
  mode: 'bothAV'
})
const media = (...items: Placement[]): Request => ({ mode: 'normalMode', media: items })
const apply = (p: Project, r: Request, confirmed = true) =>
  applyCommand(p, { type: 'placement', plan: createPlacementPlan(p, r), confirmed }).project
const clips = (p: Project, id = 'V1') => active(p).tracks.find((t) => t.id === id)!.clips
const base = apply(p, media(src(0)))
const id = clips(base)[0].id
const move = (patch: Partial<Move> = {}): Request => ({
  mode: 'normalMode',
  move: { ids: [id], anchor: id, target: 'V1', start: 10, copy: false, linked: true, ...patch }
})
const put = (mode: Mode, start: number, seconds = 1): Request => ({ media: [src(1, start, seconds)], mode })
it.each([0, 1, 2, 3])('validates media payload %i', (i) => {
  const r = src(i)
  expect(createPlacementPlan(p, media(r)).error).toBeUndefined()
  r.payload.projectId = 'unrelated'
  expect(() => apply(p, media(r))).toThrow('missingSource')
})
it('validates source selection and two stream modes', () => {
  const a = src(0)
  a.selection = {
    assetId: a.payload.assetIds[0],
    sourceInFrame: 10,
    sourceOutFrame: 16,
    frameRate: { num: 30, den: 1 }
  }
  const q = apply(p, media({ ...a, mode: 'videoOnly' }, { ...a, mode: 'audioOnly' }))
  expect(clips(q)[0].durationFrames).toBe(6)
  expect(clips(q, 'A1')[0].sourceSeconds?.start).toBeCloseTo(1 / 3)
  expect(() => apply(p, media({ ...a, selection: { ...a.selection!, sourceInFrame: 16 } }))).toThrow()
})
it('keeps linked positions, cross-track offsets, no-op and negative clamp', () => {
  const q = apply(base, move({ target: 'V2' }))
  expect(clips(q, 'V2')[0]).toMatchObject({ id, startFrame: 10 })
  expect(clips(q, 'A1')[0].startFrame).toBe(10)
  expect(apply(base, move({ start: -40 }))).toBe(base)
  const v = apply(base, move({ linked: false }))
  expect(clips(v)[0].syncOffset).toBe(10)
  expect(clips(v, 'A1')[0].startFrame).toBe(0)
  const a = clips(v, 'A1')[0]
  expect(
    clips(apply(v, move({ anchor: a.id, ids: [a.id], target: 'A2', start: 12 })), 'A2')[0].startFrame
  ).toBe(12)
})
it.each(['V1', 'A1', 'V2'])('blocks locked track %s with no mutation', (track) => {
  const q = structuredClone(base)
  active(q).tracks.find((t) => t.id === track)!.locked = true
  const initial = encode(q)
  expect(() => apply(q, move({ target: 'V2' }))).toThrow('trackLocked')
  expect(encode(q)).toEqual(initial)
})
it('rejects incompatible, missing, offline and overlapping targets', () => {
  for (const r of [
    move({ target: 'A1' }),
    move({ ids: ['x'] }),
    { ...move(), offline: [p.mediaAssets[0].id] },
    move({ copy: true }),
    put('normalMode', 149)
  ])
    expect(() => apply(base, r)).toThrow()
  expect(clips(apply(base, put('normalMode', 150)))).toHaveLength(2)
})
it('duplicates a full group with independent IDs, links, transforms and effects', () => {
  const q = apply(base, move({ copy: true, start: 150 }))
  const [old, copy] = clips(q)
  expect(copy.id).not.toBe(old.id)
  expect(copy.transform).not.toBe(old.transform)
  expect(copy.effects).not.toBe(old.effects)
  expect(copy.linkedGroupId).not.toBe(old.linkedGroupId)
  expect(copy.linkedGroupId).toBe(clips(q, 'A1')[1].linkedGroupId)
  expect(decode(encode(q)).sequences).toEqual(q.sequences)
})
it('inserts into video, splits and shifts linked audio with the same precise source cut', () => {
  const q = apply(base, put('insertMode', 31)),
    v = clips(q),
    a = clips(q, 'A1')
  expect(v.map((c) => c.startFrame)).toEqual([0, 31, 61])
  expect(v[2].sourceSeconds?.start).toBeCloseTo(31 / 30)
  expect(v[2].linkedGroupId).toBe(a[1].linkedGroupId)
  expect(v[2].linkedGroupId).not.toBe(v[0].linkedGroupId)
  expect(endOf(a[1])).toBe(180)
  expect(clips(apply(base, put('insertMode', 170)))).toHaveLength(2)
})
it.each([
  [0, 1, 2],
  [120, 1, 2],
  [60, 1, 3],
  [0, 5, 1],
  [1, 5, 2],
  [149, 3, 2]
])('overwrites at %i for %i seconds', (start, sec, n) => {
  const r = put('overwriteMode', start, sec)
  expect(() => apply(base, r, false)).toThrow()
  const q = apply(base, r)
  expect(clips(q)).toHaveLength(n)
  expect(clips(q, 'A1')[0].durationFrames).toBe(150)
  for (const c of clips(q)) {
    expect(c.durationFrames).toBeGreaterThanOrEqual(1)
    if (c.type === 'video') expect(c.sourceSeconds!.start).toBeCloseTo(c.startFrame / 30)
  }
})
it('overwrites across edits with mixed source fps, keeping 1-frame remnants', () => {
  const q = apply(
    p,
    media(
      ...[0, 30, 60].map((start) => ({
        ...src(0, start),
        selection: {
          frameRate: { num: 24, den: 1 },
          sourceInFrame: 0,
          sourceOutFrame: 24,
          assetId: p.mediaAssets[0].id
        }
      }))
    )
  )
  const v = clips(apply(q, put('overwriteMode', 1, 88 / 30)))
  expect(v.map((c) => c.durationFrames)).toEqual([1, 88, 1])
  expect(v[2].sourceInFrame).toBe(23)
})
it('uses one atomic plan for generated scene placements and preserves multi-clip gaps', () => {
  const r = media(src(1), src(2), src(0, 60), src(1, 210), src(2, 210))
  const q = apply(p, r)
  expect(clips(q)).toHaveLength(3)
  const ids = clips(q).map((c) => c.id)
  const w = apply(q, move({ anchor: ids[1], target: 'V2', ids, start: 10 }))
  expect(clips(w, 'V2').map((c) => c.startFrame)).toEqual([0, 60, 210])
  expect(clips(w, 'A1')).toHaveLength(3)
})
it('sequential and stacked batch, extra tracks require explicit approval', () => {
  const batch = src(1)
  batch.payload.assetIds = Array(5).fill(batch.payload.assetIds[0])
  expect(clips(apply(p, media(batch))).map((c) => c.startFrame)).toEqual([0, 30, 60, 90, 120])
  const r: Request = { mode: 'normalMode', media: [batch], stack: true, allowTracks: true }
  expect(() => apply(p, r, false)).toThrow('missingTarget')
  expect(
    active(apply(p, r))
      .tracks.slice(0, 5)
      .every((t) => t.clips[0].startFrame === 0)
  ).toBe(true)
})
it('snaps group edges and ramps edge scrolling in both directions', () => {
  const q = clips(base)
  expect(nearestEdge(q, { points: [{ frame: 152, kind: 'playhead' }], px: 3, tolerance: 8 })?.delta).toBe(2)
  expect(nearestEdge(q, { points: [{ frame: 152, kind: 'playhead' }], px: 5, tolerance: 8 })).toBeUndefined()
  expect([0, 39, 50, 61, 100].map((a) => edgeSpeed(a, 100))).toEqual([-26, -1, 0, 1, 26])
})
it.each([100, 500, 1000, 5000])('measures planning on %i clips in 24 tracks', (n) => {
  const q = structuredClone(base),
    s = makeSequence('bench', p.settings, 20, 4)
  q.activeSequenceId = s.id
  q.sequences = [s]
  const all: Clip[] = []
  for (let i = 0; i < n; i++) {
    const t = s.tracks[i % 20],
      clip = {
        ...clips(base)[0],
        trackId: t.id,
        id: 'c' + i,
        linkedGroupId: undefined,
        startFrame: Math.floor((180000 * i) / n)
      }
    t.clips.push(clip)
    all.push(clip)
  }
  const points = candidates(s, 555),
    index = indexFor(s)
  for (const count of [1, 10, 50, 100]) {
    const group = all.slice(0, count),
      ids = group.map((c) => c.id)
    const req = move({ anchor: ids[0], target: s.tracks[0].id, ids, start: 240000 })
    const measure = (fn: () => unknown, repeat = 40) => {
      const samples = Array.from({ length: repeat }, () => {
        const start = performance.now()
        fn()
        return performance.now() - start
      })
      return [samples.reduce((a, b) => a + b) / samples.length, Math.max(...samples)].map(
        (n) => +n.toFixed(3)
      )
    }
    const normal = measure(() => createPlacementPlan(q, req))
    const snap = measure(() => nearestEdge(group, { points, px: 2, tolerance: 8 }))
    const overlap = measure(() =>
      group.forEach((c) => index.lanes.get(c.trackId)!.between(c.startFrame, endOf(c)))
    )
    const impact = (mode: Mode) =>
      measure(
        () =>
          createPlacementPlan(q, {
            ...move({ anchor: ids[0], target: s.tracks[0].id, ids, start: 7200, copy: true }),
            mode
          }),
        5
      )
    const commit = measure(() => apply(q, req), 2)
    console.info(
      'placement',
      JSON.stringify({
        n,
        count,
        normal,
        snap,
        overlap,
        insert: impact('insertMode'),
        overwrite: impact('overwriteMode'),
        commit,
        heapMiB: Math.round(process.memoryUsage().heapUsed / 1048576)
      })
    )
    expect(createPlacementPlan(q, req).error).toBeUndefined()
  }
})
