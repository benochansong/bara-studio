import { type Plot, extent, scale, clamp } from './plot'
import { sum, numberValue } from './values'
export function other(o: Plot) {
  const {
    ctx,
    c,
    cols,
    len,
    names,
    s,
    w,
    p,
    top,
    h,
    fg,
    t,
    fmt,
    text,
    rect,
    color,
    step,
    line,
    dot,
    rows,
    a
  } = o
  const [lo, hi] = extent(cols.flat()),
    y = (v: number) => top + h * (1 - scale(v, lo, hi)),
    slot = h / len,
    m = Math.min(s * 0.034, slot * 0.48),
    cx = p + w / 2,
    cy = top + h / 2
  if (c.kind === 'Radar') {
    const point = (j: number, v: number) => {
      const angle = (j / len) * Math.PI * 2 - Math.PI / 2,
        r = Math.min(w, h) * 0.42 * v
      return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r] as const
    }
    names.forEach((v, j) => {
      line(cx, cy, ...point(j, 1))
      text(v, ...point(j, 1.13), s * 0.029, fg, 'center', w * 0.22)
    })
    cols.forEach((values, i) => {
      ctx.beginPath()
      values.forEach((v, j) => {
        const [x, y] = point(j, scale(v ?? 0, lo, hi) * t)
        if (j) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      })
      ctx.closePath()
      ctx.strokeStyle = color(i)
      ctx.fillStyle = color(i) + '44'
      ctx.lineWidth = s * 0.004
      ctx.fill()
      ctx.stroke()
    })
    return
  }
  if (c.kind === 'Scatter' || c.kind === 'Bubble') {
    const numbers = names.map(numberValue),
      [x0, x1] = extent(numbers, false),
      [a, b] = extent(cols[0], false)
    line(p, top, p, top + h)
    line(p, top + h, p + w, top + h)
    for (const v of [x0, x1])
      text(String(v), p + scale(v, x0, x1) * w, top + h + 0.03 * s, 0.022 * s, fg, 'center', w * 0.13)
    for (const v of [a, b]) text(fmt(v), p, top + h * (1 - scale(v, a, b)), 0.022 * s, fg, 'right', p)
    const max = extent(cols[1] ?? [])[1]
    numbers.forEach((v, i) => {
      const n = cols[0][i]
      if (v === undefined || n === undefined) return
      dot(
        p + scale(v, x0, x1) * w,
        top + h * (1 - scale(n, a, b)),
        s * (c.kind === 'Bubble' ? Math.sqrt(Math.max(0, cols[1][i] ?? 0) / max) * 0.065 : 0.011) * step(i),
        color(i) + 'b8'
      )
    })
    return
  }
  const vals = cols[0].map((v) => v ?? 0),
    total = sum(vals)
  let acc = 0
  for (const [i, id] of names.entries()) {
    const v = vals[i],
      z = step(i),
      yy = top + slot * (i + 0.5),
      ink = color(i),
      size = scale(v, lo, hi)
    if (c.kind === 'Treemap') {
      const x = p + (w * acc) / total,
        k = (w * v) / total
      acc += v
      rect(x, top, Math.max(0, k - 3), h * z, ink + '92')
      text(id, x + k * 0.5, cy - s * 0.03, s * 0.034, fg, 'center', k * 0.9)
      text(fmt(v), x + k * 0.5, cy + s * 0.03, s * 0.032, fg, 'center', k * 0.9)
    } else if (c.kind === 'Funnel') {
      const k = w * size * z
      rect(cx - k / 2, yy - slot * 0.43, k, slot * 0.86, ink + '99')
      text(id + '    ' + fmt(v), cx, yy, m, fg, 'center', w)
    } else if (c.kind === 'Slope') {
      const dest = cols[1][i]
      if (dest === undefined) continue
      line(p + w * 0.25, y(v), p + w * (0.25 + 0.5 * z), y(v + (dest - v) * z), ink, 0.005 * s)
      text(id + '  ' + fmt(v), p, y(v), m, fg, 'left', w * 0.24)
      text(fmt(dest), p + w, y(dest), m, fg, 'right', w * 0.23)
    } else if (c.kind === 'Timeline' || c.kind === 'Card') {
      const x = p + w * 0.34
      if (i + 1 < len) line(x, yy, x, yy + slot * z, fg + '55', s * 0.003)
      dot(x, yy, 0.012 * s * z, ink)
      text(id, x - w * 0.04, yy, m, fg, 'right', w * 0.3)
      text(rows[i][c.ys[0]], x + w * 0.04, yy, m, fg, 'left', w * 0.62)
    } else {
      text(id, p, yy, m, fg, 'left', w * 0.24)
      if (c.kind === 'Gantt') {
        const end = cols[1][i] ?? v
        rect(
          p + w * (0.26 + 0.72 * size),
          yy - 0.23 * slot,
          ((0.72 * w * (end - v)) / (hi - lo)) * z,
          0.46 * slot,
          ink,
          0.01 * s
        )
        text(fmt(v) + ' – ' + fmt(end), p + w * 0.26, yy, m * 0.78, fg, 'left', w * 0.7)
      } else if (c.kind === 'Pictogram') {
        for (let j = 0; j < 10; j++)
          dot(
            p + w * (0.3 + 0.055 * j),
            yy,
            Math.min(slot * 0.24, 0.018 * w),
            j < Math.round(10 * clamp(v / (c.reference || 100)) * z) ? ink : fg + '28'
          )
        text(fmt(v), p + w, yy, m, fg, 'right', w * 0.17)
      } else if (c.kind === 'Heatmap') {
        const k = (w * 0.73) / cols.length
        cols.forEach((col, j) => {
          const x = p + w * 0.26 + j * k,
            n = col[i]
          if (n === undefined) return
          ctx.save()
          ctx.globalAlpha *= z * (0.1 + 0.8 * scale(n, lo, hi))
          rect(x, yy - slot * 0.45, k * 0.96, slot * 0.9, a)
          ctx.restore()
          text(fmt(n), x + k * 0.48, yy, m * 0.8, fg, 'center', 0.95 * k)
        })
      }
    }
  }
}
