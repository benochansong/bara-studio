import { test, expect } from 'vitest'
import { p as raw, cmd, src, clips } from './historyFixture'
import { active, projectSchema, sequenceSettings } from '../../src/shared/project'
import { analyzeSequence, framing, primary } from '../../src/shared/cinematic/analyze'
import {
  base,
  eases,
  depthDefaults,
  depth,
  region,
  trackDefaults,
  subject
} from '../../src/shared/cinematic/schema'
import { generate, batch, selectMotion, autoSafe } from '../../src/shared/cinematic/planner'
import { applyPlans } from '../../src/shared/cinematic/compiler'
import { detect, tracker, follow, steady, sampleAt } from '../../src/shared/cinematic/vision'
import { safety, graphicContext } from '../../src/shared/cinematic/safety'
import { displace, mapPixels, grid } from '../../src/shared/cinematic/depth'
import { routes, profile, styles } from '../../src/shared/cinematic/catalog'
import { reshape, ease } from '../../src/shared/cinematic/path'
import {
  calculateCameraTransform,
  calculateVisibleBounds,
  evaluateCameraAtFrame,
  sourcePoint,
  inversePoint
} from '../../src/shared/camera/optics'
import { camera } from '../../src/shared/camera/model'
import { cloneSequence } from '../../src/renderer/src/timeline/commands'
import { defaults } from '../../src/shared/time/model'
import { cameraForClip, clockKey } from '../../src/shared/cinematic/clock'
import { clipTime } from '../../src/shared/time/mapping'
import { record, navigate } from '../../src/renderer/src/history/core'
import { startHistory, defaults as history } from '../../src/renderer/src/history/model'
import { decode, encode } from '../../src/main/services/files'
import { snapshotForRender } from '../../src/shared/render'
import { plan } from '../../src/main/render/plan'
import { options } from '../../src/shared/engine'
import { archive } from '../../src/shared/director/compiler'
import { defaults as director } from '../../src/shared/director/presets'
import { save } from '../../src/shared/director/plan'
import { tune } from '../../src/shared/director/review'
const fixture = structuredClone(raw)
Object.assign(fixture.mediaAssets[1].metadata, { width: 3840, height: 2160 })
let project = fixture
for (let i = 0; i < 4; i++)
  project = cmd(project, { type: 'place', input: { ...src(1, i * 150), seconds: 5 } })
const p = projectSchema.parse(project),
  a = analyzeSequence(p),
  r = a.rows[0],
  f = a.format,
  b = { x: 0.43, y: 0.37, w: 0.14, h: 0.25 },
  person = region(b, 'Person')
const make = (i = 0, route = 10) => ({
  ...generate(a, a.rows[i], base, [person], route),
  status: 'Approved' as const
})
const q = make(),
  c = q.camera
const output = (data: typeof p) =>
  plan(
    snapshotForRender({
      project: data,
      range: { start: 0, end: 150 },
      output: options.parse({ name: 'Shot' })
    })
  )
