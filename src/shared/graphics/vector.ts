import { flatten, pathAt } from './animation'
import { clamp, type Layer, type Point } from './model'
export const icons = [
  'Business',
  'Economy',
  'Finance',
  'Technology',
  'AI',
  'Computer',
  'Network',
  'Industrial',
  'Construction',
  'Electrical',
  'Mechanical',
  'Safety',
  'Education',
  'Career',
  'Qualification',
  'Environment',
  'Transportation',
  'Science',
  'People',
  'General'
] as const
// Original BARA linear symbols. Coordinates occupy the same 10 × 10 design grid.
const glyphs = [
  '1 3 9 3 9 9 1 9 1 3|3 3 3 1 7 1 7 3|1 5 9 5|5 5 5 6',
  '1 9 1 1|1 9 9 9|2 7 5 4 6 5 9 2|6 2 9 2 9 5',
  '1 4 5 1 9 4 1 4|2 5 2 8|5 5 5 8|8 5 8 8|1 9 9 9',
  '2 2 8 2 8 8 2 8 2 2|4 4 6 4 6 6 4 6 4 4|1 4 2 4|1 6 2 6|4 1 4 2|6 1 6 2|9 4 8 4|9 6 8 6|4 8 4 9|6 8 6 9',
  '5 0 6 4 10 5 6 6 5 10 4 6 0 5 4 4 5 0|8 0 8 2|7 1 9 1',
  '1 1 9 1 9 7 1 7 1 1|5 7 5 9|3 9 7 9',
  '4 1 6 1 6 3 4 3 4 1|5 3 5 5|2 7 2 5 8 5 8 7|1 7 3 7 3 9 1 9 1 7|7 7 9 7 9 9 7 9 7 7',
  '1 9 1 4 4 2 4 5 7 3 7 1 9 1 9 9 1 9|3 7 4 7|6 7 7 7',
  '1 2 9 2 9 3 1 3 1 2|3 1 3 9|5 2 5 9|2 9 6 9|8 3 8 6 7 6',
  '6 0 1 6 5 6 4 10 9 4 5 4 6 0',
  '3 1 7 1 9 5 7 9 3 9 1 5 3 1|4 4 6 4 6 6 4 6 4 4',
  '1 7 1 6 2 4 4 3 4 2 6 2 6 3 8 4 9 6 9 7|0 7 10 7 10 8 0 8 0 7|4 3 4 5|6 3 6 5',
  '0 3 5 1 10 3 5 5 0 3|2 4 2 7 5 9 8 7 8 4',
  '5 1 7 2 7 4 5 5 3 4 3 2 5 1|1 9 2 7 4 6 5 8 6 6 8 7 9 9',
  '2 1 8 1 8 9 2 9 2 1|3 5 5 7 7 3',
  '1 9 6 4|3 7 2 4 4 2 9 1 8 6 6 8 3 7',
  '1 7 1 2 6 2 6 4 8 4 9 6 9 7 1 7|2 7 2 9 4 9 4 7|6 7 6 9 8 9 8 7',
  '3 1 7 1|4 1 4 4 1 9 9 9 6 4 6 1|3 6 7 6',
  '4 1 6 1 7 3 5 5 3 3 4 1|1 9 2 7 5 6 8 7 9 9',
  '1 5 4 8 9 2'
]
const parse = (s: string) =>
  s.split('|').map((line) => {
    const a = line.split(' ').map(Number)
    return Array.from({ length: a.length / 2 }, (_, i) => ({ x: a[i * 2] / 10, y: a[i * 2 + 1] / 10 }))
  })
