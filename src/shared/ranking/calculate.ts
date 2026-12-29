import {
  type RankingProject as R,
  type Criterion,
  type Ranked,
  type Issue,
  problem,
  type RankingDataset
} from './model'
import { order } from '../visualization/race'
import { chart } from '../visualization/model'
import { sum } from '../visualization/values'
export function normalizeWeights(criteria: Criterion[]) {
  const total = sum(criteria.filter((c) => c.enabled).map((c) => c.weight))
  if (!total) throw Error('weights')
  return criteria.map((c) => (c.enabled ? { ...c, weight: (c.weight * 100) / total } : c))
}
export function normalize(c: Criterion, values: number[]) {
  const sorted = values.toSorted((x, y) => x - y)
  const [lo, hi] =
    c.method === 'Range' ? [c.min, c.max] : c.method === 'Score' ? [0, 100] : [sorted[0], sorted.at(-1)!]
  const percent = new Map<number, number>()
  for (let i = 0; i < sorted.length;) {
    let j = i
    while (sorted[j + 1] === sorted[i]) j++
    percent.set(sorted[i], (i + j) / 2 / Math.max(1, sorted.length - 1))
    i = j + 1
  }
  return (v: number) => {
    if (hi < lo || v < lo || v > hi || (hi === lo && c.method === 'Range')) return NaN
    const f = lo === hi ? 0.5 : c.method === 'Percentile' ? percent.get(v)! : (v - lo) / (hi - lo)
    return Number(((c.ascending ? 1 - f : f) * 100).toFixed(c.digits))
  }
}
export const timed = (r: R) => r.mode === 'Historical' || r.mode === 'Dynamic'
export const manual = (r: R) => ['Manual', 'Editorial', 'Imported'].includes(r.mode)
export const years = (r: R) => [...new Set(r.items.flatMap((i) => Object.keys(i.series)))].sort()
export const raw = (r: R, i: R['items'][number], c: Criterion, year: string) =>
  timed(r) ? i.series[year] : i.values[c.id]
