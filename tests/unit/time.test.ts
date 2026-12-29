import { test, expect } from 'vitest'
import {
  range,
  calculateOutputDuration,
  clipTime,
  evaluate,
  evaluateSourceFrame,
  animationFrame,
  mapSourceTimeToTimelineRanges,
  sampleFrameAtTime,
  validateTimeMapping
} from '../../src/shared/time/mapping'
import { defaults, mapping } from '../../src/shared/time/model'
import { migrate, change } from '../../src/shared/time/controller'
import { key, curve } from '../../src/shared/time/curves'
import { preset, names, imageSequence, style, holds } from '../../src/shared/time/presets'
import { matchDuration, distribute } from '../../src/shared/time/match'
import {
  createTimeRemapPlan,
  applyTimeRemapPlan,
  cancelTimeRemapPlan,
  serializeTimeRemapPlan,
  restoreTimeRemapPlan,
  regenerateTimeRemapPlan
} from '../../src/shared/time/plan'
import { blend, Interpolator } from '../../src/shared/time/flow'
import { clips, added, three, cmd, cut } from './historyFixture'
import { decode, encode } from '../../src/main/services/files'
import { portion } from '../../src/renderer/src/timeline/ranges'
import { active } from '../../src/shared/project'
const b = { start: 0, end: 10, sr: 30, fps: 30 }
test.each([
  [1, 300],
  [0.5, 600],
  [2, 150],
  [0.01, 30000],
  [100, 3]
])('constant %s output and direct access', (rate, length) => {
  expect(calculateOutputDuration(b, rate)).toBe(length)
  const m = { ...defaults(300), rate }
  expect(evaluate(m, b, length - 1).time).toBeCloseTo(((length - 1) * rate) / 30, 9)
  expect(evaluate(m, b, 0).time).toBe(0)
})
test.each([24, 25, 30, 50, 60, 24000 / 1001, 30000 / 1001, 60000 / 1001])(
  'rational sequence %s at hour 12',
  (fps) => {
    const n = Math.floor(43200 * fps)
    expect(evaluate(defaults(n), { ...b, end: 50000, fps }, n).time).toBeCloseTo(n / fps, 10)
    expect(calculateOutputDuration({ ...b, end: 0.00001, fps }, 100)).toBe(1)
  }
)
test('half-open reverse and freeze', () => {
  const m = { ...defaults(300), reverse: true }
  expect(Array.from({ length: 300 }, (_, i) => evaluateSourceFrame(m, b, i))).toEqual(
    Array.from({ length: 300 }, (_, i) => 299 - i)
  )
  expect(evaluateSourceFrame({ ...m, reverse: false, mode: 'freeze', anchor: 3 }, b, 100)).toBe(90)
  expect(() => validateTimeMapping({ ...m, mode: 'freeze', anchor: 10 }, b, 1)).toThrow()
})
test('loop, ping and turnaround have no implicit duplicated endpoint', () => {
  const x = { ...b, end: 3 / 30 },
    a = defaults(3)
  for (const [mode, expected] of [
    ['loop', [0, 1, 2, 0, 1, 2]],
    ['ping', [0, 1, 2, 1, 0, 1]]
  ] as const)
    expect(expected.map((_, i) => evaluateSourceFrame({ ...a, mode }, x, i))).toEqual(expected)
  const m = { ...a, mode: 'loop' as const, crossfade: 20 }
  expect(evaluate(m, b, 290).weight).toBeCloseTo(0.5)
  expect(evaluate(m, b, 300).time).toBeCloseTo(20 / 30)
  expect(mapSourceTimeToTimelineRanges({ ...m, crossfade: 0 }, x, 7, 0, 0.02)).toEqual([
    { start: 0, end: 1 },
    { start: 3, end: 4 },
    { start: 6, end: 7 }
  ])
})
test('speed integral and signed time keyframes', () => {
  const a = curve([key(0, 1), key(60, 3), key(90, -1)])
  expect(a.at(30, false, 30).value).toBeCloseTo(1.5)
  expect(a.at(60, false, 30).value).toBeCloseTo(4)
  expect(a.at(90, false, 30).value).toBeCloseTo(5)
  const keys = [key(0, 3), key(30, 1), key(60, 1)]
  expect(curve(keys).at(15, true, 30).speed).toBeCloseTo(-2)
  expect(curve(keys).at(45, true, 30).speed).toBe(0)
  const k = key(0, 1, 'cubic-bezier')
  k.easing = { x1: 0.2, x2: 0.8, y1: 0, y2: 1 }
  expect(curve([k, key(90, 3)]).at(90, false, 30).value).toBeCloseTo(6, 10)
})
test('VFR ratio, exclusive out, 60 to 30 fps, alpha and scene cut', () => {
  const pts = [0, 0.01, 0.08, 0.1]
  const pair = sampleFrameAtTime(pts, 0.045, b)
  expect(pair.t).toBeCloseTo(0.5)
  expect(pair.a).toBe(1)
  expect(sampleFrameAtTime(pts, 0.09, { ...b, end: 0.1 }).b).toBe(2)
  expect(evaluateSourceFrame({ ...defaults(300), rate: 0.5 }, { ...b, sr: 60 }, 59)).toBe(59)
  const x = Uint8Array.from([0, 0, 0, 255]),
    y = Uint8Array.from([255, 255, 255, 255])
  expect([...blend(x, y, 0.5)]).toEqual([128, 128, 128, 255])
  expect([...blend(x, Uint8Array.from([255, 0, 0, 0]), 0.5)]).toEqual([0, 0, 0, 128])
  expect(
    new Interpolator().process(x, y, 1, 1, 0.5, 0.03, { ...defaults(1).interpolation, method: 'flow' }).reason
  ).toBe('cut')
})
test.each(['motion', 'flow'] as const)('moving block with %s and confidence fallback', (method) => {
  const input = (n: number) =>
    Uint8Array.from({ length: 64 * 48 * 4 }, (_, k) =>
      k % 4 === 3 ? 255 : (k >> 2) % 64 >= n && (k >> 2) % 64 < n + 16 ? 200 : 20
    )
  const r = new Interpolator().process(input(14), input(18), 64, 48, 0.5, 0.033, {
    ...defaults(1).interpolation,
    method,
    quality: 'high'
  })
  expect(r.method).toBe(method)
  expect(r.confidence).toBeGreaterThan(0)
  expect(r.data[(24 * 64 + 22) * 4]).toBeGreaterThan(170)
})
test.each(names)('preset %s', (name) => {
  const v = preset(names.indexOf(name) + 1, b, 300)
  expect(mapping.safeParse(v.mapping).success).toBe(true)
  validateTimeMapping(v.mapping, b, v.frames)
})
test('40 distinct remaps and natural order', () => {
  const results = names.map((_, i) => {
    const v = preset(i + 1, b, 300)
    return [
      v.frames,
      ...Array.from({ length: 50 }, (_, i) => evaluate(v.mapping, b, (i * v.frames) / 50).time)
    ].join(',')
  })
  expect(new Set(results).size).toBe(40)
  expect(imageSequence(['10.png', '2.png', '1.png']).result).toEqual(['1.png', '2.png', '10.png'])
})
test('frame apportionment, speed bounds, shortage and images first', () => {
  expect(distribute(11, [1, 1, 1], [1, 1, 1], [3, 6, 6])).toEqual([3, 4, 4])
  const item = { frames: 300, source: 300, available: 330, id: 'a', image: false }
  expect(matchDuration([item], 600, { ...style(), min: 0.5 }).result[0].rate).toBe(0.5)
  expect(matchDuration([item], 600, style()).delta).toBe(225)
  const x = matchDuration([item, { ...item, image: true }], 721, style())
  expect(x.result.map((c) => c.frames)).toEqual([300, 421])
})
test('split/trim preserve ramp, original source animation and inserted hold', () => {
  const c = clips(added)[0],
    b = range(c, 30)
  let m = holds(
    { ...defaults(150), mode: 'speed', keys: [key(0, 0.5), key(150, 1.5)], animation: 'source' },
    45,
    30,
    1
  )
  const v = change(c, 30, 5, m, 180)
  const trimmed = portion(added, v, 52, 165, true)
  for (let n = 0; n < 113; n++) {
    expect(clipTime(trimmed, 30, n)).toBeCloseTo(clipTime(v, 30, n + 52), 10)
    expect(animationFrame(trimmed, 30, n)).toBeCloseTo(clipTime(v, 30, n + 52) * 30)
  }
  m = { ...m, animation: 'timeline' }
  expect(animationFrame({ ...v, remap: m }, 30, 56)).toBe(56)
  expect(evaluate(m, b, 70, true).speed).toBe(0)
})
test('atomic linked plan, stale revision, cancel, serialization and round-trip', () => {
  const c = clips(added)[0]
  const a = createTimeRemapPlan(added, 2, {
    ids: [c.id],
    settings: { ...defaults(150), rate: 2 },
    action: 'set',
    frames: 150
  })
  expect(a.conflicts).toEqual([])
  expect(JSON.parse(serializeTimeRemapPlan(a)).generatedMappings.length).toBe(2)
  const serialized = serializeTimeRemapPlan(a)
  expect(restoreTimeRemapPlan(serialized, added, 2).edits.length).toBe(2)
  expect(() => restoreTimeRemapPlan(serialized, added, 3)).toThrow('stale')
  expect(() => restoreTimeRemapPlan(serialized, { ...added, id: 'other' }, 2)).toThrow('stale')
  expect(() =>
    restoreTimeRemapPlan(serialized.replace('"schemaVersion":1', '"schemaVersion":7'), added, 2)
  ).toThrow()
  expect(() => applyTimeRemapPlan(a, added, 3)).toThrow('stale')
  const next = decode(encode(applyTimeRemapPlan(a, added, 2)))
  expect(clips(next)[0].durationFrames).toBe(75)
  expect(clips(next, 'A1')[0].remap?.rate).toBe(2)
  const split = cmd(next, cut(next, 38))
  expect(clipTime(clips(split)[1], 30, 1)).toBeCloseTo(78 / 30)
  cancelTimeRemapPlan(a)
  expect(() => applyTimeRemapPlan(a, added, 2)).toThrow()
  expect(regenerateTimeRemapPlan(a, added, 2).validationResult).toBe(true)
  expect(c.durationFrames).toBe(150)
})
test('ripple collision protection and linked lane locks', () => {
  const c = clips(three)[0],
    settings = { ...migrate(c, 30), rate: 0.5 }
  const a = { ids: [c.id], action: 'set' as const, settings, frames: 50 }
  expect(createTimeRemapPlan(three, 0, a).conflicts).toContain('clipOverlap')
  const next = applyTimeRemapPlan(createTimeRemapPlan(three, 0, { ...a, ripple: true }), three, 0)
  expect(clips(next)[1].startFrame).toBe(100)
  expect(clips(next, 'A1')[1].startFrame).toBe(100)
  const locked = structuredClone(three)
  active(locked).tracks.find((t) => t.id === 'A1')!.locked = true
  expect(createTimeRemapPlan(locked, 0, { ...a, ripple: true }).validationResult).toBe(false)
})

