import { type Plot, extent, scale, ticks } from './plot'
import { calculate } from './values'
export function sample(v: (number | undefined)[], pixels: number) {
  const out: number[] = [],
    stride = Math.max(1, Math.ceil(v.length / pixels))
  for (let i = 0; i < v.length; i += stride) {
    let lo = i,
      hi = i,
      gap = -1
    for (let k = i; k < Math.min(i + stride, v.length); k++) {
      if (v[k] === undefined) gap = k
      else {
        if (v[k]! < (v[lo] ?? Infinity)) lo = k
        if (v[k]! > (v[hi] ?? -Infinity)) hi = k
      }
    }
    out.push(
      ...new Set(
        [i, lo, hi, gap, Math.min(v.length - 1, i + stride - 1)].filter((k) => k >= 0).sort((a, b) => a - b)
      )
    )
  }
  return out
}
export function trend(o: Plot) {
  const { c, cols, s, w, p, top, h, fg, fmt, text, rect, color, line, dot, names, xs, len, t, ctx } = o
  const financial = c.kind === 'Candle' || c.kind === 'OHLC',
    area = c.kind.includes('Area'),
    stack = c.kind === 'StackedArea',
    volume = financial && cols.length > 4
  const moving = financial ? calculate(cols[3], { op: 'Moving', field: 3, base: 0, period: c.period }) : []
  let series = financial ? [moving] : c.kind === 'Line' || c.kind === 'Area' ? [cols[0]] : cols
  const running = new Array(len).fill(0) as number[]
  if (stack)
    series = series.map((col) => col.map((x, i) => (x === undefined ? undefined : (running[i] += x))))
  const [min, max] = extent([...(financial ? cols.slice(0, 4) : series).flat(), c.reference], area),
    [start, end] = extent(xs, false)
  const left = p + w * 0.13,
    width = w * 0.845,
    ph = volume ? h * 0.79 : h,
    slot = width / len
  const X = (i: number) =>
      left + (financial ? slot / 2 : 0) + (financial ? width - slot : width) * scale(xs[i], start, end),
    Y = (v: number) => top + ph * (1 - scale(v, min, max)),
    right = left + width * t
  if (c.grid)
    for (const v of ticks(min, max, c.ticks)) {
      line(left, Y(v), left + width, Y(v))
      text(fmt(v), left - w * 0.01, Y(v), 0.023 * s, fg + 'b9', 'right', w * 0.115)
    }
  if (c.reference !== undefined) line(left, Y(c.reference), left + width, Y(c.reference), o.a, 0.003 * s)
  let prev = -Infinity
  for (let i = 0; i < len; i++)
    if (
      (X(i) - prev > width / (o.tall ? 4 : 7) && X(i) < left + width * 0.9) ||
      (i === len - 1 && X(i) - prev > width * 0.08)
    ) {
      text(names[i], X(i), top + h + 0.034 * s, 0.023 * s, fg + 'cf', 'center', width * 0.15)
      prev = X(i)
    }
  if (financial) {
    const vol = volume ? extent(cols[4])[1] : 1
    let current = 0
    for (let i = 0; i < len; i++) {
      const x = X(i)
      if (x > right) break
      current = i
      const [open, hi, lo, close] = cols.map((col) => col[i]!),
        up = close >= open,
        ink = up !== c.western ? '#FF7179' : c.western ? '#37DCAC' : '#539FFF'
      line(x, Y(hi), x, Y(lo), ink, Math.max(1, s * 0.002))
      if (c.kind === 'OHLC') {
        line(x - slot * 0.35, Y(open), x, Y(open), ink, s * 0.003)
        line(x, Y(close), x + slot * 0.35, Y(close), ink, s * 0.003)
      } else
        rect(
          x - slot * 0.32,
          Y(Math.max(open, close)),
          slot * 0.64,
          Math.max(1, Math.abs(Y(open) - Y(close))),
          ink
        )
      if (volume && cols[4][i] !== undefined)
        rect(x - slot * 0.32, top + h, slot * 0.64, (-h * 0.165 * cols[4][i]!) / vol, ink + 'ae')
    }
    const close = cols[3][current]!,
      first = cols[3][0]!
    text(
      (close >= first ? '↑ ' : '↓ ') +
        fmt(close) +
        (first
          ? '    ' +
            (((close - first) / first) * 100).toFixed(2) +
            '%   ·   ' +
            ((close / first) * 100).toFixed(1)
          : ''),
      p + w,
      top - s * 0.063,
      s * 0.03,
      fg,
      'right',
      w * 0.51
    )
  }
  ctx.save()
  ctx.beginPath()
  ctx.rect(left - s * 0.012, top - 0.05 * s, width * t + 0.012 * s, ph + s * 0.1)
  ctx.clip()
  for (let j = series.length - 1; j >= 0; j--) {
    const col = series[j],
      ink = color(j),
      ids = sample(col, width),
      base = stack && j > 0 ? series[j - 1] : undefined
    let last = -1
    for (const i of ids) {
      if (col[i] === undefined) {
        last = -1
        continue
      }
      const x = X(i),
        y = Y(col[i]!)
      if (last >= 0) {
        const x0 = X(last),
          y0 = Y(col[last]!)
        if (area) {
          ctx.beginPath()
          ctx.moveTo(x0, Y(base?.[last] ?? 0))
          ctx.lineTo(x0, y0)
          ctx.lineTo(x, y)
          ctx.lineTo(x, Y(base?.[i] ?? 0))
          ctx.closePath()
          const gradient = ctx.createLinearGradient(0, top, 0, top + ph)
          gradient.addColorStop(0, ink + '9c')
          gradient.addColorStop(1, ink + '16')
          ctx.fillStyle = c.gradient ? gradient : ink + '50'
          ctx.fill()
        }
        if (c.forecast !== undefined && i >= c.forecast) ctx.setLineDash([s * 0.012, s * 0.01])
        line(x0, y0, x, y, ink, financial ? 0.003 * s : 0.005 * s)
        ctx.setLineDash([])
        if (right >= x0 && right < x && x > x0) dot(right, y0 + scale(right, x0, x) * (y - y0), 0.01 * s, ink)
      }
      if (!financial && len <= 50) dot(x, y, s * 0.007, ink)
      last = i
    }
  }
  ctx.restore()
  if (!financial && c.labels)
    series.forEach((col) => {
      let i = col.length - 1
      while (i >= 0 && (col[i] === undefined || X(i) > right + 1e-6)) i--
      if (i >= 0) {
        ctx.save()
        ctx.shadowBlur = 5
        ctx.shadowColor = '#000000'
        text(
          fmt(col[i]!),
          X(i),
          Y(col[i]!) - 0.032 * s,
          s * 0.029,
          fg,
          i >= len / 2 ? 'right' : 'left',
          w * 0.27
        )
        ctx.restore()
      }
    })
}