export function calculate(r: R) {
  const issues: Issue[] = [],
    seen = new Set<string>(),
    periods = new Set<string>(),
    period = timed(r) ? years(r) : [],
    year = r.year || period.at(-1) || ''
  const enabled = r.criteria.filter((c) => c.enabled),
    criteria = manual(r) ? [] : ['Multi', 'Weighted'].includes(r.mode) ? enabled : enabled.slice(0, 1)
  const weights =
    r.mode === 'Weighted' ? criteria.map((c) => c.weight) : criteria.map(() => 100 / criteria.length)
  if (!manual(r) && (!criteria.length || criteria.some((c) => !c.name.trim())))
    issues.push(problem('Error', 'criteria'))
  if (criteria.length && Math.abs(sum(weights) - 100) > 1e-6)
    issues.push(problem('Error', 'weights', String(sum(weights))))
  if (timed(r) && (!period.length || (r.mode === 'Dynamic' && period.length < 2)))
    issues.push(problem('Error', 'period'))
  if (!r.title.trim()) issues.push(problem('Error', 'topic'))
  const items = r.items.filter((i) => {
    let valid = true
    const err = (key: string, msg = '', warn = false) => {
      issues.push(problem(warn ? 'Warning' : 'Error', key, msg, i.id))
      valid = false
    }
    const name = i.title.trim().toLowerCase()
    if (!name || seen.has(name)) err('duplicate', i.title)
    seen.add(name)
    if (
      (!i.source.publisher.trim() && !i.source.url.trim()) ||
      !['Sample', 'Verified', 'User'].includes(i.source.status)
    )
      issues.push(problem('Review', 'source', i.source.status, i.id))
    if (i.source.period) periods.add(i.source.period)
    if (manual(r) && !i.rank) err('rank', i.title)
    if (timed(r) && period.some((y) => !Number.isFinite(i.series[y]))) err('series', i.title)
    for (const c of criteria) {
      if (!Number.isFinite(raw(r, i, c, year))) err('missing', c.name, c.missing === 'Exclude')
      if (i.units[c.id] && i.units[c.id] !== c.unit) err('unit', i.units[c.id] + ' / ' + c.unit)
    }
    return valid
  })
  if (!timed(r) && periods.size > 1) issues.push(problem('Review', 'period', [...periods].join(' / ')))
  if (new Set(items.map((i) => i.source.status === 'Sample')).size > 1)
    issues.push(problem('Review', 'mixed'))
  const fns = criteria.map((c) => {
    const a = items.map((i) => raw(r, i, c, year)!)
    if (a.length && new Set(a).size === 1)
      issues.push(
        problem('Info', 'constant', c.name + (['MinMax', 'Percentile'].includes(c.method) ? ' · 50' : ''))
      )
    return normalize(c, a)
  })
  const priority = (a: (typeof items)[number], b: typeof a) =>
    b.priority - a.priority || a.title.localeCompare(b.title, 'ko') || a.id.localeCompare(b.id)
  const rows: Ranked[] = items.flatMap((i) => {
    const breakdown = criteria.map((c, k) => {
      const value = raw(r, i, c, year)!,
        score = fns[k](value)
      return { key: c.id, raw: value, score, weight: weights[k], points: (score * weights[k]) / 100 }
    })
    const score = Number(sum(breakdown.map((x) => x.points)).toFixed(8))
    if (!Number.isFinite(score)) {
      issues.push(problem('Error', 'score', i.title, i.id))
      return []
    }
    return [
      {
        ...i,
        breakdown,
        score: criteria.length ? score : undefined,
        displayOrder: 0,
        rank: i.rank ?? 0,
        tie: false
      }
    ]
  })
  rows.sort(
    (a, b) =>
      (manual(r)
        ? a.rank - b.rank
        : criteria.length === 1 && r.mode !== 'Weighted' && r.mode !== 'Multi'
          ? (a.breakdown[0].raw - b.breakdown[0].raw) * (criteria[0].ascending ? 1 : -1)
          : b.score! - a.score!) || priority(a, b)
  )
  const equal = (a: Ranked, b: Ranked) =>
    manual(r)
      ? a.rank === b.rank
      : criteria.length === 1 && !['Multi', 'Weighted'].includes(r.mode)
        ? a.breakdown[0].raw === b.breakdown[0].raw
        : a.score === b.score
  const ordinal = ['Ordinal', 'Priority'].includes(r.ties)
  let last = 0
  for (const [k, i] of rows.entries()) {
    const tied = k > 0 && equal(i, rows[k - 1])
    const expected = !ordinal && tied ? last : r.ties === 'Dense' ? last + 1 : k + 1
    if (!manual(r)) i.rank = expected
    else if (expected !== i.rank)
      issues.push(
        problem(
          r.mode === 'Imported' ? 'Review' : 'Error',
          tied ? 'duplicateRank' : 'gap',
          String(i.rank),
          i.id
        )
      )
    if (tied && rows[k - 1].rank === i.rank) i.tie = rows[k - 1].tie = true
    last = i.rank
  }
  if (timed(r) && period.indexOf(year) > 0) {
    const cfg = chart('Race')
    cfg.ties = ordinal ? 'Ordinal' : r.ties === 'Dense' ? 'Dense' : 'Competition'
    cfg.direction = criteria[0]?.ascending ? 'Ascending' : 'Descending'
    const ranks = order(new Map(items.map((i) => [i.id, i.series[period[period.indexOf(year) - 1]]])), cfg)
    const old = new Map(ranks.map((x) => [x.id, x.rank]))
    for (const row of rows) row.previousRank = old.get(row.id)
  }
  if (rows.length < r.count) issues.push(problem('Error', 'short', 'TOP ' + rows.length + ' / ' + r.count))
  let ranked = rows.filter((i) => i.rank <= r.count)
  if (r.boundary !== 'All' && ranked.length > r.count) {
    const cutoff = ranked[r.count - 1].rank
    const pool = ranked.filter((i) => i.rank === cutoff),
      before = ranked.filter((i) => i.rank < cutoff)
    ranked = before.concat(
      r.boundary === 'Priority'
        ? pool.sort(priority).slice(0, r.count - before.length)
        : pool.filter((i) => i.chosen)
    )
    if (ranked.length !== r.count) issues.push(problem('Error', 'select', String(r.count - before.length)))
  }
  if (ranked.length < r.count && rows.length >= r.count)
    issues.push(problem('Error', 'gap', String(ranked.length)))
  const pos = new Map(r.custom.map((id, i) => [id, i]))
  const display = [...ranked].sort((a, b) =>
    r.order === 'Custom'
      ? (pos.get(a.id) ?? Infinity) - (pos.get(b.id) ?? Infinity)
      : r.order === 'First'
        ? a.rank - b.rank
        : (r.order === 'Group' ? a.group.localeCompare(b.group) : 0) || b.rank - a.rank
  )
  display.forEach((i, j) => (i.displayOrder = j + 1))
  return { ranked, display, issues, year }
}
export function asDataset(r: R): RankingDataset {
  const c = r.criteria.find((c) => c.enabled)
  return {
    id: r.datasetId,
    title: r.title,
    description: r.description,
    rankingCriteria: r.criteria.map((c) => c.name).join(' / '),
    rankingDirection: c?.ascending ? 'Ascending' : 'Descending',
    rankingMethod: r.ties === 'Priority' ? 'Ordinal' : r.ties,
    referenceDate: r.year,
    sourceReferences: r.snapshot.map((i) => i.source),
    totalCount: r.items.length,
    displayCount: r.snapshot.length,
    items: r.snapshot.map((i) => ({
      ...i,
      name: i.title,
      value: i.breakdown[0]?.raw ?? i.score,
      unit: c?.unit ?? '',
      sourceReference: i.source,
      verificationStatus: i.source.status,
      userLocked: i.locked
    }))
  }
}
