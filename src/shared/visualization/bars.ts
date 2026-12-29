import { type Plot, scale, ticks, extent } from './plot'
import { raceFrame } from './race'
import { sum } from './values'
export function horizontal(o: Plot) {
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
    tall,
    t,
    race,
    fmt,
    text,
    rect,
    color,
    step,
    line,
    a,
    dot
  } = o
  const motion = race && raceFrame(race, c, t)
  const items =
    motion?.items ??
    names.map((id, i) => ({
      id,
      value: cols[0][i] === undefined ? NaN : cols[0][i]! * step(i),
      pos: i,
      rank: i + 1,
      previousRank: undefined,
      color: i,
      alpha: 1
    }))
  const [min, max] = motion ? [motion.min, motion.max || 1] : extent(cols.flat()),
    height = h / (motion ? c.top : len)
  const left = p + w * (tall ? 0.34 : 0.27),
    width = w * (tall ? 0.4 : 0.51),
    x = (v: number) => left + scale(v, min, max) * width
  if (motion) text(motion.time, p + w, top - 0.068 * o.H, 0.052 * s, a, 'right', w * 0.43, 800)
  if (c.grid)
    for (const v of ticks(min, max, tall ? 3 : c.ticks)) {
      line(x(v), top, x(v), top + h)
      text(fmt(v), x(v), top + h + 0.028 * s, 0.019 * s, fg + 'b8', 'center', width / (tall ? 3 : c.ticks))
    }
  const size = Math.min(s * (tall ? 0.038 : 0.034), height * 0.52)
  for (const { id, rank, pos, alpha, value, previousRank, color: i } of items) {
    const y = top + (pos + 0.5) * height,
      ink = color(i)
    ctx.save()
    ctx.globalAlpha *= alpha
    const delta = previousRank === undefined ? '' : previousRank > rank ? '↑' : previousRank < rank ? '↓' : ''
    text(
      String(rank).padStart(2, '0') + delta,
      p,
      y,
      size * 0.84,
      motion && rank === 1 ? a : fg + 'b0',
      'left',
      w * 0.066
    )
    text(id, p + w * 0.073, y, size, fg, 'left', left - p - w * 0.09)
    rect(left, y - height * 0.29, width, height * 0.58, fg + '0e', s * 0.008)
    if (Number.isFinite(value)) {
      const v = c.kind === 'Range' ? cols[0][i]! : value,
        end = c.kind === 'Range' ? v + (cols[1][i]! - v) * step(i) : value,
        base = c.kind === 'Range' ? v : 0
      if (c.kind === 'Lollipop') {
        line(x(0), y, x(end), y, ink, 0.006 * s)
        dot(x(end), y, Math.min(height * 0.25, s * 0.018), ink)
      } else
        rect(
          x(base),
          y - height * 0.29,
          x(end) - x(base),
          height * 0.58,
          ink,
          (o.b.radius * s) / 1080,
          c.gradient
        )
      if (c.kind === 'Bullet' && cols[1][i] !== undefined)
        line(x(cols[1][i]!), y - height * 0.4, x(cols[1][i]!), y + height * 0.4, fg, 0.005 * s)
      if (c.labels)
        text(
          (c.kind === 'Range' ? fmt(v) + ' – ' : '') + fmt(end),
          p + w,
          y,
          size,
          fg,
          'right',
          p + w - left - width - 0.012 * s,
          730,
          o.b.numberFont
        )
    } else text('—', p + w, y, size, fg, 'right')
    ctx.restore()
  }
}
export function vertical(o: Plot) {
  const { c, len, cols, s, w, p, top, h, fg, fmt, text, rect, color, step, line, names } = o
  const stacked = ['Stacked', 'Percent'].includes(c.kind),
    percent = c.kind === 'Percent',
    group = c.kind === 'Grouped',
    water = c.kind === 'Waterfall'
  let total = 0
  const values = names.map((_, i) => {
    let pos = 0,
      neg = 0
    const nums = cols.map((col) => col[i])
    return (group || stacked ? nums : nums.slice(0, 1)).map((v) => {
      if (v === undefined) return
      const n = percent ? (v / sum(nums.map((x) => x ?? 0))) * 100 : v
      const start = water ? total : stacked ? (n >= 0 ? pos : neg) : 0
      if (n >= 0) pos += n
      else neg += n
      if (water) total += n
      return { start, end: start + n, n }
    })
  })
  const [min, max] = extent(values.flatMap((a) => a.flatMap((x) => [x?.start, x?.end])))
  const left = p + w * 0.116,
    width = w * 0.88,
    slot = width / len,
    y = (x: number) => top + h * (1 - scale(x, min, max)),
    label = (n: number) => (percent ? Math.round(n) + '%' : fmt(n))
  if (c.grid)
    for (const tick of ticks(min, max, c.ticks)) {
      line(left, y(tick), left + width, y(tick))
      text(label(tick), left - w * 0.014, y(tick), 0.022 * s, fg + 'cd', 'right', w * 0.1)
    }
  line(left, y(0), left + width, y(0), fg + '88')
  values.forEach((vs, i) => {
    const bw = (slot * 0.72) / (group ? vs.length : 1),
      cx = left + (i + 0.5) * slot
    vs.forEach((v, j) => {
      if (!v) return
      const f = step(i),
        x = cx - slot * 0.36 + (group ? j * bw : 0),
        start = y(stacked ? v.start * f : v.start),
        end = y(stacked ? v.end * f : v.start + v.n * f)
      rect(
        x,
        end,
        bw * 0.98,
        start - end,
        water && v.n < 0 ? '#F57682' : color(group || stacked ? j : i),
        stacked ? 0 : 0.009 * s,
        c.gradient
      )
      if (c.labels && (!stacked || Math.abs(start - end) > 0.04 * s))
        text(
          label(v.n * f),
          x + bw / 2,
          stacked ? (start + end) / 2 : end + (v.n < 0 ? 1 : -1) * 0.025 * s,
          0.026 * s,
          stacked ? '#111927' : fg,
          'center',
          bw * 1.19
        )
    })
    text(names[i], cx, top + h + 0.038 * s, 0.029 * s, fg, 'center', slot * 0.96)
  })
}
