import type { Face } from './model'
import { type Context, type Layout, type Rect, fontString, width } from './layout'
import { count } from './numbers'
import { panel, rectangle, opacity } from './paint'
import { clamp } from '../transitions/timing'
import { keysAt, timeline } from './motion'
function caption(
  ctx: Context,
  value: string,
  x: number,
  y: number,
  w: number,
  sz: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'left',
  weight = 700
) {
  if (!value || w <= 0) return
  ctx.save()
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillStyle = color
  ctx.font = fontString(font, weight, sz)
  ctx.fillText(value, x, y, w)
  ctx.restore()
}
function digits(ctx: Context, f: Face, k: number, b: Rect, n: number) {
  const d = f.design,
    g = d.graphic,
    c = d.counter!
  const keys = keysAt(d, n)
  const { value, ratio, t } = count(c, n, keys.number)
  const font = fontString(g.numberFont, 800, 62 * k)
  const max = Math.max(
    ...[count(c, 0).value, count(c, c.duration).value, value].map((v) =>
      width(ctx, font, v.replace(/\d/g, '8'))
    )
  )
  const y = b.y + b.h + 52 * k
  ctx.save()
  ctx.translate(b.x + (d.align === 'center' ? b.w / 2 : d.align === 'right' ? b.w : 0), y)
  const scale = Math.min(1, b.w / Math.max(1, max))
  ctx.scale(scale, scale)
  ctx.font = font
  ctx.fillStyle = g.accent
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const rolling = c.mode === 'rolling' || c.mode === 'odometer'
  if (rolling) {
    ctx.beginPath()
    ctx.rect(-max - 50, -39 * k, 2 * max + 100, 78 * k)
    ctx.clip()
  }
  const chars = Array.from(value),
    w = chars.map((v) => width(ctx, font, /\d/.test(v) ? '8' : v))
  let left = w.reduce((a, b) => a + b, 0) * (d.align === 'center' ? -0.5 : d.align === 'right' ? -1 : 0)
  for (const [i, v] of chars.entries()) {
    const x = left + w[i] / 2
    if (rolling && /\d/.test(v) && t < 1 && t > 0) {
      const dt = c.mode === 'odometer' ? t * 10 ** Math.min(4, chars.length - i) : t * 10
      const dy = (dt % 1) * 78 * k
      ctx.fillText(v, x, -dy)
      ctx.fillText(String((+v + (Number(c.from) > Number(c.to) ? 9 : 1)) % 10), x, 78 * k - dy)
    } else ctx.fillText(v, x, 0)
    left += w[i]
  }
  ctx.restore()
  if (c.mode === 'progress') {
    ctx.fillStyle = opacity(g.accent, 0.25)
    ctx.fillRect(b.x, y + 39 * k, b.w, 7 * k)
    ctx.fillStyle = g.accent
    ctx.fillRect(b.x, y + 39 * k, b.w * ratio, 7 * k)
  }
}
export function graphics(
  ctx: Context,
  f: Face,
  l: Layout,
  n: number,
  duration: number,
  point: { x: number; y: number },
  image?: CanvasImageSource
) {
  const d = f.design,
    g = d.graphic,
    k = l.scale,
    b = l.box,
    body = l.body
  const seg = timeline(d, n, duration),
    t = seg ? clamp((seg.n - seg.a.delay) / Math.max(1, seg.length - 1 - seg.a.delay)) : 1
  let alpha = seg?.phase === 'exit' ? 1 - t : seg?.phase === 'entrance' ? t : 1
  if (seg?.phase === 'entrance' && seg.a.id === 11) alpha = Math.min(1, alpha * 7)
  ctx.save()
  ctx.globalAlpha *= alpha
  const medal = g.medals && g.rank > 0 ? ['#ffcf62', '#ccdaeb', '#de996d'][g.rank - 1] : undefined
  const accent = medal ?? g.accent
  if (g.kind === 'callout') {
    const { x, y } = point,
      r = 23 * k
    const px = clamp(x, b.x, b.x + b.w),
      py = clamp(y, b.y, b.y + b.h)
    ctx.strokeStyle = g.accent
    ctx.lineWidth = 4 * k
    ctx.fillStyle = g.accent
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo((x + px) / 2, py)
    ctx.lineTo(x, y)
    ctx.stroke()
    ctx.beginPath()
    if (g.marker === 'rectangle' || g.marker === 'highlight') {
      ctx.rect(x - 2 * r, y - r, r * 4, r * 2)
      if (g.marker === 'highlight') {
        ctx.fillStyle = opacity(g.accent, 0.25)
        ctx.fill()
      }
    } else if (g.marker === 'arrow') {
      const a = Math.atan2(y - py, (x - px) / 2)
      ctx.moveTo(x, y)
      ctx.lineTo(x - r * Math.cos(a - 0.54), y - r * Math.sin(a - 0.54))
      ctx.lineTo(x - r * Math.cos(a + 0.54), y - r * Math.sin(a + 0.54))
      ctx.closePath()
      ctx.fill()
    } else if (g.marker !== 'line') {
      ctx.arc(x, y, g.marker === 'pointer' ? r * 0.46 : r, 0, 2 * Math.PI)
      if (g.marker !== 'circle') ctx.fill()
    }
    ctx.stroke()
    if (g.marker === 'badge')
      caption(ctx, String(g.rank), x, y, r * 1.6, r, g.numberFont, '#0a1523', 'center')
  }
  const auto =
    d.back.auto && g.kind === 'title' && !g.icon && !g.image && !g.subtitle && !g.description && !g.value
  panel(ctx, auto ? l.bounds : b, d.back, k)
  if (g.kind !== 'title' && g.bar) {
    ctx.fillStyle = accent
    if (g.style % 3 === 0) rectangle(ctx, { x: b.x - 9 * k, y: b.y, w: 7 * k, h: b.h }, 3 * k)
    else if (g.style % 3 === 1)
      rectangle(ctx, { x: b.x, y: b.y - 10 * k, w: b.w * (0.25 + 0.06 * g.style), h: 6 * k }, 3 * k)
    else rectangle(ctx, { x: b.x + b.w - 8 * k, y: b.y, w: 8 * k, h: b.h * 0.7 }, 3 * k)
  }
  if (g.kind !== 'title' && g.divider) {
    ctx.fillStyle = opacity(g.secondary, 0.32)
    ctx.fillRect(body.x, body.y + body.h + 4 * k, body.w, 2 * k)
  }
  if (l.badge) {
    const r = l.badge * 0.42,
      x = l.portrait ? b.x + b.w / 2 : body.x - l.badge * 0.54,
      y = l.portrait ? b.y + l.badge / 2 : b.y + b.h / 2
    ctx.save()
    ctx.fillStyle = accent
    const round = g.style % 2 ? r * 0.3 : r
    rectangle(ctx, { x: x - r, y: y - r, w: r * 2, h: r * 2 }, round)
    if (image) {
      ctx.clip()
      ctx.drawImage(image, x - r, y - r, r * 2, r * 2)
      if (g.rank) {
        ctx.fillStyle = '#00000088'
        ctx.fillRect(x - r, y - r, r * 2, r * 2)
      }
    }
    caption(
      ctx,
      g.rank ? String(g.rank) : g.icon,
      x,
      y,
      r * 1.62,
      r * 1.14,
      g.numberFont,
      image ? '#ffffff' : '#0d1930',
      'center',
      800
    )
    ctx.restore()
  }
  const info = [g.previous ? g.previous + ' → ' + g.rank : '', g.subtitle].filter(Boolean).join('    ')
  const align = d.align === 'justify' ? 'left' : d.align
  const x = body.x + body.w * (align === 'center' ? 0.5 : align === 'right' ? 1 : 0)
  caption(ctx, info, x, body.y - k * 26, body.w, 34 * k, g.secondaryFont, accent, align)
  const extra = [g.company, g.location, g.date, g.description].filter(Boolean).join('    ·    ')
  caption(
    ctx,
    extra,
    x,
    body.y + body.h + l.bottom - 23 * k,
    body.w,
    32 * k,
    g.secondaryFont,
    g.secondary,
    align,
    400
  )
  if (g.chart) {
    const { type, values, frames } = g.chart
    const ratio = Math.min(1, n / frames),
      max = Math.max(1, ...values),
      sum = values.reduce((a, b) => a + b, 0)
    const step = body.w / values.length,
      height = 80 * k,
      bottom = body.y + body.h + height + 18 * k
    ctx.save()
    ctx.beginPath()
    ctx.lineWidth = 4 * k
    ctx.strokeStyle = g.accent
    let angle = -Math.PI / 2
    for (const [i, v] of values.entries()) {
      const x = body.x + i * step,
        y = bottom - (v / max) * height * ratio
      ctx.fillStyle = [g.accent, g.secondary, '#ffa454', '#b8a5ff', '#ffd86b'][i % 5]
      if (type === 'bar') ctx.fillRect(x, y, step * 0.82, bottom - y)
      if (type === 'line') {
        if (i === 0) ctx.moveTo(x + step / 2, y)
        else ctx.lineTo(x + step / 2, y)
      }
      if (type === 'pie' && sum > 0) {
        const end = angle + ((Math.PI * 2 * v) / sum) * ratio,
          cx = body.x + body.w / 2,
          cy = bottom - height / 2
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.arc(cx, cy, height / 2, angle, end)
        ctx.closePath()
        ctx.fill()
        angle = end
      }
    }
    if (type === 'line') ctx.stroke()
    ctx.restore()
  }
  if (d.counter) digits(ctx, f, k, body, n + (d.offset ?? 0))
  else
    caption(ctx, g.value + g.unit, x, body.y + body.h + 48 * k, body.w, 63 * k, g.numberFont, accent, align)
  ctx.restore()
}
