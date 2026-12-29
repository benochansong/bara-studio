import { type Plot, extent, scale } from './plot'
import { sum, quantile, format } from './values'
export function radial(o: Plot) {
  const { c, ctx, cols, s, w, p, top, h, fg, tall, fmt, text, rect, color, line, names, len, t } = o
  const values = cols[0],
    cx = p + w * (tall ? 0.5 : 0.29),
    cy = top + h * (tall ? 0.29 : 0.5),
    r = Math.min(w * 0.32, h * (tall ? 0.26 : 0.46))
  if (c.kind === 'Counter' || c.kind === 'Gauge') {
    const n = values[0]
    if (n === undefined) return
    const value = c.from + (n - c.from) * t,
      x = p + w / 2,
      y = top + h * 0.51
    if (c.kind === 'Gauge') {
      const radius = Math.min(h * 0.64, w * 0.38)
      for (const [z, ink] of [
        [1, fg + '28'],
        [Math.max(0, Math.min(1, value / (c.reference || 100))), color(0)]
      ] as const) {
        ctx.beginPath()
        ctx.arc(x, y + h * 0.16, radius, Math.PI, Math.PI * (1 + z))
        ctx.strokeStyle = ink
        ctx.lineWidth = s * 0.042
        ctx.stroke()
      }
    }
    text(
      fmt(t === 1 ? n : value),
      x,
      y,
      c.kind === 'Counter' ? 0.15 * s : 0.085 * s,
      color(0),
      'center',
      w * 0.91,
      800,
      o.b.numberFont
    )
    text(names[0], x, top + h * 0.82, s * 0.047, fg, 'center', w)
    if (c.kind === 'Counter') {
      rect(p + w * 0.15, top + h * 0.95, w * 0.7, s * 0.01, fg + '20')
      rect(p + w * 0.15, top + h * 0.95, w * 0.7 * t, s * 0.01, color(0))
    }
    return
  }
  const total = sum(values.map((v) => v ?? 0))
  if (!total) return
  let angle = -Math.PI / 2
  for (let i = 0; i < len; i++) {
    const part = (values[i] ?? 0) / total,
      end = angle + t * part * Math.PI * 2,
      mid = (angle + end) / 2,
      d = c.focus === i ? r * 0.06 : 0,
      x = cx + d * Math.cos(mid),
      y = cy + d * Math.sin(mid)
    ctx.fillStyle = color(i)
    ctx.beginPath()
    ctx.arc(x, y, r, angle, end)
    if (c.kind === 'Donut') ctx.arc(x, y, r * 0.69, end, angle, true)
    else ctx.lineTo(x, y)
    ctx.closePath()
    ctx.fill()
    angle = end
    if (c.legend || c.labels) {
      const lx = p + (tall ? 0 : w * 0.59),
        width = w * (tall ? 1 : 0.41),
        slot = (h * (tall ? 0.42 : 0.9)) / len,
        ly = top + h * (tall ? 0.59 : 0.05) + (i + 0.5) * slot,
        size = Math.min(s * 0.035, slot * 0.48)
      rect(lx, ly - size * 0.32, size * 0.65, size * 0.65, color(i), size * 0.15)
      text(names[i], lx + size, ly, size, fg, 'left', width * 0.59 - size)
      text(
        format(part * 100, { ...c, currency: '', prefix: '', digits: 1 }, o.ko, '%'),
        lx + width,
        ly,
        size,
        fg,
        'right',
        width * 0.4
      )
      line(lx, ly + slot * 0.47, lx + width, ly + slot * 0.47)
    }
  }
  if (c.kind === 'Donut') {
    text(o.ko ? '합계' : 'TOTAL', cx, cy - r * 0.15, r * 0.122, fg + 'bb', 'center', r)
    text(fmt(total * t), cx, cy + r * 0.11, r * 0.219, fg, 'center', r * 1.24)
  }
}
export function distribution(o: Plot) {
  const { c, cols, s, w, p, top, h, fg, fmt, text, rect, color, line, t } = o
  const vals = cols[0].filter((n): n is number => n !== undefined).sort((a, b) => a - b),
    [lo, hi] = extent(vals, false),
    x = (n: number) => p + scale(n, lo, hi) * w
  if (!vals.length) return
  if (c.kind === 'Box') {
    const qs = [0, 0.25, 0.5, 0.75, 1].map((q) => quantile(vals, q)),
      cy = top + h / 2
    line(p, cy, p + w, cy, fg, s * 0.004)
    rect(x(qs[1]), cy - h * 0.21, x(qs[3]) - x(qs[1]), h * 0.42, color(0) + 'ba')
    qs.forEach((v, i) => {
      line(x(v), cy - h * 0.24 * t, x(v), cy + h * 0.24 * t, fg, s * 0.004)
      text(fmt(v), x(v), cy + h * (i % 2 ? 0.33 : -0.33), s * 0.03, fg, 'center', 0.18 * w)
    })
  } else {
    const count = Math.min(40, Math.ceil(Math.sqrt(vals.length))),
      bins = new Array<number>(count).fill(0)
    for (const v of vals) bins[Math.min(count - 1, Math.floor(scale(v, lo, hi) * count))]++
    bins.forEach((n, i) => {
      const k = ((h * n) / Math.max(...bins)) * t
      rect(p + (i * w) / count, top + h, w / count - 1, -k, color(0))
      text(
        String(n),
        p + ((i + 0.5) * w) / count,
        top + h - k - s * 0.022,
        s * 0.023,
        fg,
        'center',
        w / count
      )
      text(
        fmt(lo + (i * (hi - lo)) / count),
        p + (i * w) / count,
        top + h + s * 0.026,
        s * 0.018,
        fg,
        'center',
        w / count
      )
    })
  }
}
