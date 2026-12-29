import { parseFragment } from 'parse5'
import type { SvgPart } from '../../shared/graphics/files'
import type { Knot } from '../../shared/graphics/model'
// Only numeric geometry is reconstructed. Imported markup never enters a browser, image decoder or project.
export function extractPaths(input: string) {
  if (input.length > 256000) throw Error('limit')
  const svg = parseFragment(input).childNodes.find((v) => v.nodeName === 'svg')
  if (!svg || !('attrs' in svg)) throw Error('svg')
  const view = (svg.attrs.find((a) => a.name === 'viewBox')?.value ?? '0 0 24 24')
    .trim()
    .split(/[,\s]+/)
    .map(Number)
  const [x, y, w, h] = view
  if (view.length !== 4 || !view.every(Number.isFinite) || w <= 0 || h <= 0) throw Error('size')
  const paths: SvgPart[] = []
  for (const node of svg.childNodes) {
    if (
      !('attrs' in node) ||
      !['path', 'polyline', 'polygon', 'line', 'rect'].includes(node.nodeName) ||
      paths.length >= 64
    )
      continue
    const attr = Object.fromEntries(node.attrs.map((a) => [a.name, a.value]))
    if (attr.transform) continue
    const tokens =
      (attr.d ?? attr.points ?? '').match(/[A-Za-z]|[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:[eE][-+]?\d+)?/g) ?? []
    if (tokens.length > 4096) continue
    const knots: Knot[] = [],
      read = () => ({ x: (Number(tokens.shift()) - x) / w, y: (Number(tokens.shift()) - y) / h })
    let closed = node.nodeName === 'polygon' || node.nodeName === 'rect',
      valid = true
    if (node.nodeName === 'rect') {
      const u = +(attr.x ?? 0),
        v = +(attr.y ?? 0),
        a = +attr.width,
        b = +attr.height
      tokens.splice(0, tokens.length, ...[u, v, u + a, v, u + a, v + b, u, v + b].map(String))
    }
    if (node.nodeName === 'line') tokens.splice(0, tokens.length, attr.x1, attr.y1, attr.x2, attr.y2)
    while (tokens.length && valid) {
      const key = tokens[0]!
      if (key === 'Z' || key === 'z') {
        closed = true
        tokens.shift()
      } else if (key === 'C' && knots.length) {
        tokens.shift()
        knots.at(-1)!.out = read()
        const p = read()
        knots.push({ ...read(), in: p })
      } else if (key === 'L' || (key === 'M' && !knots.length) || Number.isFinite(+key)) {
        if (key === 'L' || key === 'M') tokens.shift()
        knots.push(read())
      } else valid = false
    }
    if (
      !valid ||
      knots.length < 2 ||
      knots.length > 512 ||
      knots.some((k) => [k, k.in, k.out].some((p) => p && !(Math.abs(p.x) <= 5 && Math.abs(p.y) <= 5)))
    )
      continue
    const ink = attr.stroke ?? attr.fill
    paths.push({
      points: knots,
      closed,
      color: /^#[0-9a-f]{6}$/i.test(ink) ? ink : '#37d8be',
      outline: !closed || attr.fill === 'none'
    })
  }
  if (!paths.length) throw Error('unsupported')
  return paths
}
