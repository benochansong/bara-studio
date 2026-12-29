import { type RankingProject as R, metric, makeItem, rankingSchema, uid } from './model'
import { type VisualizationDataset as D } from '../visualization/model'
import { numberValue } from '../visualization/values'
export function importData(src: R, d: D, nameCol = -1) {
  if (!d.rows.length || d.rows.length > 5000) throw Error('size')
  const labels = d.columns.map((c) => c.name.trim()),
    find = (re: RegExp) => labels.findIndex((l) => re.test(l))
  const title =
      nameCol < 0
        ? Math.max(0, find(/^(이름|대상명?|직업명?|항목|기업명?|title|name|company|item)$/i))
        : nameCol,
    rank = find(/^(rank|순위)$/i),
    source = find(/^(source|출처|기관)$/i),
    period = find(/^(period|기준연도|기준년도|기준일)$/i),
    status = find(/^(검증|status)$/i),
    unit = find(/^(단위|unit)$/i),
    group = find(/^(그룹|group)$/i),
    alias = find(/^(별칭|alias)$/i)
  const ignore = [rank, title, source, period, status, unit, alias, group]
  const years = labels.flatMap((label, k) => (/^\d{4}$/.test(label) && !ignore.includes(k) ? [k] : []))
  const cols = labels.flatMap((_, k) =>
    !ignore.includes(k) && !years.includes(k) && d.rows.some((row) => numberValue(row[k]) != null) ? [k] : []
  )
  const criteria = cols.map((k) => {
    const m = labels[k].match(/^(.*?)\s*\(([^)]+)\)$/)
    return metric(
      m?.[1] || labels[k],
      100 / cols.length,
      (m?.[2] || d.columns[k].unit || d.rows[0][unit] || '').slice(0, 32)
    )
  })
  if (!criteria.length && years.length) criteria.push(metric(d.name, 100, d.sources[0].unit.slice(0, 32)))
  const items = d.rows.map((row) => {
    const ref = { ...d.sources[0], id: d.origin === 'Research' ? d.sources[0].id : uid() }
    if (row[source]) ref.publisher = row[source]
    if (row[period]) ref.period = row[period]
    if (['Sample', '가상', '샘플'].includes(row[status])) ref.status = 'Sample'
    const x = makeItem(row[title], {}, ref)
    if (rank >= 0 && row[rank]) {
      const v = numberValue(row[rank])
      if (!v || !Number.isInteger(v) || v < 1) throw Error('rank')
      x.rank = v
    }
    if (group >= 0) x.group = row[group]
    if (alias >= 0) x.aliases = row[alias]
    for (const [j, k] of cols.entries()) {
      const c = criteria[j]
      x.values[c.id] = numberValue(row[k]) ?? null
      const u = row[unit] || row[k].match(/(?:%|원|명|개|USD|KRW)$/)?.[0]
      if (u && !/만|억|조/.test(row[k])) x.units[c.id] = u
    }
    for (const k of years) {
      const v = numberValue(row[k])
      if (v != null) x.series[labels[k]] = v
    }
    x.facts = Object.fromEntries(
      labels.flatMap((l, k) =>
        !ignore.includes(k) && !years.includes(k) && !cols.includes(k) && row[k] ? [[l, row[k]]] : []
      )
    )
    return x
  })
  return rankingSchema.parse({
    ...src,
    datasetId: d.id,
    original: d,
    criteria,
    items,
    mode: rank >= 0 ? 'Imported' : years.length ? 'Historical' : cols.length > 1 ? 'Weighted' : 'Single',
    custom: [],
    status: 'Draft',
    chapters: [],
    checkpoint: {},
    snapshot: [],
    warnings: [],
    manifest: {}
  })
}