const symbols = glyphs.map(parse)
const cache = new Map<string, Point[][]>()
export function paths(v: Layer, w: number, h: number, r: number): Point[][] {
  if (v.type === 'icon') return symbols[v.icon]
  if (v.shape === 'Custom Path') return [flatten(v.points, v.closed)]
  const key = [v.shape, w, h, r].join(':')
  const hit = cache.get(key)
  if (hit) return hit
  const arc = (x: number, y: number, rx: number, ry: number, from: number, to: number, count = 80) =>
    Array.from({ length: count + 1 }, (_, i) => {
      const t = ((from + ((to - from) * i) / count) * Math.PI) / 180
      return { x: x + rx * Math.cos(t), y: y + ry * Math.sin(t) }
    })
  const circle = (s = 1) =>
    arc(0.5, 0.5, (s * Math.min(w, h)) / w / 2, (s * Math.min(w, h)) / h / 2, -90, 270)
  function make() {
    switch (v.shape) {
      case 'Circle':
      case 'Ring':
        return [circle()]
      case 'Ellipse':
        return [arc(0.5, 0.5, 0.5, 0.5, 0, 360)]
      case 'Arc':
        return [arc(0.5, 0.5, 0.5, 0.5, 135, 405)]
      case 'Pie':
        return [[{ x: 0.5, y: 0.5 }, ...arc(0.5, 0.5, 0.5, 0.5, -90, 160), { x: 0.5, y: 0.5 }]]
      case 'Star':
        return [
          arc(0.5, 0.5, 0.5, 0.5, -90, 270, 10).map((p, i) =>
            i % 2 ? { x: 0.25 + p.x * 0.5, y: 0.25 + p.y * 0.5 } : p
          )
        ]
      case 'Polygon':
        return [arc(0.5, 0.5, 0.5, 0.5, 0, 360, 6)]
      case 'Triangle':
        return parse('5 0 10 10 0 10 5 0')
      case 'Diamond':
        return parse('5 0 10 5 5 10 0 5 5 0')
      case 'Line':
      case 'Dotted Line':
      case 'Dashed Line':
      case 'Divider':
        return parse('0 5 10 5')
      case 'Arrow':
      case 'Double Arrow':
        return parse('0 5 10 5|8 2 10 5 8 8' + (v.shape === 'Double Arrow' ? '|2 2 0 5 2 8' : ''))
      case 'Speech Bubble':
        return parse('0 0 10 0 10 8 4 8 2 10 2 8 0 8 0 0')
      case 'Bracket':
        return parse('2 0 0 0 0 10 2 10|8 0 10 0 10 10 8 10')
      case 'Corner Marker':
        return parse('0 3 0 0 3 0|7 10 10 10 10 7')
      case 'Target Marker':
        return [circle(0.7), ...parse('0 5 3 5|7 5 10 5|5 0 5 3|5 7 5 10')]
      case 'Focus Box':
        return parse('2 0 0 0 0 2|8 0 10 0 10 2|10 8 10 10 8 10|0 8 0 10 2 10')
      case 'Ribbon':
        return parse('0 0 10 0 9 5 10 10 0 10 1 5 0 0')
      case 'Badge':
        return parse('0 0 10 0 10 7 5 10 0 7 0 0')
      case 'Banner':
        return parse('1 0 10 0 9 10 0 10 1 0')
      case 'Label':
        return parse('0 0 8 0 10 5 8 10 0 10 0 0')
      case 'Pointer':
        return parse('0 0 10 5 5 6 3 10 0 0')
      case 'Connector':
        return parse('0 0 5 0 5 10 10 10')
      case 'Callout Line':
        return parse('0 10 3 0 10 0')
      case 'Rounded Rectangle':
      case 'Highlight Box':
      case 'Progress Bar': {
        const a = clamp(r / w, 0, 0.5),
          b = clamp(r / h, 0, 0.5)
        const points = [
          [a, b, 180],
          [1 - a, b, 270],
          [1 - a, 1 - b, 0],
          [a, 1 - b, 90]
        ].flatMap(([x, y, t]) => arc(x, y, a, b, t, t + 90, 12))
        return [[...points, points[0]]]
      }
      default:
        return parse('0 0 10 0 10 10 0 10 0 0')
    }
  }
  const result = make()
  if (cache.size >= 512) cache.delete(cache.keys().next().value!)
  cache.set(key, result)
  return result
}
export const linear = (s: Layer['shape']) =>
  [
    'Ring',
    'Arc',
    'Bracket',
    'Corner Marker',
    'Target Marker',
    'Focus Box',
    'Divider',
    'Connector',
    'Highlight Box'
  ].includes(s) || /Line|Arrow/.test(s)
export function trace(ctx: CanvasRenderingContext2D, paths: Point[][], t = 1) {
  ctx.beginPath()
  for (const list of paths) {
    if (!list.length) continue
    ctx.moveTo(list[0].x, list[0].y)
    const end = t < 1 ? pathAt(list, t) : undefined
    for (let i = 1; i < (end?.i ?? list.length); i++) ctx.lineTo(list[i].x, list[i].y)
    if (end) ctx.lineTo(end.x, end.y)
    else if (Math.hypot(list[0].x - list.at(-1)!.x, list[0].y - list.at(-1)!.y) < 0.01) ctx.closePath()
  }
}
