import { it, expect } from 'vitest'
import { active, initialTransform } from '../../src/shared/project'
import {
  defaults,
  styles,
  createCamera,
  makePlane,
  validateCameraMotion
} from '../../src/shared/camera/model'
import { names, preset, resizeMotion } from '../../src/shared/camera/presets'
import {
  createCameraMotionPlan as plan,
  planSteps,
  applyCameraMotionPlan as apply,
  cancelCameraMotionPlan,
  previewCameraMotionPlan,
  regenerateCameraMotionPlan,
  serializeCameraMotionPlan,
  targets
} from '../../src/shared/camera/plan'
import {
  evaluateCameraAtFrame as at,
  evaluateCameraAtTime,
  calculateCameraProjection as projection,
  calculateCameraTransform as camera,
  calculateVisibleBounds,
  sourcePoint,
  inversePoint,
  transforms
} from '../../src/shared/camera/optics'
import { bakeCamera } from '../../src/shared/camera/bake'
import { empty } from '../../src/shared/animation/model'
import { upsert } from '../../src/shared/animation/commands'
import { evaluateTransform } from '../../src/shared/animation/evaluate'
import { added, clips, cmd, edit, cut, p, src } from './historyFixture'
import { encode, decode } from '../../src/main/services/files'
const frame = { width: 1920, height: 1080 },
  t = initialTransform,
  rate = 30000 / 1001
