import type { BrandGraphicProfile as Brand } from '../graphics/model'
import type { ChartDocument as C, VisualizationDataset as D } from './model'
import { dateValue, numberValue, format } from './values'
import { prepareRace } from './race'
export const clamp = (x: number) => Math.max(0, Math.min(1, x))
export const scale = (v: number, a: number, b: number) => (a === b ? 0.5 : (v - a) / (b - a))
export const ticks = (a: number, b: number, n: number) =>
  Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1))
export function progress(c: C, n: number, duration: number, index = 0, count = 1) {
  const start = c.start + c.delay,
    end = Math.min(duration - 1, c.span ? start + c.span - 1 : duration - 1)
  if (n >= end) return 1
  if (n < start) return 0
  if (c.keys.length) {
    const k = [...c.keys].sort(([a], [b]) => a - b),
      i = k.findIndex(([f]) => f >= n)
    if (i < 0) return k.at(-1)![1]
    if (!i) return k[0][1]
    return k[i - 1][1] + scale(n, k[i - 1][0], k[i][0]) * (k[i][1] - k[i - 1][1])
  }
  const stagger = Math.min(c.stagger, ((end - start) * 0.8) / Math.max(1, count - 1))
  const t = clamp((n - start - index * stagger) / (end - start - (count - 1) * stagger))
  return c.easing === 'Smooth'
    ? t * t * (3 - 2 * t)
    : c.easing === 'Out'
      ? 1 - (1 - t) ** 3
      : c.easing === 'Step'
        ? Math.floor(t * count) / count
        : t
}
function prepare(c: C, d: D) {
  const source = c.sort
    ? [...d.rows].sort(
        (a, b) =>
          ((numberValue(a[c.ys[0]]) ?? -Infinity) - (numberValue(b[c.ys[0]]) ?? -Infinity)) *
          (c.direction === 'Ascending' ? 1 : -1)
      )
    : d.rows
  const rows = source.slice(c.offset, c.limit ? c.offset + c.limit : undefined)
  const names = rows.map((r) => r[c.x]),
    xs = names.map((k, i) => (c.calendar ? (numberValue(k) ?? dateValue(k) ?? i) : i))
  const cols = c.ys.map((j) => rows.map((r) => numberValue(r[j])))
  const race = c.kind === 'Race' && rows.length ? prepareRace({ ...d, rows }, c) : undefined
  return { rows, names, xs, cols, race }
}
const cached = new WeakMap<C, { d: D; r: ReturnType<typeof prepare> }>()
export function plot(
  ctx: CanvasRenderingContext2D,
  c: C,
  d: D,
  b: Brand,
  ko: boolean,
  n: number,
  duration: number,
  W: number,
  H: number
) {
  let hit = cached.get(c)
  if (hit?.d !== d) {
    hit = { d, r: prepare(c, d) }
    cached.set(c, hit)
  }
  const { rows, names, xs, cols, race } = hit.r
  const tall = W < H,
    s = Math.min(W, H),
    p = c.padding * W,
    t = progress(c, n, duration),
    a = b.accent,
    fg = b.text,
    palette = c.palette.length
      ? c.palette
      : [
          a,
          b.secondary === fg ? '#6CA3FF' : b.secondary,
          '#FFA95E',
          '#C398FF',
          '#FF7D97',
          '#3BC9EA',
          '#FCD34D',
          '#A3E56C',
          '#CB77D1',
          '#769BFF'
        ],
    color = (i: number) => palette[i % palette.length],
    u = c.unit || d.columns[c.ys[0]]?.unit || d.sources[0].unit,
    fmt = (v: number) => format(v, c, ko, u),
    text = (
      value: string,
      x: number,
      y: number,
      size: number,
      ink = fg,
      align: CanvasTextAlign = 'left',
      max = W - 2 * p,
      weight = 600,
      font = b.font
    ) => {
      if (!value || max <= 0 || size <= 0) return
      ctx.fillStyle = ink
      ctx.textAlign = align
      ctx.textBaseline = 'middle'
      ctx.font = weight + ' ' + Math.max(1, size) + 'px "' + font + '", "Malgun Gothic", sans-serif'
      ctx.fillText(value, x, y, max)
    },
    rect = (x: number, y: number, w: number, h: number, ink: string, r = 0, gradient = false) => {
      if (w < 0) {
        x += w
        w = -w
      }
      if (h < 0) {
        y += h
        h = -h
      }
      if (!w || !h) return
      if (gradient) {
        const g = ctx.createLinearGradient(x, y, x + w, y + h)
        g.addColorStop(0, ink)
        g.addColorStop(1, ink + 'ad')
        ctx.fillStyle = g
      } else ctx.fillStyle = ink
      if (!r) ctx.fillRect(x, y, w, h)
      else {
        ctx.beginPath()
        ctx.roundRect(x, y, w, h, Math.min(w / 2, h / 2, r))
        ctx.fill()
      }
    },
    line = (x: number, y: number, x2: number, y2: number, ink = fg + '30', width = 0.0016 * s) => {
      ctx.strokeStyle = ink
      ctx.lineWidth = width
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x2, y2)
      ctx.stroke()
    },
    dot = (x: number, y: number, r: number, ink: string) => {
      ctx.fillStyle = ink
      ctx.beginPath()
      ctx.arc(x, y, Math.max(0, r), 0, 2 * Math.PI)
      ctx.fill()
    }
  const top = H * (tall ? 0.238 : 0.265),
    h = H * (tall ? 0.51 : 0.54),
    w = W - 2 * p
  ctx.beginPath()
  ctx.rect(0, 0, W, H)
  ctx.clip()
  if (!c.transparent) rect(0, 0, W, H, b.background, (b.radius * s) / 1080)
  const sample = d.sources.some((x) => x.status === 'Sample')
  const origin = d.sources
    .map((x) => [x.publisher || x.datasetName, x.period, x.method].filter(Boolean).join(' · '))
    .join('  /  ')
  const tag = sample
    ? ko
      ? '가상 데이터   /   기능 검증용'
      : 'SAMPLE DATA   /   TEST ONLY'
    : d.sources.some((x) => x.status !== 'Verified')
      ? ko
        ? '출처 검토 필요'
        : 'SOURCE REVIEW'
      : ko
        ? '자료'
        : 'SOURCE'
  rect(p, H * 0.063, s * 0.011, H * 0.09, a)
  text(c.title, p + s * 0.031, H * 0.109, Math.min(s * 0.059, H * 0.066), fg, 'left', w - s * 0.04, 800)
  text(
    [
      c.subtitle || c.caption,
      c.forecast !== undefined ? (ko ? '점선은 예측치' : 'Dashed line = forecast') : ''
    ]
      .filter(Boolean)
      .join(' · '),
    p,
    H * 0.198,
    Math.min(s * 0.031, H * 0.034),
    fg + 'c8',
    'left',
    w *
      ([
        'Candle',
        'OHLC',
        'MultiLine',
        'Grouped',
        'Race',
        'Percent',
        'Stacked',
        'StackedArea',
        'Radar',
        'Heatmap'
      ].includes(c.kind) || c.note.length > 0
        ? 0.45
        : 1)
  )
  if (c.note) text(c.note, W - p, H * 0.198, s * 0.028, a, 'right', w * 0.38)
  if (c.source !== 'End' || t >= 0.9 || sample) {
    const y = H * (tall ? 0.832 : 0.907)
    line(p, y - s * 0.045, W - p, y - s * 0.045)
    text(
      tag,
      c.source === 'Right' ? W - p - w * (tall ? 0.47 : 0.25) : p,
      y,
      s * 0.025,
      sample ? '#F5AF49' : a,
      'left',
      w * (tall ? 0.48 : 0.28),
      750
    )
    text(
      origin,
      c.source === 'Right' ? p : W - p,
      y,
      s * 0.024,
      fg + 'da',
      c.source === 'Right' ? 'left' : 'right',
      w * (tall ? 0.51 : 0.7),
      500
    )
  }
  const len = rows.length
  return {
    ctx,
    c,
    d,
    b,
    ko,
    n,
    duration,
    W,
    H,
    tall,
    s,
    p,
    t,
    a,
    fg,
    color,
    fmt,
    text,
    rect,
    line,
    dot,
    top,
    h,
    w,
    len,
    rows,
    names,
    xs,
    cols,
    race,
    step: (i: number) => progress(c, n, duration, i, len)
  }
}
export type Plot = ReturnType<typeof plot>
export function extent(vals: Iterable<number | undefined>, zero = true) {
  let min = zero ? 0 : Infinity,
    max = zero ? 0 : -Infinity
  for (const v of vals)
    if (v !== undefined && Number.isFinite(v)) {
      min = Math.min(min, v)
      max = Math.max(max, v)
    }
  if (!Number.isFinite(min)) return [0, 1]
  return [min, max === min ? max + 1 : max]
}
