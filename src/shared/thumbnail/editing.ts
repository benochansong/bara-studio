import { type Book, type L, type Doc, type Brand, uid, make, document } from './model'
export function edit(b: Book, d: Doc): Book {
  return {
    ...b,
    documents: b.documents.map((a) => (a.id === d.id ? document.parse({ ...d, updatedAt: Date.now() }) : a))
  }
}
export const history = () => ({ past: [] as Book[], future: [] as Book[], key: '', time: 0 })
export function record(h: ReturnType<typeof history>, b: Book, key = '') {
  if (!key || key !== h.key || Date.now() - h.time > 500) {
    h.past.push(b)
    if (h.past.length > 40) h.past.shift()
  }
  h.future = []
  h.key = key
  h.time = Date.now()
}
export function travel(h: ReturnType<typeof history>, b: Book, back = true) {
  const v = (back ? h.past : h.future).pop()
  if (v) (back ? h.future : h.past).push(b)
  h.key = ''
  return v ?? b
}
export function locked(l: L, ls: L[]): boolean {
  return l.locked || (!!l.parent && ls.some((v) => v.id === l.parent && locked(v, ls)))
}
export function group(ls: L[], ids: string[], undo = false) {
  const selected = ls.filter((l) => ids.includes(l.id) && !locked(l, ls))
  if (undo) {
    const g = selected.find((l) => l.type === 'group')
    if (!g) return ls
    if (g.rotation || g.scale !== 1 || g.w !== 1 || g.h !== 1 || g.alpha.steps.length || g.opacity !== 1)
      throw Error('group')
    return ls
      .filter((l) => l !== g)
      .map((l) =>
        l.parent === g.id ? { ...l, x: l.x + g.x - 0.5, y: l.y + g.y - 0.5, parent: g.parent } : l
      )
  }
  if (!selected.length || selected.some((l) => l.parent !== selected[0].parent)) return ls
  const g = make('group', { name: 'Group', parent: selected[0].parent, w: 1, h: 1, modified: true })
  return [...ls.map((l) => (selected.includes(l) ? { ...l, parent: g.id, modified: true } : l)), g]
}
export function subtree(layers: L[], ids: string[]): L[] {
  const keys = new Set(ids)
  for (let j = 0; j < 10; j++) for (const l of layers) if (l.parent && keys.has(l.parent)) keys.add(l.id)
  return layers.filter((l) => keys.has(l.id))
}
export function clone(layers: L[]) {
  const map = new Map(layers.map((l) => [l.id, uid()]))
  return layers.map((l) => ({
    ...l,
    modified: true,
    id: map.get(l.id)!,
    parent: l.parent ? map.get(l.parent) : undefined
  }))
}
export function snap(v: number, width: number, guides: number[], threshold: number) {
  let offset = threshold,
    target: number | undefined
  for (const a of guides)
    for (const b of [v, v - width / 2, v + width / 2]) {
      if (Math.abs(a - b) < Math.abs(offset)) {
        offset = a - b
        target = a
      }
    }
  return { value: target === undefined ? v : v + offset, target }
}
export function colorize(d: Doc, b: Brand) {
  const old = d.brand
  const map = (value: string) =>
    value === old.text
      ? b.text
      : value === old.background
        ? b.background
        : value === old.accent
          ? b.accent
          : value === old.primary
            ? b.primary
            : value
  return {
    ...d,
    brand: b,
    background: d.background && map(d.background),
    layers: d.layers.map((l) =>
      locked(l, d.layers)
        ? l
        : {
            ...l,
            fill: map(l.fill),
            stroke: map(l.stroke),
            accent: b.accent,
            glowColor: map(l.glowColor),
            font: l.role === 'Number' ? b.numberFont : b.font,
            textStyle: b.style,
            asset: l.role === 'Logo' && b.logo ? b.logo : l.asset
          }
    )
  }
}

export const aligns = [
  'Left',
  'Right',
  'Top',
  'Bottom',
  'Center X',
  'Center Y',
  'Space X',
  'Space Y',
  'Width',
  'Height',
  'Size'
] as const
export function align(ls: L[], ids: string[], op: (typeof aligns)[number]) {
  const rows = ls.filter((l) => ids.includes(l.id) && !locked(l, ls))
  const first = rows.find((l) => l.id === ids[0]) ?? rows[0]
  if (!first) return ls
  const vertical = op === 'Top' || op === 'Bottom' || op.endsWith('Y')
  const key = vertical ? 'y' : 'x',
    dim = vertical ? 'h' : 'w'
  const ordered = rows.slice().sort((a, b) => a[key] - b[key])
  const gap = (1 - rows.reduce((n, l) => n + l[dim] * l.scale, 0)) / Math.max(1, rows.length - 1)
  return ls.map((l) => {
    if (!rows.includes(l)) return l
    const obj = { ...l, modified: true },
      half = l[dim] * l.scale * 0.5
    if (op === 'Width' || op === 'Size') obj.w = first.w
    if (op === 'Height' || op === 'Size') obj.h = first.h
    if (op === 'Left' || op === 'Top') obj[key] = half
    if (op === 'Right' || op === 'Bottom') obj[key] = 1 - half
    if (op.startsWith('Center')) obj[key] = 0.5
    if (op.startsWith('Space'))
      obj[key] = ordered.slice(0, ordered.indexOf(l)).reduce((n, v) => n + v[dim] * v.scale + gap, half)
    return obj
  })
}
