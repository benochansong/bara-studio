import { progress, cubic } from '../animation/curves'
import {
  clamp,
  type GraphicAnimation,
  type GraphicDocument,
  type Knot,
  type Layer,
  type Point
} from './model'
export function phases(d: GraphicDocument, n: number, delay = 0) {
  const duration = d.originalDuration ?? d.endFrame - d.startFrame,
    span = Math.max(0, duration - 1),
    wait = Math.min(delay, Math.floor(span / 3)),
    factor = Math.min(1, (span - wait) / Math.max(1, d.entry + d.exit))
  const enter = d.entry * factor,
    exit = d.exit * factor
  return {
    in: enter ? clamp((n - wait) / enter) : Number(n >= wait),
    out: exit ? clamp((span - n) / exit) : 1,
    hold: span - wait - enter - exit,
    wait
  }
}
export function channelValue(c: GraphicAnimation, n: number) {
  const keys = c.keys,
    last = keys.at(-1)!,
    a = Math.max(0, (n - c.delay) / c.stretch)
  let t = c.loop && last.frame ? a % last.frame : Math.min(last.frame, a)
  if (c.reverse) t = last.frame - t
  const i = keys.findIndex((k) => k.frame >= t)
  if (i < 1) return keys[0].value
  const l = keys[i - 1],
    r = keys[i],
    u = progress(l, (t - l.frame) / (r.frame - l.frame))
  if (c.property === 'fill' || c.property === 'stroke') {
    const rgb = (k: number) => Math.round(((l.value >> k) & 255) * (1 - u) + ((r.value >> k) & 255) * u)
    return (rgb(16) << 16) + (rgb(8) << 8) + rgb(0)
  }
  return l.value + (r.value - l.value) * u
}
export function pathAt(points: Point[], t: number) {
  const lengths = points.map((p, i) => (i ? Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) : 0))
  let d = lengths.reduce((a, b) => a + b, 0) * clamp(t)
  for (let i = 1; i < points.length; i++) {
    if (lengths[i] > 0 && d <= lengths[i]) {
      const a = points[i - 1],
        b = points[i],
        u = d / lengths[i]
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, i }
    }
    d -= lengths[i]
  }
  return { ...(points.at(-1) ?? { x: 0, y: 0 }), i: points.length }
}
export function flatten(knots: Knot[], closed = false) {
  const result: Point[] = []
  for (const [i, b] of (closed && knots.length ? [...knots, knots[0]] : knots).entries()) {
    const a = knots[i - 1]
    if (a && (a.out || b.in)) {
      const m = a.out ?? a,
        n = b.in ?? b
      for (let j = 1; j < 24; j++)
        result.push({ x: cubic(a.x, m.x, n.x, b.x, j / 24), y: cubic(a.y, m.y, n.y, b.y, j / 24) })
    }
    result.push(b)
  }
  return result
}
export const ease = (t: number) => 1 - (1 - clamp(t)) ** 3
export function evaluate(d: GraphicDocument, l: Layer, n: number, index = 0) {
  const local = n - l.start - index * l.stagger
  if (!l.visible || local < 0 || local >= l.end - l.start) return
  const p = phases(d, n, l.start + l.delay + index * l.stagger)
  if (n < p.wait) return
  const v = { ...l },
    u = ease(p.in),
    motion = d.reduce ? 0 : d.brand.intensity,
    k = (1 - u) * motion
  for (const c of l.channels)
    if (c.enabled) {
      const x = channelValue(c, local)
      if (c.property === 'fill' || c.property === 'stroke')
        v[c.property] =
          '#' +
          Math.round(clamp(x, 0, 16777215))
            .toString(16)
            .padStart(6, '0')
      else v[c.property] = x
    }
  v.x += l.dx * index
  v.y += l.dy * index
  const effect = d.reduce ? 'Fade In' : v.effect
  if (effect !== 'None') v.opacity *= ease(p.out) * (effect === 'Ticker' ? 1 : clamp(p.in * 4))
  const pulse = Math.sin((n / d.fps) * Math.PI * 2)
  switch (effect) {
    case 'Slide Up':
      v.y += k * 0.08
      break
    case 'Slide Down':
      v.y -= k * 0.08
      break
    case 'Slide Right':
      v.x -= k * 0.12
      break
    case 'Slide Left':
      v.x += k * 0.12
      break
    case 'Pop In':
    case 'Scale Up':
      v.scale *= 1 - k * 0.85
      break
    case 'Scale Down':
    case 'Impact Text':
      v.scale *= 1 + k * (effect === 'Impact Text' ? 1.25 : 0.5)
      break
    case 'Elastic':
    case 'Bounce':
    case 'Elastic Expansion':
      v.scale *= 1 - Math.cos(p.in * (effect === 'Bounce' ? 10 : 16)) * k
      break
    case 'Drop In':
      v.y -= k * 0.35 * Math.cos(p.in * 9)
      break
    case 'Rotation Reveal':
      v.rotation -= k * 90
      break
    case 'Blur Reveal':
      v.blur += k * 15
      break
    case 'Mask Reveal':
      v.mask = 'Left'
      v.progress *= u
      break
    case 'Trim Paths':
    case 'Stroke Reveal':
      v.progress *= u
      break
    case 'Gradient Sweep':
      v.sweep = p.in
      break
    case 'Outline Pulse':
      v.strokeWidth = Math.max(2, v.strokeWidth) * (1 + motion * pulse * 0.45)
      break
    case 'Ticker':
      v.x = 1 + v.w / 2 - (1 + v.w) * clamp(n / (d.originalDuration ?? d.endFrame - d.startFrame))
      break
    case 'Color Transition': {
      const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)),
        a = rgb(v.stroke)
      v.fill =
        '#' +
        rgb(v.fill)
          .map((b, i) =>
            Math.round(a[i] * (1 - u) + b * u)
              .toString(16)
              .padStart(2, '0')
          )
          .join('')
      break
    }
    case 'Shape Morph':
      if (l.points.length && l.points.length === l.morph.length) {
        const mix = (a: Point, b: Point) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u })
        v.points = l.points.map((a, i) => {
          const b = l.morph[i]
          return { ...mix(a, b), in: mix(a.in ?? a, b.in ?? b), out: mix(a.out ?? a, b.out ?? b) }
        })
      } else v.scale *= 1 - k * 0.5
      break
    case 'Path Follow':
      if (l.points.length > 1) {
        const at = pathAt(flatten(l.points), u)
        v.x = at.x
        v.y = at.y
      }
      break
  }
  v.w = clamp(v.w, 0.00001, 10)
  v.h = clamp(v.h, 0.00001, 10)
  v.scale = clamp(v.scale, 0.001, 20)
  v.opacity = clamp(v.opacity)
  v.blur = clamp(v.blur, 0, 64)
  v.strokeWidth = clamp(v.strokeWidth, 0, 1024)
  v.progress = clamp(v.progress)
  return { v, p }
}