import { freshGrade } from '../../src/shared/color/model'
import { stack } from '../../src/shared/color/pipeline'
import { reviewed } from '../../src/shared/time/tracking'
import { record, navigate } from '../../src/renderer/src/history/core'
import { startHistory, defaults as limits } from '../../src/renderer/src/history/model'
import { makeCue, emptyBook } from '../../src/shared/subtitles/model'
import { standard } from '../../src/shared/transitions/registry'
import { cuts, place } from '../../src/shared/transitions/timing'
test('tracked grade samples source time after reverse and blocks unreviewed data', () => {
  const c = structuredClone(clips(added)[0]),
    g = freshGrade(c.id)
  c.remap = { ...defaults(150), reverse: true }
  const point = (time: number, x: number) => ({ x, time, y: 0.5, w: 0.2, h: 0.2 })
  g.mask = {
    kind: 'tracking',
    ...point(0, 0),
    invert: false,
    feather: 0,
    opacity: 1,
    positions: [point(0, 0), point(5, 1)]
  }
  c.grades = [g]
  expect(reviewed(c, 30)).toBe(false)
  g.mask.reviewed = true
  expect(reviewed(c, 30)).toBe(true)
  const packet = { clip: c, grades: [g], track: c.trackId, fps: 30, video: true, id: c.id }
  expect(stack(packet, 30, 30)[0].mask!.x).toBeCloseTo(119 / 150)
  expect(stack(packet, 0, 149)[0].mask!.x).toBeCloseTo(0)
})
test('linked subtitles and words follow video only by choice', () => {
  const q = structuredClone(added),
    s = active(q),
    c = clips(q)[0],
    b = emptyBook(s)
  s.captions = b
  b.tracks[0].cues.push({
    ...makeCue('S1', 'OK', 15, 45),
    audioId: clips(q, 'A1')[0].id,
    wordTimings: [
      {
        text: 'OK',
        id: 'x',
        characterStart: 0,
        characterEnd: 2,
        startTime: 0.5,
        endTime: 1.5,
        timingSource: 'Manual'
      }
    ]
  })
  const a = { ids: [c.id], action: 'set' as const, settings: { ...defaults(150), rate: 0.5 }, frames: 300 }
  const plan = createTimeRemapPlan(q, 0, { ...a, subtitles: 'video' })
  expect(plan.conflicts).toEqual([])
  const cue = active(plan.preview!).captions!.tracks[0].cues[0]
  expect([cue.startFrame, cue.endFrame]).toEqual([30, 90])
  expect(cue.wordTimings?.[0].startTime).toBe(1)
  expect(active(createTimeRemapPlan(q, 0, a).preview!).captions!.tracks[0].cues[0].startFrame).toBe(15)
})
test('transition collision cannot silently remove original; explicit ripple keeps cut', () => {
  const p = structuredClone(three),
    s = active(p)
  s.transitions = [place(p, cuts(s)[0], { ...standard(1, 10), hold: true })]
  const a = {
    ids: [clips(p)[0].id],
    action: 'set' as const,
    settings: { ...defaults(50), rate: 2 },
    frames: 25
  }
  expect(createTimeRemapPlan(p, 0, a).conflicts).toContain('transitionRange')
  const q = createTimeRemapPlan(p, 0, { ...a, ripple: true })
  expect(active(q.preview!).transitions![0].cutFrame).toBe(25)
  expect(active(p).transitions![0].cutFrame).toBe(50)
})
test.each([100, 500])('batch %i, Undo and Redo by reference', (count) => {
  const p = structuredClone(added),
    s = active(p),
    c = clips(p)[0]
  clips(p, 'A1').length = 0
  const list = Array.from({ length: count }, (_, i) => ({
    ...c,
    id: 'sample' + i,
    startFrame: i * 150,
    linkedGroupId: undefined
  }))
  s.tracks.find((t) => t.id === 'V1')!.clips = list
  const start = performance.now(),
    plan = createTimeRemapPlan(p, 0, {
      action: 'set',
      settings: { ...defaults(150), rate: 2 },
      ids: list.map((c) => c.id),
      frames: 150,
      ripple: true
    })
  const next = applyTimeRemapPlan(plan, p, 0),
    ms = performance.now() - start
  const history = record(startHistory(p), p, next, { type: 'project', label: 'timeEdit' }, limits)
  const back = navigate(history, next, 0)!,
    redo = navigate(back.history, p, 1)!
  expect(back.project).toBe(p)
  expect(redo.project).toBe(next)
  expect(clips(next).at(-1)!.startFrame).toBe((count - 1) * 75)
  console.log('BATCH', count, ms, performance.now() - start, process.memoryUsage().rss)
})
