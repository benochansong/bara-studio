import { pathPoints } from '../../src/renderer/src/animation/Path'
import { it, expect } from 'vitest'
import { writeFileSync, mkdirSync } from 'node:fs'
import {
  animation,
  empty,
  fields,
  get,
  groups,
  type Animation,
  type Field,
  type Mode
} from '../../src/shared/animation/model'
import { baseValue, evaluateTransform, evaluateChannel, velocity } from '../../src/shared/animation/evaluate'
import {
  cloneMotion,
  record,
  upsert,
  watch,
  snapFrame,
  retime,
  selectedMarks,
  paste,
  interpolation,
  navigate,
  remove,
  speedMotion,
  sliceMotion,
  spatialize
} from '../../src/shared/animation/commands'
import { solve, timings, smooth } from '../../src/shared/animation/curves'
import {
  names,
  createAnimationPlan,
  applyAnimationPlan,
  applyAnimationBatch,
  savePreset,
  libraryEntry,
  defaults
} from '../../src/shared/animation/presets'
import { initialTransform as base, clipSchema, type TimelineClip } from '../../src/shared/project'
import { geometry, validCrop, setAnchor } from '../../src/shared/geometry'
import { curveFor, movePath, selectKeys, handle } from '../../src/renderer/src/animation/chart'
import { type Visual } from '../../src/renderer/src/transform/state'
import { portion } from '../../src/renderer/src/timeline/ranges'
import { pixelsPerFrame, anchoredScroll } from '../../src/renderer/src/timeline/viewport'
import { added, clips, cut, cmd } from './historyFixture'
import { encode, decode } from '../../src/main/services/files'
import { defaults as limits, startHistory } from '../../src/renderer/src/history/model'
import { navigate as restore, record as push } from '../../src/renderer/src/history/core'
import { outputTime } from '../../src/main/render/motion'
import type { RenderPlan } from '../../src/shared/render'
const src = { width: 1920, height: 1080 }
const c: TimelineClip = { ...clips(added)[0], transform: { ...base }, keyframes: [] }
const view = (a = empty()): Visual => ({
  clip: { ...c, animation: a },
  t: base,
  id: c.id,
  src,
  frame: src,
  locked: false,
  offline: false,
  hidden: false,
  image: false
})
function line(f: Field = 'x', mode: Mode = 'linear', to = 1000, from = 0) {
  const a = empty()
  upsert(a, f, 60, to, mode)
  upsert(a, f, 0, from, mode)
  return a
}
const read = (a: Animation, n = 30) => evaluateTransform(base, n, a, src)
const keys = (a: Animation) => a.channels.flatMap((c) => c.keys)
const ids = (a: Animation) => keys(a).map((k) => k.id)
const on = watch(c, 12, groups.position, 'on')
it('creates enabled paired keys', () => {
  expect(on.animation?.channels.map((q) => q.field)).toEqual(['x', 'y'])
  expect(keys(on.animation!).map((k) => k.frame)).toEqual([12, 12])
})
it('disable preserves and reenable restores', () => {
  const off = watch(on, 0, ['x'], 'off')
  expect(get(off.animation, 'x')?.enabled).toBe(false)
  expect(watch(off, 1, ['x'], 'on')).toEqual(on)
})
it('remove keeps evaluated value', () => {
  const v = watch({ ...c, animation: line() }, 30, ['x'], 'remove')
  expect(v.transform.x).toBe(500)
  expect(v.animation?.channels).toEqual([])
})
it('add then remove the last key', () => {
  const v = watch(on, 12, groups.position, 'toggle')
  expect(keys(v.animation!)).toHaveLength(0)
  expect(keys(watch(v, 5, ['x'], 'toggle').animation!)).toHaveLength(1)
})
it('rejects playhead after the last valid frame', () =>
  expect(() => watch(c, c.durationFrames, ['x'], 'on')).toThrow())
