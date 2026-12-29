import { createCanvas, type Canvas } from '@napi-rs/canvas'
import { clamp } from '../../shared/graphics/model'
import type { L } from '../../shared/thumbnail/model'
export const channel = (ink: string, i: number) => parseInt(ink.slice(1 + i * 2, 3 + i * 2), 16)
function walk(w: number, h: number, start: number[], ok: (p: number) => boolean, visit: (p: number) => void) {
  const seen = new Uint8Array(w * h),
    q = new Uint32Array(w * h)
  let n = 0
  function take(p: number) {
    if (seen[p]) return
    seen[p] = 1
    if (ok(p)) q[n++] = p
  }
  start.forEach(take)
  for (let i = 0; i < n; i++) {
    const p = q[i]
    visit(p)
    if (p % w) take(p - 1)
    if ((p + 1) % w) take(p + 1)
    if (p >= w) take(p - w)
    if (p + w < w * h) take(p + w)
  }
}
function spread(src: Uint8ClampedArray, w: number, h: number, r: number) {
  const t = new Uint8ClampedArray(src.length),
    rad = Math.abs(r)
  function pass(
    a: Uint8ClampedArray,
    b: Uint8ClampedArray,
    n: number,
    m: number,
    step: number,
    stride: number
  ) {
    const q = new Int32Array(n)
    for (let j = 0; j < m; j++) {
      const offset = j * stride
      let lo = 0,
        hi = 0
      for (let x = 0; x < n + rad; x++) {
        if (x < n) {
          while (hi > lo && (a[offset + q[hi - 1] * step] - a[offset + x * step]) * r <= 0) hi--
          q[hi++] = x
        }
        if (x >= rad) {
          if (q[lo] < x - 2 * rad) lo++
          b[offset + (x - rad) * step] = a[offset + q[lo] * step]
        }
      }
    }
  }
  pass(src, t, w, h, 1, w)
  pass(t, src, h, w, w, 1)
}
export function mask(c: Canvas, l: L, s: number) {
  const m = l.alpha,
    w = c.width,
    h = c.height
  if (!m.steps.length && !m.invert) return
  const a = createCanvas(w, h),
    ctx = a.getContext('2d'),
    out = c.getContext('2d')
  const first = m.steps[0]
  if (!first || first.remove || ['erase', 'restore', 'key', 'wand'].includes(first.tool))
    ctx.fillRect(0, 0, w, h)
  for (const st of m.steps) {
    const pts = st.points.map((p) => [p.x * w, p.y * h]),
      [x, y] = pts[0],
      [X, Y] = pts.at(-1)!,
      tool = st.tool
    const erase = tool === 'erase' || (tool !== 'restore' && st.remove)
    ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over'
    if (tool === 'key' || tool === 'wand') {
      const data = out.getImageData(0, 0, w, h).data,
        raw = ctx.getImageData(0, 0, w, h),
        p = Math.min(h - 1, Math.floor(y)) * w + Math.min(w - 1, Math.floor(x)),
        lim = (st.tolerance * 441) ** 2
      const ok = (i: number) =>
        (data[i * 4] - data[p * 4]) ** 2 +
          (data[i * 4 + 1] - data[p * 4 + 1]) ** 2 +
          (data[i * 4 + 2] - data[p * 4 + 2]) ** 2 <=
        lim
      const change = (i: number) => {
        raw.data[i * 4 + 3] = erase ? 0 : 255
      }
      if (tool === 'wand') walk(w, h, [p], ok, change)
      else
        for (let i = 0; i < w * h; i++) {
          if (ok(i)) change(i)
        }
      ctx.putImageData(raw, 0, 0)
      continue
    }
    ctx.beginPath()
    if (tool === 'rect') ctx.rect(x, y, X - x, Y - y)
    else if (tool === 'ellipse')
      ctx.ellipse((x + X) / 2, (y + Y) / 2, Math.abs(X - x) / 2, Math.abs(Y - y) / 2, 0, 0, Math.PI * 2)
    else {
      ctx.moveTo(x, y)
      for (const [u, v] of pts) ctx.lineTo(u, v)
      if (tool !== 'polygon') {
        ctx.lineWidth = Math.max(1, st.size * Math.min(w, h))
        ctx.lineCap = ctx.lineJoin = 'round'
        ctx.lineTo(X + 0.01, Y)
        ctx.stroke()
        continue
      }
    }
    ctx.fill()
  }
  if (m.holes || m.expand || m.invert) {
    const raw = ctx.getImageData(0, 0, w, h),
      v = new Uint8ClampedArray(w * h)
    for (let i = 0; i < v.length; i++) v[i] = raw.data[4 * i + 3]
    if (m.holes) {
      const edge: number[] = []
      for (let i = 0; i < w; i++) edge.push(i, (h - 1) * w + i)
      for (let i = 0; i < h; i++) edge.push(i * w, (i + 1) * w - 1)
      const outside = new Uint8Array(w * h)
      walk(
        w,
        h,
        edge,
        (p) => v[p] < 128,
        (p) => {
          outside[p] = 1
        }
      )
      for (let i = 0; i < v.length; i++) if (!outside[i]) v[i] = 255
    }
    if (m.expand) spread(v, w, h, Math.sign(m.expand) * Math.ceil(Math.abs(m.expand) * s))
    for (let i = 0; i < v.length; i++) raw.data[4 * i + 3] = m.invert ? 255 - v[i] : v[i]
    ctx.putImageData(raw, 0, 0)
  }
  out.save()
  out.globalCompositeOperation = 'destination-in'
  if (m.feather) out.filter = 'blur(' + m.feather * s + 'px)'
  out.drawImage(a, 0, 0)
  out.restore()
  return a
}
export function grade(c: Canvas, l: L) {
  const t = l.correction
  if (!Object.values(t).some(Boolean)) return
  const ctx = c.getContext('2d'),
    w = c.width,
    h = c.height,
    raw = ctx.getImageData(0, 0, w, h),
    d = raw.data
  const buf = t.sharp || t.clarity ? d.slice() : null
  const lo = [0, 1, 2].map((i) => channel(l.shade, i)),
    hi = lo.map((_, i) => channel(l.accent, i)),
    gain = 2 ** (t.exposure * 2),
    gamma = 2 ** -t.gamma,
    color = [t.warmth * 42, t.tint * 35, -t.warmth * 42]
  for (let i = 0; i < d.length; i += 4) {
    const y = (0.213 * d[i] + 0.715 * d[i + 1] + 0.072 * d[i + 2]) / 255
    const lum =
      255 * ((y ** gamma - 0.5) * (1 + t.contrast) + 0.5) * gain +
      90 * t.brightness +
      64 * (t.shadows * (1 - y) ** 2 + t.lights * y ** 2 + t.black * (1 - y) ** 5 + t.white * y ** 5)
    const sat = t.mono
      ? 0
      : 1 +
        t.saturation +
        t.vibrance * (1 - (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2])) / 255)
    for (let j = 0; j < 3; j++) {
      const p = i + j,
        r = i >= w * 28 && i < d.length - w * 28 ? 28 : 4
      const diff =
        buf && i >= 4 * w && i < d.length - 4 * w && i % (4 * w) >= r && i % (4 * w) < 4 * w - r
          ? (buf[p] - (buf[p - 4] + buf[p + 4] + buf[p - w * 4] + buf[p + w * 4]) / 4) * t.sharp * 3 +
            (buf[p] - (buf[p - r] + buf[p + r]) / 2) * t.clarity
          : 0
      d[p] =
        (t.duotone ? lo[j] + (hi[j] - lo[j]) * clamp(lum / 255) : lum + (d[p] - 255 * y) * sat + color[j]) +
        diff
    }
  }
  ctx.putImageData(raw, 0, 0)
}