const motion = (i = 12, n = 150) => preset(i, n, frame, rate, 'path')
it.each(names.map((name, i) => [i, name[0]] as const))('camera preset %i %s', (i) => {
  const c = motion(i)
  expect(validateCameraMotion(JSON.parse(JSON.stringify(c)))).toEqual(c)
  const end = at(c, 149, rate)
  expect(end.zoom).toBeCloseTo(c.poses.at(-1)!.zoom)
  expect(at({ ...c, reverse: true }, 0, rate)).toEqual(end)
  expect(evaluateCameraAtTime(c, 60 / rate, rate).zoom).toBeCloseTo(at(c, 60, rate).zoom, 9)
  const mid = at(c, 41, rate)
  at(c, 7, rate)
  expect(at(c, 41, rate)).toEqual(mid)
  for (const n of [1, 2, 3, 4])
    expect(at(validateCameraMotion(motion(i, n)), 0, rate).zoom).toBeGreaterThan(0)
})
it('distinct paths and fractional duration', () => {
  const curves = names.map((_, i) => JSON.stringify([0, 45, 75, 115, 149].map((n) => at(motion(i), n, rate))))
  expect(new Set(curves).size).toBe(40)
  expect(resizeMotion(motion(), 46).poses.at(-1)!.frame).toBe(45)
  expect(() => resizeMotion(motion(), 1)).toThrow()
  expect(at(motion(2), 0, 30).x).toBeGreaterThan(at(motion(2), 149, 30).x)
  expect(at(motion(15), 0, 30).rotation).toBeLessThan(at(motion(15), 149, 30).rotation)
})
it('inverse mapping and focus with flipped, cropped, rotated source', () => {
  const c = motion(18)
  c.safe = 'allow'
  c.fit = 'fit'
  const a = {
    ...t,
    rotation: 40,
    scaleX: -122,
    scaleY: 123,
    x: 50,
    y: -23,
    left: 9,
    top: 14,
    anchorX: 60,
    anchorY: -22
  }
  const z = camera(a, c, 85, rate, frame, frame)
  const f = at(c, 85, rate).focus!,
    q = sourcePoint(z, frame, frame, f)
  expect(q.x).toBeCloseTo(960)
  expect(q.y).toBeCloseTo(540)
  const back = inversePoint(z, frame, frame, q)
  expect(back.x).toBeCloseTo(f.x)
  expect(back.y).toBeCloseTo(f.y)
  expect(camera(a, { ...c, enabled: false }, 40, rate, frame, frame)).toBe(a)
})
it('front and back projection near and far clipping and motion blur', () => {
  const c = motion(30),
    k = at(c, 149, rate),
    front = makePlane('a', 'a', 0.5),
    back = makePlane('b', 'b', 2)
  expect(projection(c, k, frame, front).pan).toBeGreaterThan(projection(c, k, frame, back).pan)
  expect(projection(c, k, frame, front).scale).toBeGreaterThan(projection(c, k, frame, back).scale)
  expect(projection({ ...c, near: 0.5 }, k, frame, front).visible).toBe(false)
  expect(projection({ ...c, far: 1 }, k, frame, back).visible).toBe(false)
  c.blur.enabled = true
  expect(transforms(t, c, 31, rate, frame, frame, front, true)).toHaveLength(3)
  expect(transforms(t, c, 31, rate, frame, frame, front)).toHaveLength(c.blur.samples)
})
it('rotated coverage throughout overshooting Bézier path and low-resolution zoom limit', () => {
  const c = motion(28),
    a = { ...t, x: -400, rotation: 34, top: 15, left: 11, right: 2, anchorX: -230 }
  Object.assign(c.poses[0], { mode: 'cubic-bezier', easing: { x1: 0.2, y1: 3, x2: 0.8, y2: 4 } })
  c.maxZoom = 1.19
  for (const src of [frame, { width: 1080, height: 1920 }, { width: 1333, height: 350 }])
    for (let i = 0; i < 150; i += 0.5) {
      expect(at(c, i, rate).zoom).toBeLessThanOrEqual(c.maxZoom)
      expect(calculateVisibleBounds(camera(a, c, i, rate, src, frame), src, frame).covered).toBe(true)
    }
  const z = camera(t, c, 149, rate, { width: 960, height: 540 }, frame)
  expect(z.scaleX).toBeLessThan(118)
})
it('malformed sequences rejected', () => {
  const a = createCamera('c', 1)
  for (const change of [
    { near: 2, far: 1 },
    { minZoom: 20 },
    { focus: [{ x: 2, y: 0, frame: 0 }] },
    { duration: 0 },
    { poses: [...a.poses, ...a.poses] },
    { poses: [] },
    { offset: NaN }
  ]) {
    expect(() => validateCameraMotion({ ...a, ...change })).toThrow()
  }
})
it('split and trim retain exact motion, project I/O, bake matches each frame including prior animation', () => {
  const data = structuredClone(added),
    clip = clips(data)[0],
    c = motion(12, clip.durationFrames)
  clip.camera = c
  const a = empty()
  upsert(a, 'rotation', 0, 10)
  upsert(a, 'rotation', 80, -3)
  clip.animation = a
  const next = cmd(data, cut(data, 50)),
    right = clips(next)[1]
  expect(at(right.camera!, 0, 30)).toEqual(at(c, 50, 30))
  const trimmed = cmd(
    data,
    edit(data, { kind: 'trim', points: [{ id: clip.id, edge: 'start' }], delta: 12, linked: true })
  )
  expect(at(clips(trimmed)[0].camera!, 3, 30)).toEqual(at(c, 15, 30))
  expect(clips(decode(encode(next)))[1].camera).toEqual(right.camera)
  const baked = bakeCamera(clip, frame, frame, 30)
  expect(baked.camera).toBeUndefined()
  for (let i = 0; i < clip.durationFrames; i++) {
    const original = camera(evaluateTransform(t, i, a, frame), c, i, 30, frame, frame),
      result = evaluateTransform(t, i, baked.animation, frame)
    expect(result).toMatchObject({
      x: expect.closeTo(original.x, 6),
      y: expect.closeTo(original.y, 6),
      rotation: expect.closeTo(original.rotation, 6),
      scaleX: expect.closeTo(original.scaleX, 6)
    })
  }
})
function batch(n: number) {
  const q = cmd(p, { type: 'place', input: src(1) }),
    list = clips(q),
    first = list[0]
  list.splice(
    0,
    list.length,
    ...Array.from({ length: n }, (_, i) => ({
      ...first,
      id: 'still' + i,
      startFrame: i * 150,
      durationFrames: 150,
      sourceOutFrame: 150
    }))
  )
  return q
}
it.each(styles)('reproducible 100-clip %s batch, cancel, revision guard and serialization', (style) => {
  const q = batch(100),
    ids = targets(q, 'images', []),
    a = plan(q, 8, ids, { ...defaults, style })
  expect(a.generatedMotions).toHaveLength(100)
  expect(regenerateCameraMotionPlan(q, 8, a)).toEqual(a)
  expect(regenerateCameraMotionPlan(q, 8, a, 111)).not.toEqual(a)
  const before = encode(q),
    preview = previewCameraMotionPlan(q, 8, JSON.parse(serializeCameraMotionPlan(a)))
  expect(encode(q)).toBe(before)
  expect(() => apply(q, 9, a)).toThrow()
  expect(() => apply(q, 8, cancelCameraMotionPlan(a))).toThrow()
  const next = apply(q, 8, a)
  expect(clips(next)).toEqual(clips(preview))
  expect(clips(decode(encode(next))).map((c) => c.camera)).toEqual(clips(next).map((c) => c.camera))
  const m = a.generatedMotions.map((s) => s.motion.preset)
  expect(m.every((v, i) => v !== m[i - 1])).toBe(true)
  expect(plan(next, 9, ids, defaults).conflicts).toHaveLength(100)
})
it('500 clips · interrupt generation and protect user channels and locks', () => {
  const q = batch(500),
    ids = targets(q, 'images', []),
    list = clips(q)
  const gen = planSteps(q, 1, ids, defaults)
  gen.next()
  gen.next()
  gen.return(plan(q, 1, [], defaults))
  expect(list.every((c) => !c.camera)).toBe(true)
  list[0].transform = { ...t, x: 40 }
  list[1].camera = { ...motion(), locked: true }
  list[2].camera = { ...motion(), excluded: true }
  expect(plan(q, 1, ids, defaults).generatedMotions).toHaveLength(497)
  const a = plan(q, 1, ids, { ...defaults, policy: 'merge' })
  expect(a.generatedMotions).toHaveLength(498)
  expect(clips(apply(q, 1, a))[0].transform.x).toBe(40)
  expect(plan(q, 1, ids, { ...defaults, style: 'custom', pool: [30] }).generatedMotions).toHaveLength(0)
  active(q).tracks.find((t) => t.id === 'V1')!.locked = true
  expect(() => apply(q, 1, a)).toThrow()
  expect(plan(q, 1, ids, defaults).generatedMotions).toHaveLength(0)
})
