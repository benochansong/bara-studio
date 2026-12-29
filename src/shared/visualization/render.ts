import type { GraphicDocument } from '../graphics/model'
import type { ChartDocument as C } from './model'
import { plot } from './plot'
import { trend } from './trend'
import { radial, distribution } from './radial'
import { horizontal, vertical } from './bars'
import { other } from './other'
import { drawMap } from './map'
import { series } from './validation'
export function drawChart(
  ctx: CanvasRenderingContext2D,
  d: GraphicDocument,
  c: C,
  n: number,
  W: number,
  H: number
) {
  const v = d.visualization!
  if (!v.data.rows.length) return
  const o = plot(ctx, c, v.data, d.brand, v.ko, n, d.originalDuration ?? d.endFrame - d.startFrame, W, H)
  if (!o.len) return
  if (c.legend && series(c.kind)) {
    const slot = (o.w * 0.48) / c.ys.length
    c.ys.forEach((j, i) =>
      o.text(
        '● ' + o.d.columns[j].name,
        o.p + o.w * 0.52 + slot * i,
        H * 0.198,
        0.025 * o.s,
        o.color(i),
        'left',
        slot * 0.94
      )
    )
  }
  switch (c.kind) {
    case 'Bar':
    case 'Grouped':
    case 'Stacked':
    case 'Percent':
    case 'Waterfall':
      return vertical(o)
    case 'Horizontal':
    case 'Lollipop':
    case 'Race':
    case 'Bullet':
    case 'Range':
      return horizontal(o)
    case 'Line':
    case 'MultiLine':
    case 'Area':
    case 'StackedArea':
    case 'Candle':
    case 'OHLC':
      return trend(o)
    case 'Donut':
    case 'Pie':
    case 'Gauge':
    case 'Counter':
      return radial(o)
    case 'Histogram':
    case 'Box':
      return distribution(o)
    case 'Map':
      return drawMap(o)
    default:
      return other(o)
  }
}
