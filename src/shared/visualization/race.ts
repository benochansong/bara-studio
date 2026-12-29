import type { ChartDocument as C, VisualizationDataset as D, Source } from './model'
import { numberValue, dateValue } from './values'
export type RankingItem = {
  id: string
  rank: number
  previousRank?: number
  name: string
  subtitle?: string
  value: number
  unit: string
  description?: string
  image?: string
  icon?: string
  category?: string
  relatedMedia?: string[]
  narration?: string
  sourceReference: Source
  verificationStatus: Source['status']
  userLocked: boolean
}
export type RankingDataset = {
  id: string
  title: string
  description: string
  rankingCriteria: string
  rankingDirection: C['direction']
  rankingMethod: C['ties']
  referenceDate: string
  sourceReferences: Source[]
  items: RankingItem[]
  totalCount: number
  displayCount: number
}
export function order(values: Map<string, number>, c: C) {
  const sorted = [...values].sort(
    ([a, x], [b, y]) => (c.direction === 'Ascending' ? x - y : y - x) || (a < b ? -1 : a > b ? 1 : 0)
  )
  let rank = 0
  return sorted.map(([id, value], i) => {
    if (c.ties === 'Ordinal' || !i || sorted[i - 1][1] !== value) rank = c.ties === 'Dense' ? rank + 1 : i + 1
    return { id, rank, value, pos: i }
  })
}
export function prepareRace(d: D, c: C) {
  const map = new Map<string, Map<string, number>>(),
    colors = new Map<string, number>()
  let max = 0,
    min = 0
  for (const row of d.rows) {
    const time = row[c.x],
      name = row[c.ys[0]],
      v = numberValue(row[c.ys[1]])
    if (!time || !name || v === undefined) throw Error('race')
    const a = map.get(time) ?? new Map<string, number>()
    if (a.has(name)) throw Error('duplicate')
    a.set(name, v)
    map.set(time, a)
    max = Math.max(max, v)
    min = Math.min(min, v)
    if (!colors.has(name)) colors.set(name, colors.size)
  }
  const stamp = (x: string) => numberValue(x) ?? dateValue(x)
  const steps = [...map]
    .sort(([a], [b]) => (stamp(a) ?? 0) - (stamp(b) ?? 0))
    .map(([time, m]) => {
      const all = order(m, c),
        visible = all.slice(0, c.top)
      return {
        time,
        all,
        visible,
        positions: new Map(all.map((v) => [v.id, v])),
        min: Math.min(0, ...visible.map((v) => v.value)),
        max: Math.max(0, ...visible.map((v) => v.value))
      }
    })
  if (!steps.length) throw Error('empty')
  return { steps, max, min, colors }
}
export function raceFrame(a: ReturnType<typeof prepareRace>, c: C, t: number) {
  const x = Math.min(1, Math.max(0, t)) * (a.steps.length - 1),
    i = Math.floor(x + 1e-9),
    prev = a.steps[i],
    next = a.steps[i + 1] ?? prev
  const f = Math.min(1, Math.max(0, (x - i - c.pause) / (1 - c.pause))),
    u = f * f * (3 - 2 * f),
    mix = (l: number, r: number) => l + (r - l) * u
  const ids = new Set([...prev.visible, ...next.visible].map((v) => v.id))
  const items = [...ids]
    .map((id) => {
      const p = prev.positions.get(id),
        q = next.positions.get(id),
        l = p && p.pos < c.top,
        r = q && q.pos < c.top
      return {
        id,
        rank: (u < 0.5 ? p : q)?.rank ?? (p ?? q)!.rank,
        previousRank: (i > 0 && f === 0 ? a.steps[i - 1].positions.get(id) : p)?.rank,
        value: mix((p ?? q)!.value, (q ?? p)!.value),
        pos: mix(l ? p.pos : c.top, r ? q.pos : c.top),
        alpha: l ? (r ? 1 : 1 - u) : u,
        color: a.colors.get(id)!
      }
    })
    .filter((item) => item.alpha > 0)
    .sort((a, b) => a.pos - b.pos)
  return {
    items,
    time: f > 0 && f < 1 ? prev.time + ' → ' + next.time : (u === 1 ? next : prev).time,
    min: c.dynamic ? mix(prev.min, next.min) : a.min,
    max: c.dynamic ? mix(prev.max, next.max) : a.max
  }
}
export function ranking(d: D, c: C, i: number): RankingDataset {
  const { steps } = prepareRace(d, c),
    s = steps[i],
    col = d.columns[c.ys[1]],
    source = d.sources[col.source ?? 0]
  return {
    id: d.id,
    title: c.title,
    description: c.subtitle,
    rankingCriteria: col.name,
    rankingDirection: c.direction,
    rankingMethod: c.ties,
    referenceDate: s.time,
    sourceReferences: d.sources,
    totalCount: s.all.length,
    displayCount: s.visible.length,
    items: s.all.map((v) => ({
      ...v,
      name: v.id,
      unit: c.unit || col.unit,
      sourceReference: source,
      verificationStatus: source.status,
      userLocked: c.locked,
      previousRank: steps[i - 1]?.positions.get(v.id)?.rank
    }))
  }
}