test('v1 remains compatible and director high priority emotion feeds camera', () => {
  expect(decode(encode(p)).sequences).toEqual(p.sequences)
  const conf = tune(director(), r.sceneId, { emotion: 'Hope', strength: 90 }),
    withPlan = archive(p, save(a.x, conf, 'camera'))
  const y = analyzeSequence(withPlan)
  expect(y.rows[0].emotion).toBe('Hope')
  expect(generate(y, y.rows[0]).camera.direction?.route).toBe(41)
})
test('50 actual non-duplicated motion signatures, 15 styles', () => {
  expect(styles.length).toBe(15)
  expect(styles.map((_, i) => profile(i)).every((v) => v.staticRatio > 0)).toBe(true)
  const signatures = routes.map((_, i) =>
    JSON.stringify([0, 19, 42, 65, 90, 118, 149].map((n) => evaluateCameraAtFrame(make(0, i).camera, n, 30)))
  )
  expect(new Set(signatures).size).toBe(50)
})
test.each(eases)('easing %s normalized with exact endpoints', (kind) => {
  const samples = Array.from({ length: 51 }, (_, i) => ease(kind, i / 50))
  expect(samples[0]).toBeCloseTo(0)
  expect(samples.at(-1)).toBeCloseTo(1)
  expect(samples.every((v, i) => !i || v >= samples[i - 1])).toBe(true)
})
test('Bezier handle influences interior and seeded shake supports backward seeks', () => {
  const x = make(0, 34).camera,
    first = evaluateCameraAtFrame(x, 70, 30)
  evaluateCameraAtFrame(x, 110, 30)
  expect(evaluateCameraAtFrame(x, 70, 30)).toEqual(first)
  const move = structuredClone(x)
  move.poses[0].outgoing = { x: 200, y: -100 }
  expect(evaluateCameraAtFrame(move, 70, 30).x).toBeGreaterThan(first.x)
})
test('locked keys reject reverse, time scale conflicts, pasted frames must be ordered', () => {
  expect(() => reshape([{ ...c.poses[0], locked: true }], 'Reverse', 149)).toThrow()
  expect(() => reshape(c.poses, 'Scale', 149, 0.001)).toThrow()
  expect(camera.safeParse({ ...c, poses: c.poses.slice().reverse() }).success).toBe(false)
  expect(reshape(c.poses, 'Reverse', 149)[0].zoom).toBe(c.poses.at(-1)!.zoom)
})
test.each([
  [3840, 2160],
  [320, 200],
  [720, 1280],
  [2048, 1024]
])('crop, anchor and coordinate conversion %dx%d', (width, height) => {
  const src = { width, height },
    camera = structuredClone(c)
  camera.poses[0].rotation = 4
  camera.poses[0].anchor = { x: 0.28, y: 0.3 }
  for (let n = 0; n < 150; n += 3) {
    const t = calculateCameraTransform(r.c.transform, camera, n, 30, src, { width: 1080, height: 1920 })
    expect(calculateVisibleBounds(t, src, { width: 1080, height: 1920 }).covered).toBe(true)
    const point = { x: 0.31, y: 0.19 },
      recovered = inversePoint(t, src, f, sourcePoint(t, src, f, point))
    expect(recovered.x).toBeCloseTo(point.x)
    expect(recovered.y).toBeCloseTo(point.y)
  }
})
test.each([1, 2, 3, 8])('short shot %if has no duplicate frame', (duration) => {
  const row = { ...r, c: { ...r.c, durationFrames: duration } }
  for (const v of routes) {
    const x = generate(a, row, base, [], v.id)
    expect(camera.safeParse(x.camera).success).toBe(true)
    expect(x.camera.poses.at(-1)!.frame).toBeLessThan(duration)
  }
})
test.each([24000, 30000, 60000])('rational FPS %i/1001 and remap', (num) => {
  const fps = num / 1001,
    remap = { ...defaults(150), camera: 'source' as const, reverse: true }
  const clip = {
    ...r.c,
    remap,
    sourceInFrame: 20,
    sourceOutFrame: 170,
    sourceRate: { num, den: 1001 },
    sourceSeconds: undefined
  }
  expect(clipTime(clip, fps, 1)).toBeLessThan(clipTime(clip, fps, 0))
  const s = {
    ...person,
    samples: [
      { time: 0, x: 0.1, y: 0.5, confidence: 1 },
      { time: 10, x: 0.9, y: 0.5, confidence: 1 }
    ]
  }
  const focus = framing({ ...r, c: clip }, f, base, [s], fps).focus
  expect(focus[0].x).toBeGreaterThan(focus.at(-1)!.x)
  expect(clipTime({ ...clip, remap: undefined, holdSeconds: 4 }, fps, 70)).toBe(4)
  expect(clipTime({ ...clip, remap: undefined, playbackRate: 2 }, fps, 40)).toBeCloseTo(100 / fps)
})
test('subject priority, custom group, bounding box validation and caption zone', () => {
  const face = region({ x: 0.01, y: 0.1, w: 0.09, h: 0.18 }, 'Face')
  face.priority = 10
  expect(primary([person, face], base)).toBe(person)
  expect(primary([person, face], { ...base, reframe: 'Face' })).toBe(face)
  expect(subject.safeParse({ ...face, box: { ...b, x: 0.9 } }).success).toBe(false)
  const y = generate(
    a,
    { ...r, cues: [{ x: 0.5, y: 0.48 }] },
    { ...base, composition: 'Group' },
    [person, face],
    3,
    undefined,
    { width: 1080, height: 1920 }
  )
  expect(y.warnings.some((w) => w.code === 'face')).toBe(true)
  expect(safety({ ...r, cues: [{ x: 0.5, y: 0.48 }] }, c, f, 30).some((w) => w.code === 'caption')).toBe(true)
})
const pixels = (x: number) => {
  const width = 128,
    height = 72,
    data = new Uint8ClampedArray(width * height * 4)
  for (let y = 25; y < 47; y++)
    for (let i = x - 11; i < x + 11; i++)
      if (i >= 0 && i < width) data.fill(230, 4 * (y * width + i), 4 * (y * width + i + 1))
  return { width, height, data }
}
test('contrast only, empty image, real template, loss and recovery', () => {
  expect(detect(pixels(-100))).toEqual([])
  const regions = detect(pixels(61))
  expect(regions[0].category).toBe('Region')
  const origin = region({ x: 50 / 128, y: 25 / 72, w: 22 / 128, h: 22 / 72 })
  const fn = tracker(pixels(61), origin, trackDefaults),
    next = fn(pixels(66), 0.1),
    lost = fn(pixels(-100), 0.1),
    back = fn(pixels(69), 0.1)
  expect(next.x).toBeCloseTo(66 / 128, 2)
  expect(lost.confidence).toBeLessThan(0.49)
  expect(lost.x).toBe(next.x)
  expect(back.x).toBeCloseTo(69 / 128, 2)
})
test('bidirectional source samples and manual locks survive', async () => {
  const x = region({ x: 50 / 128, y: 25 / 72, w: 22 / 128, h: 22 / 72 }),
    lock = { ...person, locked: true }
  const [result, kept] = await follow(
    [0, 0.1, 0.2],
    0.1,
    'Both',
    [x, lock],
    trackDefaults,
    async (t) => pixels(60 + t * 10),
    new AbortController().signal
  )
  expect(result.samples).toHaveLength(3)
  expect(kept).toEqual(lock)
  expect(sampleAt(result, 0.05).x).toBeCloseTo(60.5 / 128)
})
test('retime after approval rebuilds source-bound tracking and leaves saved edits intact', () => {
  const video = {
    ...r.c,
    type: 'video' as const,
    assetId: r.m!.id,
    sourceSeconds: { start: 0, end: 5 },
    sourceRate: { num: 30, den: 1 }
  }
  const seq = { ...r, c: video }
  const x = generate(
    a,
    seq,
    base,
    [
      {
        ...person,
        samples: [
          { time: 0, x: 0.2, y: 0.5, confidence: 1 },
          { time: 5, x: 0.8, y: 0.5, confidence: 1 }
        ]
      }
    ],
    36
  )
  const old = x.camera
  expect(old.direction?.sourceClock).toBe(clockKey(video, 30))
  const retimed = { ...video, camera: old, remap: { ...defaults(150), reverse: true } }
  const after = cameraForClip(retimed, 30)!
  expect(after.focus[0].x).toBeGreaterThan(0.75)
  expect(old.focus[0].x).toBeCloseTo(0.2)
  expect(cameraForClip({ ...video, camera: old }, 30)).toBe(old)
})
test('anchor affects projection, a malformed cache cannot become a depth map', () => {
  const x = structuredClone(c)
  x.poses[0].anchor = { x: 0.2, y: 0.15 }
  const t = (cam: typeof x) => calculateCameraTransform(r.c.transform, cam, 0, 30, r.src, f)
  expect(t(x).x).not.toBeCloseTo(t(c).x)
  expect(depth.safeParse({ ...depthDefaults, kind: 'Map', asset: 'gone' }).success).toBe(false)
})
test('bilingual preset settings reject injected fields and out-of-range values', () => {
  const extra = { ...c, direction: { ...c.direction, exec: 'test' } }
  expect(camera.safeParse(extra).success).toBe(false)
  expect(
    camera.safeParse({ ...c, poses: [{ ...c.poses[0], incoming: { x: Infinity, y: 0 } }] }).success
  ).toBe(false)
})
test('dead zone, speed ceiling and continuity', () => {
  const a = { x: 0.5, y: 0.5 }
  expect(steady(a, { ...a, y: 0.501 }, 0.1, trackDefaults)).toEqual(a)
  expect(steady(a, { x: 1, y: 1 }, 0.1, trackDefaults).x).toBeLessThan(0.55)
  expect(selectMotion(r, { ...base, emotion: 'Determination' }, c)).not.toBe(10)
  expect(selectMotion(r, { ...base, continuity: 'Static' }, c)).toBe(0)
})
test('manual depth inversion, damaged map, normalization, distortion guard', () => {
  const p = pixels(64),
    data = mapPixels(p),
    d = depth.parse({ ...depthDefaults, kind: 'Map', data, asset: 'm' })
  expect(depth.safeParse({ ...d, data: data.slice(0, -1) }).success).toBe(false)
  expect(grid({ ...d, invert: true })[400] + grid(d)[400]).toBeCloseTo(1)
  const dst = new Uint8ClampedArray(p.data.length)
  expect(displace(p, dst, d, 0.5)).toBe(1)
  expect(dst).toEqual(p.data)
  displace(p, dst, d, 1)
  expect(dst).not.toEqual(p.data)
  const x = make()
  x.camera.direction!.depth = d
  expect(() => applyPlans(project, [x])).toThrow('depth')
})
test('atomic camera plan, render plan, history, re-open, old sequence retained', () => {
  const out = applyPlans(p, [make(), make(1)])
  expect(clips(p)[0].camera).toBeUndefined()
  expect(output(out).video[0].clip.camera?.direction?.route).toBe(10)
  expect(clips(decode(encode(out)))[0].camera).toEqual(clips(out)[0].camera)
  const h = record(startHistory(p), p, out, { type: 'transform', label: 'cameraBatch', count: 2 }, history),
    undo = navigate(h, out, 0)!
  expect(undo.project).toEqual(p)
  expect(navigate(undo.history, p, 1)!.project).toEqual(out)
  const size = { width: 1080, height: 1920 },
    vertical = { ...generate(a, r, base, [person], 36, undefined, size), status: 'Approved' as const }
  expect(() => applyPlans(p, [vertical])).toThrow('duplicate')
  const copy = applyPlans(p, [vertical], [], cloneSequence)
  expect(copy.sequences[0]).toEqual(active(p))
  expect(sequenceSettings(copy)).toMatchObject(size)
})
test('no unapproved, stale, offline, locked, or duplicated motion', () => {
  expect(() => applyPlans(p, [q, { ...make(1), status: 'Pending' }])).toThrow()
  expect(() => applyPlans(p, [q, q])).toThrow()
  const other = structuredClone(p)
  clips(other)[1].transform.x = 12
  expect(() => applyPlans(other, [q])).toThrow('stale')
  expect(() => applyPlans(p, [q], [r.m!.id])).toThrow('stale')
  const lock = structuredClone(p)
  active(lock).tracks.find((t) => t.id === 'V1')!.locked = true
  expect(analyzeSequence(lock).rows[0].locked).toBe(true)
  expect(analyzeSequence(p, [r.m!.id]).rows[0].missing).toBe(true)
  expect(clips(p)[0].camera).toBeUndefined()
})
test('cancel, resume, manual approval and graphic coordinates', async () => {
  const controller = new AbortController(),
    read = async () => [person]
  const partial = await batch(a, base, read, controller.signal, (_, __, state) => {
    if (state === 'Ready') controller.abort()
  })
  expect(partial.size).toBe(1)
  const ready = await batch(a, base, read, new AbortController().signal, () => {}, f, new Set(), partial)
  expect(ready.size).toBe(4)
  expect(autoSafe(q)).toBe(false)
  const g = graphicContext(r, c, f, 30, 45)
  expect(g.project({ x: 0.5, y: 0.5 }, 'screen')).toEqual({ x: 960, y: 540 })
  expect(g.path).toEqual(c.poses)
})
