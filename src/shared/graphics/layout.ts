import { graphicContext } from '../cinematic/safety'
import type { Analysis, Scene } from '../cinematic/analyze'
import { evaluate } from './animation'
import type { GraphicDocument, Layer } from './model'
import { locate } from './tracking'
import { connector } from './render'
import type { Size } from '../geometry'
import type { Point } from './model'
const rect = (l: Pick<Layer, 'x' | 'y' | 'w' | 'h'>) => ({
  x: l.x - l.w / 2,
  y: l.y - l.h / 2,
  w: l.w,
  h: l.h
})
type Box = ReturnType<typeof rect>
const hit = (a: Box, b: Box) => a.x < b.x + b.w && a.y < b.y + b.h && a.x + a.w > b.x && a.y + a.h > b.y
function through(a: Point, b: Point, r: Box) {
  let low = 0,
    high = 1
  for (const k of ['x', 'y'] as const) {
    const v = b[k] - a[k],
      max = r[k] + (k === 'x' ? r.w : r.h)
    if (!v) {
      if (a[k] < r[k] || a[k] > max) return false
      continue
    }
    const d = (r[k] - a[k]) / v,
      e = (max - a[k]) / v
    low = Math.max(low, Math.min(d, e))
    high = Math.min(high, Math.max(d, e))
  }
  return high >= low
}
export function check(a: Analysis, r: Scene | undefined, d: GraphicDocument, replace?: string) {
  const warnings = new Set<string>()
  if (
    d.layers.some(
      (l) => l.effect === 'Shape Morph' && (!l.points.length || l.points.length !== l.morph.length)
    )
  )
    warnings.add('morph')
  const length = d.endFrame - d.startFrame,
    samples = Math.min(12, Math.max(1, length - 1))
  const text = d.layers
    .filter((l) => l.visible && l.type === 'text')
    .map((l) => l.text)
    .join(' ')
  if (text.length / (length / d.fps) > 14) warnings.add('reading')
  if (
    !d.visualization &&
    d.dataBindings.some((b) => b.value === undefined && b.missingValuePolicy === 'Review')
  )
    warnings.add('data')
  if (
    d.layers.some(
      (l) => l.type === 'image' && (!l.asset || !a.x.assets.has(l.asset) || a.x.missing.has(l.asset))
    )
  )
    warnings.add('asset')
  const ref = r && { clip: r.c, size: r.src }
  const existing = a.x.video.flatMap((t) =>
    t.clips.filter(
      (c) =>
        c.type === 'text' &&
        c.id !== replace &&
        c.enabled &&
        c.startFrame < d.endFrame &&
        c.startFrame + c.durationFrames > d.startFrame
    )
  )
  for (let i = 0; i <= samples; i++) {
    const n = Math.round((i * (length - 1)) / samples),
      f = d.startFrame + n
    const obstacles: { code: string; box: Box }[] = []
    if (r?.c.camera?.enabled && r.c.camera.direction) {
      const cam = graphicContext(r, r.c.camera, a.format, a.fps, f - r.c.startFrame)
      for (const box of cam.bounds) obstacles.push({ code: box.face ? 'face' : 'subject', box })
    }
    for (const t of a.x.s.captions?.tracks ?? [])
      for (const c of t.cues)
        if (!c.disabled && f >= c.startFrame && f < c.endFrame)
          obstacles.push({
            code: 'subtitle',
            box: rect({ ...c.position, x: c.position?.x ?? 0.5, y: c.position?.y ?? 0.85, w: 0.86, h: 0.135 })
          })
    for (const c of existing)
      if (c.type === 'text' && f >= c.startFrame && f < c.startFrame + c.durationFrames) {
        const doc = c.text.motionGraphic
        if (doc) {
          for (const v of doc.layers)
            if (v.visible && ['panel', 'title', 'logo'].includes(v.role))
              obstacles.push({ code: 'graphic', box: rect(v) })
        } else
          obstacles.push({
            code: 'title',
            box: rect(c.text.design?.box ?? { x: 0.5, y: 0.5, w: 0.8, h: 0.2 })
          })
      }
    for (const l of d.layers) {
      const v = evaluate(d, l, n + d.offset)?.v
      if (!v || v.opacity < 0.1 || v.type === 'group' || v.type === 'spotlight') continue
      const at = locate(d, v.space, f, d, ref)
      if (at.lost) warnings.add('tracking')
      if (v.type === 'line') {
        const line = connector(at, v, d.route)
        if (
          obstacles.some(
            (o) =>
              o.code !== 'subject' &&
              o.code !== 'face' &&
              line.some((q, j) => j > 0 && through(line[j - 1], q, o.box))
          )
        )
          warnings.add('line')
        continue
      }
      if (v.role === 'target' || (v.space !== 'screen' && v.type !== 'lens')) {
        v.x += at.x - d.target.x
        v.y += at.y - d.target.y
      }
      const chart = d.visualization?.panels.find((c) => c.id === l.id)
      const box = chart
          ? rect({ ...v, w: v.w * v.scale * (1 - 2 * chart.padding), h: v.h * v.scale * 0.875 })
          : rect({ ...v, w: v.w * v.scale, h: v.h * v.scale }),
        bottom = d.height > d.width ? 0.82 : 0.94
      if (box.x < 0.035 || box.y < 0.04 || box.x + box.w > 0.965 || box.y + box.h > bottom)
        warnings.add('safe')
      for (const o of obstacles)
        if (hit(box, o.box) && !(v.role === 'target' && ['subject', 'face'].includes(o.code)))
          warnings.add(o.code)
    }
  }
  return [...warnings]
}
export function shift(d: GraphicDocument, dx: number, dy: number) {
  return {
    ...d,
    layers: d.layers.map((l) =>
      l.locked || l.role === 'target' || l.parent || l.type === 'group'
        ? l
        : { ...l, x: l.x + dx, y: l.y + dy }
    )
  }
}
export function arrange(a: Analysis, r: Scene | undefined, d: GraphicDocument, replace?: string) {
  let doc = d,
    warnings = check(a, r, d, replace)
  const panel = d.layers.find((l) => l.role === 'panel')
  if (!panel || d.locked || d.layers.some((l) => l.locked) || !warnings.length) return { doc, warnings }
  for (const x of [panel.x, 0.1 + panel.w / 2, 0.9 - panel.w / 2, 0.5])
    for (const y of [
      0.058 + panel.h / 2,
      0.19,
      0.37,
      0.62,
      0.72,
      (d.height > d.width ? 0.795 : 0.92) - panel.h / 2
    ]) {
      const candidate = shift(d, x - panel.x, y - panel.y)
      for (const route of d.layers.some((l) => l.type === 'line')
        ? ([d.route, 'Straight', 'Curve', 'Elbow'] as const)
        : [d.route]) {
        candidate.route = route
        const next = check(a, r, candidate, replace)
        if (next.length < warnings.length) {
          doc = { ...candidate }
          warnings = next
        }
        if (!warnings.length) return { doc, warnings }
      }
    }
  if (warnings.length && panel.h > 0.22 && d.layers.filter((l) => l.role === 'panel').length === 1) {
    const adjusted = {
      ...d,
      layers: d.layers.map((l) => ({ ...l, h: l.h * 0.72, y: panel.y + (l.y - panel.y) * 0.72 }))
    }
    for (const y of [0.16, 0.73]) {
      const candidate = shift(adjusted, 0, y - panel.y),
        next = check(a, r, candidate, replace)
      if (next.length < warnings.length) {
        doc = candidate
        warnings = next
      }
    }
  }
  return { doc, warnings }
}
export function reflow(d: GraphicDocument, size: Size) {
  if (d.width === size.width && d.height === size.height) return d
  const tall = size.width < size.height,
    swapped = tall !== d.width < d.height,
    panel = d.layers.filter((l) => l.role === 'panel')
  const scale = Math.min(size.width, size.height) / Math.min(d.width, d.height)
  const result = {
    ...d,
    ...{ width: size.width, height: size.height },
    layers: d.layers.map((l) => {
      if (!swapped || l.locked || l.parent || l.role === 'target' || !panel.length) return l
      const p = panel.reduce((best, x) =>
        Math.hypot(l.x - x.x, l.y - x.y) < Math.hypot(l.x - best.x, l.y - best.y) ? x : best
      )
      const w = tall ? 0.82 : panel.length > 1 ? 0.78 / panel.length : 0.52,
        h = tall ? Math.min(0.58 / panel.length, Math.max(0.16, p.h)) : 0.2
      const x = tall ? 0.5 : panel.length > 1 ? 0.1 + (0.8 * (panel.indexOf(p) + 0.5)) / panel.length : 0.38
      const y =
        panel.length > 1
          ? tall
            ? 0.49 + 0.61 * ((panel.indexOf(p) + 0.5) / panel.length - 0.5)
            : 0.48
          : p.y > 0.6
            ? 0.68
            : p.y
      return {
        ...l,
        x: x + ((l.x - p.x) * w) / p.w,
        y: y + ((l.y - p.y) * h) / p.h,
        w: (l.w * w) / p.w,
        h: (l.h * h) / p.h,
        fontSize: Math.min(512, ((l.fontSize * scale * d.width) / size.width) * (tall ? 0.72 : 1.4))
      }
    })
  }
  return result
}