it('automatic recording only changes intended channels', () => {
  const next = record(on, 13, base, { ...base, x: 33.5, rotation: 25 })
  expect(next.transform.rotation).toEqual(25)
  expect(keys(next.animation!)).toHaveLength(4)
  expect(read(next.animation!, 13).x).toBe(33.5)
  expect(() => record(on, -1, base, { ...base, x: 3 })).toThrow()
})
it('updates same frame while retaining ID', () => {
  const a = line(),
    id = keys(a)[1].id
  upsert(a, 'x', 60, -6.7)
  expect(keys(a)[1]).toMatchObject({ id, value: -6.7 })
  expect(keys(a)).toHaveLength(2)
})
it('schema refuses malformed paths, times, doubles and duplicate IDs', () => {
  for (const patch of [{ value: NaN }, { frame: 0.5 }, { value: Infinity }, { frame: 0 }]) {
    const a = line()
    Object.assign(keys(a)[1], patch)
    expect(animation.safeParse(a).success).toBe(false)
  }
  const a = line()
  expect(animation.safeParse({ channels: [{ ...a.channels[0], field: 'file' }], version: 1 }).success).toBe(
    false
  )
  keys(a)[1].id = keys(a)[0].id
  expect(animation.safeParse(a).success).toBe(false)
})
it('no channel uses original static transform', () => expect(read(empty())).toBe(base))
it('single key holds at every position', () => {
  const a = empty()
  upsert(a, 'rotation', 10, -75)
  for (const n of [0, 10, 30]) expect(read(a, n).rotation).toBe(-75)
})
it.each([
  [-10, 0],
  [0, 0],
  [15, 250],
  [30, 500],
  [45, 750],
  [60, 1000],
  [80, 1000]
])('linear position %d', (n, value) => expect(read(line(), n).x).toBe(value))
it('zero-order hold has no artificial finite jump', () => {
  const a = line('x', 'hold')
  expect(read(a, 59.99).x).toBe(0)
  expect(read(a, 60).x).toBe(1000)
  expect(velocity(a.channels[0], 60, 30, a)).toBe(null)
})
it('ease in/out refers to arrival/departure', () => {
  expect(read(line('x', 'ease-in')).x).toBeGreaterThan(500)
  expect(read(line('x', 'ease-out')).x).toBeLessThan(500)
  const a = line()
  upsert(a, 'x', 100, 70)
  expect(keys(interpolation(a, [keys(a)[1].id], 'ease-in-out', true)).map((k) => k.mode)).toEqual([
    'ease-in',
    'ease-out',
    'linear'
  ])
})
it('Bezier evaluates inverse of time', () => {
  expect(solve(0.5, smooth)).toBeCloseTo(0.5, 9)
  expect(solve(0.125, { x1: 0, x2: 0, y1: 1 / 3, y2: 2 / 3 })).toBeCloseTo(0.5, 8)
})
it.each([...Object.values(timings), { x1: 1, x2: 0, y1: 6, y2: -5 }, { x1: 0, x2: 0, y1: -1, y2: 2 }])(
  'stable endpoint and slopes %#',
  (curve) => {
    expect(solve(0, curve)).toBe(0)
    expect(solve(1, curve)).toBe(1)
    for (const n of [0.000001, 0.245, 0.4999999, 0.5, 0.805, 0.99999])
      expect(Number.isFinite(solve(n, curve))).toBe(true)
  }
)
it.each(fields)('channel %s roundtrip', (field) => {
  const a = line(
    field,
    'linear',
    field === 'opacity' || field.startsWith('flip') ? 1 : field.startsWith('scale') ? 125 : 40,
    baseValue(base, field)
  )
  expect(animation.parse(a)).toEqual(a)
  expect(baseValue(read(a, 60), field)).toBeCloseTo(keys(a)[1].value, 8)
  expect(baseValue(read(a, 30), field)).toBeCloseTo(
    field.startsWith('flip') ? 0 : (keys(a)[1].value + keys(a)[0].value) / 2,
    8
  )
})
it('linked scale auto and independent unlinked', () => {
  const v = watch(c, 0, ['scaleX'], 'on')
  expect(keys(record(v, 10, base, { ...base, scaleX: 120, scaleY: 120 }).animation!)).toHaveLength(4)
  expect(keys(record(v, 10, base, { ...base, linked: false, scaleX: 120 }).animation!)).toHaveLength(2)
})
it.each([360, 720, 1080, -720])('unwrapped rotation %d', (v) =>
  expect(read(line('rotation', 'linear', v)).rotation).toBe(v / 2)
)
it('anchor compensation is recorded once and position remains fixed', () => {
  const tr = { ...base, scaleX: 120, rotation: 75 }
  const v = watch({ ...c, transform: tr }, 0, ['anchorX'], 'on')
  const next = record(v, 20, tr, setAnchor(tr, { x: 32, y: 0 }))
  const t = evaluateTransform(tr, 20, next.animation)
  const g = geometry(t, src, src)
  expect(g.matrix.x).toBeCloseTo(960)
  expect(g.matrix.y).toBeCloseTo(540)
})
it('opacity overshoot clamps before alpha composition', () => {
  const a = line('opacity', 'cubic-bezier', 1)
  keys(a)[0].easing = { x1: 0.4, x2: 0.5, y1: 3, y2: 3 }
  expect(read(a).opacity * 0.5).toBe(50)
})
it('crop protects at least one source pixel under conflicting overshoots', () => {
  const a = line('right', 'linear', 99)
  upsert(a, 'left', 20, 91)
  for (let n = 0; n <= 60; n += 0.5) expect(validCrop(read(a, n), src)).toBe(true)
})
it('single, range, additive selection', () => {
  const a = line(),
    [k, m] = keys(a)
  expect(selectKeys(a, [], k, false, false)).toEqual([k.id])
  expect(selectKeys(a, [k.id], m, true, false)).toHaveLength(2)
  expect(selectKeys(a, [k.id], m, false, true)).toHaveLength(2)
  expect(selectKeys(a, [k.id], k, true, false)).toEqual([])
})
it('constrained movement keeps intervals across channels', () => {
  const a = line()
  upsert(a, 'rotation', 5, 20)
  expect(keys(retime(a, ids(a), 80, 'move', 100)).map((k) => k.frame)).toEqual([19, 79, 24])
  expect(keys(remove(a, ids(a)))).toHaveLength(0)
})
it('paste copies handles and rejects collisions or incompatible units', () => {
  const a = line('x', 'cubic-bezier')
  keys(a)[0].incoming = 43
  const rows = selectedMarks(a, ids(a)),
    b = paste(a, rows, 70, 140)
  expect(keys(b.a)[2].incoming).toBe(43)
  expect(b.ids.some((id) => ids(a).includes(id))).toBe(false)
  expect(() => paste(a, rows, 60, 140)).toThrow('animConflict')
  expect(() => paste(a, rows, 10, 140, 'opacity')).toThrow('animUnit')
  expect(() => paste(a, rows, 120, 140)).toThrow('animRange')
  expect(paste(a, rows, 10, 140, 'y').a.channels).toHaveLength(2)
})
it('navigation and snapping', () => {
  const a = line()
  expect(navigate(a.channels, 3, 'prev')).toBe(0)
  expect(navigate(a.channels, 1, 'next')).toBe(60)
  expect(snapFrame(26, [23, 25, 38], 4)).toBe(25)
  expect(snapFrame(27.8, [15], 3)).toBe(28)
})
it('graph zoom and scroll', () => {
  expect(pixelsPerFrame(1001, 100, 200)).toBe(20)
  expect(anchoredScroll(34, 21, 10)).toBe(319)
})
it('exact graph values and signed speed', () => {
  const a = line()
  const p = { a, v: view(a), px: 2, width: 150, height: 210, left: 0, speed: false, rate: 30 }
  const q = curveFor(p, a.channels[0])
  expect(q.at(30)).toBe(1460)
  expect(q.x(30)).toBe(60)
  expect(curveFor({ ...p, speed: true }, a.channels[0]).at(30)).toBeCloseTo(500)
  expect(velocity(line('rotation', 'linear', -50).channels[0], 20, 30)).toBeCloseTo(-25)
})
it('symmetric handle bounds and independent temporal change', () => {
  const a = line()
  upsert(a, 'x', 120, 100)
  const b = handle(a, keys(a)[1].id, 'out', 2, 0.2, true)
  expect(keys(b)[1].easing?.x1).toBe(1)
  expect(keys(b)[0].easing?.y2).toBe(0.8)
})
it('spatial cubic, direct edit and independent channels', () => {
  const a = spatialize(line(), 'linear', base)
  const b = movePath(a, 0, 100, 500, 'outgoing', true)
  expect(read(b).y).toBeCloseTo(187.5)
  const m = movePath(b, 60, -10, 25, 'point', false)
  expect(read(m, 60).x).toBe(990)
  expect(geometry(read(m, 60), src, src).y).toBe(565)
  expect(read(spatialize(b, 'independent', base)).y).toBe(0)
})
it.each(names.map((name, i) => [i, name[0]] as const))('preset %d %s emits editable channels', (i) => {
  const v = view(),
    p = createAnimationPlan(v, i)
  const out = applyAnimationPlan(v.clip, p)
  expect(keys(out.animation!).length).toBeGreaterThan(1)
  expect(
    new Set([0, 10, 22, 35, 44].map((n) => JSON.stringify(read(out.animation!, n)))).size
  ).toBeGreaterThan(1)
  expect(clipSchema.safeParse(out).success).toBe(true)
})
it('custom JSON validates and rescales position', () => {
  const p = savePreset(view(line()), 'test'),
    v = view()
  const saved = libraryEntry.parse(JSON.parse(JSON.stringify(p)))
  expect(libraryEntry.safeParse({ ...p, script: 'invalid' }).success).toBe(false)
  const out = createAnimationPlan({ ...v, frame: { width: 960, height: 540 } }, saved, {
    ...defaults,
    duration: c.durationFrames
  })
  expect(keys(out.channels)[1].value).toBe(500)
})
it('fit, compress, reverse and stretch, collision guarding', () => {
  const a = line('x', 'cubic-bezier')
  expect(keys(retime(a, ids(a), 200, 'first', 2))[1].frame).toBe(120)
  expect(keys(retime(a, ids(a), 200, 'last', 0.5))[0].frame).toBe(30)
  expect(keys(retime(a, ids(a), 200, 'fit'))[1].frame).toBe(199)
  expect(() => retime(a, ids(a), 200, 'first', 0.001)).toThrow()
  const b = retime(a, ids(a), 200, 'reverse')
  expect(read(b, 20).x).toBeCloseTo(read(a, 40).x)
})
it('clip moving and duplication independent IDs', () => {
  const a = line(),
    b = cloneMotion(a)
  expect(ids(a)).not.toEqual(ids(b))
  expect(a.channels[0].id).not.toBe(b.channels[0].id)
  const moved = { ...c, startFrame: 300, animation: b }
  expect(read(moved.animation, 360 - moved.startFrame).x).toBe(1000)
})
it.each(['linear', 'ease-in-out', 'cubic-bezier', 'hold'] as const)(
  'real cut and trim continuity %s',
  (mode) => {
    const a = line('x', mode)
    if (mode === 'cubic-bezier') keys(a)[0].easing = { x1: 0.08, y1: 0.7, x2: 0.9, y2: 1.2 }
    const project = structuredClone(added)
    clips(project)[0].animation = a
    const after = cmd(project, cut(project, 25))
    const [first, last] = clips(after)
    const trim = portion(project, clips(project)[0], 7, 45)
    expect(first.animation!.channels[0].id).not.toBe(last.animation!.channels[0].id)
    for (let i = 0; i < 80; i += 0.5) {
      const v = i < 25 ? first : last
      expect(read(v.animation!, i - v.startFrame).x).toBe(read(a, i).x)
      if (i >= 7 && i < 45) expect(read(trim.animation!, i - 7).x).toBe(read(a, i).x)
    }
    expect(() => decode(encode(after))).not.toThrow()
  }
)
it('duration extension and speed policy', () => {
  const a = line()
  expect(read(sliceMotion(a, 0, 300), 220).x).toBe(1000)
  expect(read(speedMotion(a, 61, 121, true), 60).x).toBe(500)
  expect(read(speedMotion(a, 61, 121, false), 60).x).toBe(1000)
})
it('batch, undo, redo and persisted IDs', () => {
  const v = view(),
    out = applyAnimationBatch([v.clip], [createAnimationPlan(v, 0), createAnimationPlan(v, 22)])
  const p = structuredClone(added)
  clips(p)[0] = out.get(c.id)!
  const h = push(startHistory(added), added, p, { type: 'transform', label: 'motionPreset' }, limits)
  const undo = restore(h, p, 0)!,
    redo = restore(undo.history, undo.project, 1)!
  expect(undo.project).toEqual(added)
  expect(redo.project).toEqual(p)
  expect(clips(decode(encode(p)))[0].animation).toEqual(clips(p)[0].animation)
  expect(clips(decode(encode(added)))[0].animation).toBeUndefined()
})
it.each([24, 30000 / 1001, 30, 60])('output fraction and mixed FPS %f', (rate) => {
  const p = {
    range: { start: 300 },
    settings: { frameRate: { num: rate, den: 1 } },
    output: { fps: '60' }
  } as RenderPlan
  const at = outputTime(p, 1)
  expect(at).toBeCloseTo(300 + rate / 60)
  expect(read(line(), at - 300).x).toBeCloseTo((1000 * rate) / 3600)
})
it('deterministic reverse and random lookup', () => {
  const a = line('x', 'cubic-bezier'),
    seq = Array.from({ length: 61 }, (_, i) => read(a, i))
  for (const i of [60, 31, 9, 0, 35, 44, 4, 60]) expect(read(a, i)).toEqual(seq[i])
})
it('large channel evaluation, timeline and graphs', () => {
  const measurements = []
  const motion = spatialize(line(), 'smooth', base),
    v0 = view(motion)
  const begin = performance.now()
  for (let i = 0; i < 300; i++) pathPoints(motion, v0)
  const pathMs = (performance.now() - begin) / 300
  writeFileSync('verification/animation/pathTime.json', JSON.stringify({ samples: 300, pathMs }))
  for (const count of [10, 100, 1000, 10000]) {
    const a = empty()
    for (let i = 0; i < count; i++) upsert(a, 'x', i, Math.sin(i / 10) * 200, 'ease-in-out')
    const c = a.channels[0],
      start = performance.now()
    let sum = 0
    for (let i = 0; i < 30000; i++) sum += evaluateChannel(c, ((i * 7919) % count) + 0.5, 0, a)
    expect(Number.isFinite(sum)).toBe(true)
    const evaluateMs = performance.now() - start
    const t = performance.now()
    const v = view(a)
    v.clip.durationFrames = count
    const q = curveFor({ v, a, left: 0, width: 1600, height: 240, px: 2, speed: false, rate: 30 }, c)
    expect(q.points.length).toBeLessThan(820)
    measurements.push({
      count,
      evaluateMs,
      graphMs: performance.now() - t,
      heapMiB: process.memoryUsage().heapUsed / 1048576
    })
  }
  mkdirSync('verification/animation', { recursive: true })
  writeFileSync('verification/animation/benchmark.json', JSON.stringify(measurements, null, 2))
})
