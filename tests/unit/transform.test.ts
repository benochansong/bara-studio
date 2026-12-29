import { sameDragSource } from '../../src/renderer/src/transform/dragSource'
import { expect, it } from 'vitest'
import { writeFileSync, mkdirSync } from 'node:fs'
import {
  geometry,
  evaluateTransform,
  matrixAtFrame,
  setAnchor,
  validCrop,
  getCropRect,
  hit,
  rotate,
  type XY
} from '../../src/shared/geometry'
import {
  names,
  preset,
  allowed,
  align,
  applyValue,
  attributes,
  axes,
  distribute,
  fit,
  group,
  groupChange,
  paste,
  shape,
  shown,
  type Item
} from '../../src/shared/transformTools'
import { resize, handles, turn, anchorDrag, cropDrag, snap, resizeGroup } from '../../src/shared/handles'
import { initialTransform as base, transform, type Transform } from '../../src/shared/project'
import { encode, decode } from '../../src/main/services/files'
import { p, added, clips } from './historyFixture'
const frame = { width: 1920, height: 1080 },
  src = { width: 3840, height: 2160 }
const item = (t: Partial<Transform> = {}, id = 'a'): Item => ({ id, t: { ...base, ...t }, src, frame })
const close = (a: XY, b: XY) => {
  expect(a.x).toBeCloseTo(b.x, 7)
  expect(a.y).toBeCloseTo(b.y, 7)
}
it.each([
  [1920, 1080],
  [3840, 2160],
  [1080, 1920]
])('defaults at %d × %d', (width, height) => {
  const a = { ...item(), frame: { width, height } }
  close(shape(a).center, { x: width / 2, y: height / 2 })
  expect(shown(a, 'anchorX')).toBe(src.width / 2)
  expect(shown(a, 'anchorY')).toBe(src.height / 2)
})
it.each([-5000, -1.2, 0.05, 0, 1000, 5000])('position in sequence pixels %s', (n) => {
  for (const k of ['x', 'y'] as const) {
    const a = item({ anchorX: 42, anchorY: -108, rotation: 72 })
    const t = applyValue(a, k, n)
    expect(shown({ ...a, t }, k)).toBeCloseTo(n, 8)
    expect(allowed(t, src)).toBe(true)
  }
})
it.each([0, 15, 30, 45, 60, 90, 135, 180, 270, 360, 720, 1080, -45, -890])(
  'inverse matrix and anchor compensation for %s degrees',
  (rotation) => {
    for (const scaleX of [-43, 30, 100, 320])
      for (const scaleY of [-130, 27, 180]) {
        const a = item({ scaleX, scaleY, rotation, x: 40, y: -3, top: 10, right: 5, left: 30, anchorX: 60 })
        const g = shape(a)
        for (const q of [
          { x: 1300, y: -510 },
          { x: 0, y: 0 },
          { x: 121.506, y: 422.17 }
        ])
          close(g.local(g.world(q)), q)
        const t = setAnchor(a.t, { x: 1042, y: -100 })
        const h = geometry(t, src, frame)
        g.corners.forEach((p, i) => close(p, h.corners[i]))
        close(h.center, g.center)
        expect(h.matrix.a).toBeCloseTo(g.matrix.a, 9)
        expect(evaluateTransform(a.t, 10).rotation).toBe(rotation)
        expect(matrixAtFrame(a.t, 10, src, frame)).toEqual(g.matrix)
        expect(hit(g, g.center)).toBe(true)
        expect(hit(g, g.world({ x: g.right + 1, y: 0 }))).toBe(false)
      }
  }
)
it('rejects singular, nonfinite, negative opacity and extreme values', () => {
  expect(() => shape(item({ scaleX: 0 })).local({ x: 0, y: 0 })).toThrow()
  for (const n of [NaN, Infinity, -Infinity, 1e7, -1e7]) {
    expect(allowed(item({ x: n }).t, src)).toBe(false)
    expect(allowed(item({ scaleY: n }).t, src)).toBe(false)
  }
  expect(transform.safeParse({ ...base, scaleX: NaN }).success).toBe(false)
  expect(allowed({ ...base, opacity: -1 }, src)).toBe(false)
})
it.each([0.1, 15, 50, 99.9, 100, 125, 700, 1500])('uniform and independent scaling %s', (n) => {
  const a = item({ scaleX: -170, scaleY: 85 })
  const linked = applyValue(a, 'scaleX', n),
    off = applyValue(item({ ...a.t, linked: false }), 'scaleX', n)
  expect(linked.scaleX).toBeCloseTo(-n)
  expect(linked.scaleY).toBeCloseTo(n / 2)
  expect(off.scaleY).toBe(85)
})
it.each([0, 25, 50, 75, 100])('opacity %s retains every other static channel', (opacity) => {
  const a = item({ x: 60, scaleX: -80 })
  expect(applyValue(a, 'opacity', opacity)).toEqual({ ...a.t, opacity })
})
it.each(['left', 'top', 'right', 'bottom'] as const)('crop units and minimum one source pixel %s', (k) => {
  const a = item(),
    size = ['left', 'right'].includes(k) ? src.width : src.height
  const t = applyValue(a, k, size - 1, true)
  expect(validCrop(t, src)).toBe(true)
  expect(shown({ ...a, t }, k, true)).toBeCloseTo(size - 1)
  expect(validCrop(applyValue(a, k, size - 0.5, true), src)).toBe(false)
  const rect = getCropRect(t, src)
  expect(Math.min(rect.width, rect.height)).toBeCloseTo(1)
})
it.each(handles)('resizes %s from opposite point after flip and rotation', (h) => {
  const a = item({ rotation: 35, anchorX: 80, scaleX: -62, left: 7, top: 12 })
  const g = shape(a)
  const origin = {
    x: h.includes('w') ? g.right : h.includes('e') ? g.left : 0,
    y: h.includes('n') ? g.bottom : h.includes('s') ? g.top : 0
  }
  const t = resize(a, h, { x: 22, y: 61 })
  close(g.world(origin), shape({ ...a, t }).world(origin))
  expect(t.scaleX).toBeLessThan(0)
  const moved = resize(a, h, { x: -35, y: 21 }, false, true)
  close(g, shape({ ...a, t: moved }))
  expect(allowed(cropDrag(a, h, { x: 6000, y: -2000 }), src)).toBe(true)
})
it('moves an external anchor and unwraps turns', () => {
  const a = item({ rotation: 90, scaleX: -50 })
  const t = anchorDrag(a, { x: -300, y: 600 }, 0)
  expect(t.anchorX).toBeCloseTo(-1200)
  close(shape(a).center, shape({ ...a, t }).center)
  expect(turn(179, -177)).toBe(4)
  expect(turn(-179, 177)).toBe(-4)
})
it('snaps to the nearest guide in screen units', () => {
  const box = axes(item({ scaleX: 50, scaleY: 50 }))
  expect(snap(box, { x: 6, y: -3 }, frame, [], 8).guides).toEqual({ x: 960, y: 540 })
  expect(snap(box, { x: 6, y: -3 }, frame, [], 2).guides).toEqual({})
  expect(
    snap(box, { x: 8, y: 15 }, frame, [axes(item({ x: 9, y: 14, scaleX: 30, scaleY: 30 }))], 8).d
  ).toEqual({ x: 9, y: 14 })
  expect(snap(box, { x: 31, y: 39 }, frame, [], 8, [], { x: 990 }).guides.x).toBe(990)
})
const list = [
  item({ x: -500, scaleX: 15, scaleY: 12, anchorX: 40, rotation: 30 }, 'a'),
  item({ x: -100, scaleX: 40, scaleY: 20 }, 'b'),
  item({ x: 590, scaleX: -25, scaleY: 30 }, 'c')
]
it.each(['left', 'right', 'top', 'bottom', 'x', 'y', 'center'] as const)(
  'aligns visible rotated bounds %s',
  (key) => {
    const values = align(list, key, 'frame', 'b')
    for (const a of list) {
      const b = axes({ ...a, t: values.get(a.id)! })
      if (key === 'center') close(b.center, { x: 960, y: 540 })
      else if (key === 'x' || key === 'y') expect(b.center[key]).toBeCloseTo(key === 'x' ? 960 : 540)
      else expect(b[key]).toBeCloseTo(key === 'right' ? 1920 : key === 'bottom' ? 1080 : 0)
    }
  }
)
it('distributes variable widths around fixed endpoints', () => {
  const v = distribute(list, 'x', true)
  const [a, b, c] = list.map((a) => axes({ ...a, t: v.get(a.id)! }))
  expect(b.left - a.right).toBeCloseTo(c.left - b.right)
  expect(v.get('a')).toEqual(list[0].t)
  const u = distribute(list, 'x', false)
  expect(shape({ ...list[1], t: u.get('b')! }).center.x).toBeCloseTo((a.center.x + c.center.x) / 2)
})
it('preserves group pivot under rotation, scaling and translation', () => {
  const b = group(list),
    v = groupChange(list, { x: 14, y: -9 }, 0.75, 87)
  list.forEach((a) => {
    const prev = shape(a),
      next = shape({ ...a, t: v.get(a.id)! })
    const part = rotate({ x: prev.x - b.center.x, y: prev.y - b.center.y }, (87 * Math.PI) / 180)
    close(next, { x: b.center.x + part.x * 0.75 + 14, y: b.center.y + part.y * 0.75 - 9 })
    expect(next.sx).toBeCloseTo(prev.sx * 0.75)
  })
  const s = resizeGroup(list, 'se', { x: 44, y: 19 })
  const r = group(list.map((a) => ({ ...a, t: s.get(a.id)! })))
  expect(r.left).toBeCloseTo(b.left)
  expect(r.top).toBeCloseTo(b.top)
})
it('fit, fill, actual, width and height use normalized source only once', () => {
  const a = { ...item(), src: { width: 3840, height: 1920 } }
  expect(fit(a, 'actual').scaleX).toBe(200)
  expect(fit(a, 'fit').scaleX).toBe(100)
  expect(fit(a, 'width').scaleX).toBe(100)
  expect(fit(a, 'height').scaleX).toBe(112.5)
  expect(fit(a, 'fill').scaleX).toBe(112.5)
})
it.each(names)('relative preset %s', (name) => {
  for (const frame of [
    { width: 1920, height: 1080 },
    { width: 3840, height: 2160 },
    { width: 1080, height: 1920 }
  ]) {
    const a = { ...item(), frame },
      t = preset(a, name),
      b = axes({ ...a, t })
    expect(allowed(t, src)).toBe(true)
    expect(b.left).toBeGreaterThanOrEqual(-1e-7)
    expect(b.bottom).toBeLessThanOrEqual(frame.height + 1e-7)
    if (name.startsWith('grid')) {
      expect(b.width).toBeCloseTo(frame.width / 2)
      expect(b.height).toBeCloseTo(frame.height / 2)
    }
    if (name.startsWith('pip')) expect(b.width).toBeLessThanOrEqual(frame.width * 0.3 + 1e-8)
  }
})
it('supports exact attribute subsets and relative anchors across resolutions', () => {
  const a = item({ x: -90, anchorX: 300, rotation: 40, opacity: 55, scaleY: -75, top: 25 }),
    b = { ...item(), src: frame, frame: src }
  expect(paste(b, a, ['opacity', 'flipY'])).toEqual({ ...base, opacity: 55, scaleY: -100 })
  const t = paste(b, a, attributes)
  expect(shown({ ...b, t }, 'anchorX')).toBeCloseTo(shown(a, 'anchorX') / 2)
  expect(shown({ ...b, t }, 'x')).toBeCloseTo(shown(a, 'x') * 2)
  const abs = paste(b, a, attributes, false, false)
  expect(shown({ ...b, t: abs }, 'anchorX')).toBeCloseTo(shown(a, 'anchorX'))
  expect(shown({ ...b, t: abs }, 'x')).toBeCloseTo(shown(a, 'x'))
})
it('keeps schema 1 units, negative scale and keyframe data intact across save', () => {
  const project = structuredClone(added),
    clip = clips(project)[0]
  clip.transform = {
    ...base,
    scaleX: -30,
    scaleY: 123.5,
    rotation: 720,
    opacity: 0.75,
    x: 0.5,
    anchorY: 41.7,
    left: 6.2
  }
  const round = decode(encode(project))
  expect(round.schemaVersion).toBe(1)
  expect(clips(round)[0]).toEqual(clip)
  expect(p.schemaVersion).toBe(1)
})
it('measures 50 selected items and 50000 affine mappings', () => {
  const set = Array.from({ length: 50 }, (_, i) => item({ rotation: 7 * i, x: 3 * i, y: i }, String(i)))
  let sum = 0
  const t0 = performance.now()
  for (let i = 0; i < 1000; i++) for (const a of set) sum += shape(a).local({ x: i, y: 120 }).x
  const t1 = performance.now()
  for (let i = 0; i < 1000; i++) sum += groupChange(set, { x: 1, y: 2 }, 1 + i / 3000, i).get('1')!.x
  const t2 = performance.now()
  expect(Number.isFinite(sum)).toBe(true)
  mkdirSync('verification/transform', { recursive: true })
  writeFileSync(
    'verification/transform/benchmark.json',
    JSON.stringify({
      matrices: 50000,
      matrixMs: t1 - t0,
      groupUpdates: 1000,
      items: 50,
      groupMs: t2 - t1,
      heapMiB: process.memoryUsage().heapUsed / 1048576
    })
  )
})

it('keeps the active transform through thumbnail updates, cancels when the source or timeline changes', () => {
  const [movie, image] = added.mediaAssets
  const ids = [movie.id]
  const assets = [...added.mediaAssets]
  const next = { ...added, mediaAssets: assets }
  assets[1] = { ...image, thumbnailKey: 'other' }
  expect(sameDragSource(added, next, ids)).toBe(true)
  assets[0] = { ...movie, thumbnailKey: 'refreshed' }
  expect(sameDragSource(added, next, ids)).toBe(true)
  expect(sameDragSource(added, { ...next, sequences: [...added.sequences] }, ids)).toBe(false)
  expect(sameDragSource(added, { ...next, settings: { ...added.settings } }, ids)).toBe(false)
  assets[0] = { ...movie, absolutePath: image.absolutePath }
  expect(sameDragSource(added, next, ids)).toBe(false)
  assets[0] = { ...movie, metadata: { ...movie.metadata, width: 10 } }
  expect(sameDragSource(added, next, ids)).toBe(false)
  assets[0] = { ...movie, bytes: movie.bytes + 1 }
  expect(sameDragSource(added, next, ids)).toBe(false)
})
