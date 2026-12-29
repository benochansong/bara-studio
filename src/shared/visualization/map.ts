import { geography } from './model'
import { z } from 'zod'
import { type Plot, extent, scale } from './plot'
export function parseGeo(input: unknown, property: string) {
  const features = z
    .object({
      type: z.literal('FeatureCollection'),
      features: z
        .array(
          z.object({
            properties: z.record(z.string(), z.unknown()),
            geometry: z.object({
              type: z.enum(['Point', 'LineString', 'Polygon', 'MultiPolygon']),
              coordinates: z.unknown()
            })
          })
        )
        .max(5000)
    })
    .parse(input).features
  return geography.parse(
    features.map(({ properties, geometry: { type, coordinates: q } }) => {
      const id = properties[property]
      if (typeof id !== 'string' && typeof id !== 'number') throw Error('property')
      return {
        key: String(id),
        paths:
          type === 'Point'
            ? [[q]]
            : type === 'LineString'
              ? [q]
              : type === 'MultiPolygon' && Array.isArray(q)
                ? q.flat()
                : q
      }
    })
  )
}
export function drawMap(o: Plot) {
  const { c, cols, names, s, w, p, top, h, fg, t, fmt, text, ctx, color, line, dot } = o
  const g = c.geo ?? [],
    coords = g.flatMap((f) => f.paths.flat())
  const [x0, x1] = extent(
      coords.map((q) => q[0]),
      false
    ),
    [y0, y1] = extent(
      coords.map((q) => q[1]),
      false
    ),
    k = Math.min((w * 0.86) / (x1 - x0), (h * 0.8) / (y1 - y0))
  const X = (x: number) => p + w / 2 + k * (x - (x0 + x1) / 2),
    Y = (y: number) => top + h / 2 - k * (y - (y0 + y1) / 2)
  const [min, max] = extent(cols[0]),
    values = new Map(names.map((name, i) => [name, cols[0][i]]))
  g.forEach(({ key, paths }) => {
    const points = paths.flat(),
      v = values.get(key),
      ratio = v === undefined ? 0 : scale(v, min, max),
      ink =
        v === undefined
          ? '#777D89'
          : c.cutoffs.length
            ? color(c.cutoffs.filter((x) => v >= x).length)
            : color(0)
    const [l, r] = extent(
        points.map((q) => X(q[0])),
        false
      ),
      [a, b] = extent(
        points.map((q) => Y(q[1])),
        false
      ),
      x = (l + r) / 2,
      y = (a + b) / 2
    if (c.mapMode === 'Route') {
      for (const path of paths)
        for (let j = 1; j < path.length; j++) {
          const f = Math.min(1, Math.max(0, t * (path.length - 1) - j + 1))
          const [x0, y0] = path[j - 1],
            [x1, y1] = path[j]
          if (f) line(X(x0), Y(y0), X(x0 + (x1 - x0) * f), Y(y0 + (y1 - y0) * f), ink, 0.005 * s)
        }
      return
    }
    ctx.save()
    ctx.globalAlpha *= Math.min(1, t * 2) * (v === undefined || c.cutoffs.length ? 1 : 0.24 + 0.76 * ratio)
    if (points.length >= 3 && c.mapMode === 'Fill') {
      ctx.beginPath()
      for (const path of paths) {
        path.forEach(([x, y], j) => {
          if (j) ctx.lineTo(X(x), Y(y))
          else ctx.moveTo(X(x), Y(y))
        })
        ctx.closePath()
      }
      ctx.fillStyle = ink
      ctx.fill('evenodd')
      ctx.strokeStyle = fg
      ctx.lineWidth = 0.001 * s
      ctx.stroke()
    } else dot(x, y, s * (c.mapMode === 'Bubble' ? 0.02 + 0.058 * Math.sqrt(ratio) : 0.015) * t, ink)
    ctx.restore()
    if (c.labels)
      text(
        key + '  ' + (v === undefined ? '—' : fmt(v)),
        x + (x < p + w / 2 ? -1 : 1) * s * 0.092,
        y,
        s * 0.028,
        fg,
        x < p + w / 2 ? 'right' : 'left',
        w * 0.22
      )
  })
  text(fmt(min) + '   —   ' + fmt(max), p + w, top + h, s * 0.023, fg, 'right', w * 0.4)
}
