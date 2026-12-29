import { linear, paths } from '../../shared/graphics/vector'
import type { Doc, L } from '../../shared/thumbnail/model'
export function vectorSource(d: Doc, l: L) {
  if ((l.type !== 'icon' && l.type !== 'shape') || l.pattern === 'Technician') return
  const W = d.width,
    H = d.height,
    w = l.w * W,
    h = l.h * H
  const line = linear(l.shape) || l.type === 'icon' || l.outline
  const stroke = l.strokeWidth || line ? l.stroke : 'none'
  const shape = paths(l, w, h, l.radius)
    .map((points) => (points.length ? 'M' + points.map((p) => p.x * w + ' ' + p.y * h).join(' L') : ''))
    .join(' ')
  const transform =
    'translate(' +
    l.x * W +
    ' ' +
    l.y * H +
    ') rotate(' +
    l.rotation +
    ') scale(' +
    l.scale +
    ') translate(' +
    -l.anchor.x * w +
    ' ' +
    -l.anchor.y * h +
    ')'
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    W +
    '" height="' +
    H +
    '" viewBox="0 0 ' +
    W +
    ' ' +
    H +
    '"><path d="' +
    shape +
    '" transform="' +
    transform +
    '" stroke="' +
    stroke +
    '" stroke-width="' +
    (l.strokeWidth || 6) +
    '" stroke-linejoin="' +
    l.join +
    '" stroke-linecap="' +
    l.cap +
    '" fill="' +
    (line ? 'none' : l.fill) +
    '" opacity="' +
    l.opacity +
    '"/></svg>'
  )
}
