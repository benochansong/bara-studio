import { numberValue as num, dateValue, sum } from './values'
import { prepareRace } from './race'
import type { ChartDocument as C, VisualizationDataset as D } from './model'
export type Issue = { code: string; row: number; column: number; level: 'Warning' | 'Error' | 'Information' }
export const needed = (k: C['kind']) =>
  [
    'Race',
    'Range',
    'Gantt',
    'Slope',
    'Grouped',
    'Stacked',
    'StackedArea',
    'Percent',
    'MultiLine',
    'Bullet',
    'Bubble'
  ].includes(k)
    ? 2
    : ['Candle', 'OHLC'].includes(k)
      ? 4
      : 1
export const series = (k: C['kind']) =>
  ['Grouped', 'Stacked', 'StackedArea', 'Percent', 'MultiLine', 'Heatmap', 'Radar'].includes(k)
export function inspect(d: D, c: C) {
  const issues: Issue[] = [],
    seen = new Set<string>(),
    keys = new Set<string>(),
    finance = ['Candle', 'OHLC'].includes(c.kind)
  const add = (code: string, row = -1, column = -1, level: Issue['level'] = 'Error') => {
    if (issues.length < 300 || (level === 'Error' && !issues.some((i) => i.level === 'Error')))
      issues.push({ code, row, column, level })
  }
  if (
    !Number.isInteger(c.ticks) ||
    c.ticks < 2 ||
    c.ticks > 12 ||
    !Number.isInteger(c.period) ||
    c.period < 1 ||
    !Number.isInteger(c.top) ||
    c.top < 1 ||
    c.top > 100 ||
    c.padding < 0 ||
    c.padding > 0.22 ||
    c.pause < 0 ||
    c.pause > 0.9 ||
    !Number.isInteger(c.digits) ||
    c.digits < 0 ||
    c.digits > 10 ||
    c.span < 0 ||
    c.delay < 0 ||
    c.offset < 0 ||
    c.limit < 0
  ) {
    add('range')
    return issues
  }
  if (
    !d.rows.length ||
    c.offset >= d.rows.length ||
    c.ys.length < needed(c.kind) ||
    !d.columns[c.x] ||
    c.ys.some((j) => !d.columns[j])
  ) {
    add('fields')
    return issues
  }
  if (c.ys.some((x, i) => c.ys.indexOf(x) !== i)) add('fields')
  const units = new Set(
    c.ys
      .filter((_, i) => c.kind !== 'Race' || i > 0)
      .slice(0, finance ? 4 : c.kind === 'Bubble' ? 1 : 12)
      .map((j) => d.columns[j].unit)
      .filter(Boolean)
  )
  if (c.currency) units.add(c.currency)
  const part = ['Pie', 'Donut', 'Treemap', 'Funnel', 'Percent', 'Pictogram'].includes(c.kind)
  let prev = -Infinity,
    total = 0,
    found = 0
  const dates =
    finance ||
    (['Line', 'MultiLine', 'Area', 'StackedArea', 'Timeline'].includes(c.kind) &&
      ['Date', 'DateTime'].includes(d.columns[c.x].type))
  for (const [i, r] of d.rows.entries()) {
    const hash = JSON.stringify(r)
    if (seen.has(hash)) add('duplicate', i, -1, 'Warning')
    seen.add(hash)
    if (d.primary !== undefined) {
      const v = r[d.primary]
      if (!v || keys.has(v)) add('primary', i, d.primary)
      keys.add(v)
    }
    const values = c.ys.map((j) => num(r[j])),
      [o, h, l, b, v] = values
    if (['Scatter', 'Bubble'].includes(c.kind) && num(r[c.x]) === undefined) add('number', i, c.x)
    if (c.kind === 'Bubble' && h !== undefined && h < 0) add('negative', i, c.ys[1])
    if (dates) {
      const x = dateValue(r[c.x])
      if (x === undefined || x <= prev) add('date', i, c.x)
      prev = x ?? prev
    }
    if (
      finance &&
      (o === undefined ||
        h === undefined ||
        l === undefined ||
        b === undefined ||
        l > Math.min(o, b) ||
        h < Math.max(o, b) ||
        (v ?? 0) < 0)
    )
      add('finance', i, c.ys[0])
    if (['Gantt', 'Range'].includes(c.kind) && o !== undefined && h !== undefined && h < o)
      add('range', i, c.ys[1])
    for (const [j, col] of d.columns.entries()) {
      const raw = r[j].trim(),
        x = num(raw),
        metric =
          c.ys.includes(j) && !((c.kind === 'Race' && c.ys[0] === j) || ['Timeline', 'Card'].includes(c.kind))
      if (raw === '#NO_CACHE') {
        add('missing', i, j)
        continue
      }
      if (!raw) {
        if (
          !col.nullable ||
          (part && metric) ||
          (metric && ['Race', 'Range', 'Gantt', 'Counter', 'Bubble'].includes(c.kind))
        )
          add('missing', i, j)
        else if (metric) add(col.formula ? 'undefined' : 'gap', i, j, 'Warning')
        continue
      }
      if (
        ((metric || ['Percentage', 'Currency', 'Integer', 'Decimal'].includes(col.type)) &&
          x === undefined) ||
        (col.type === 'Integer' && !Number.isInteger(x))
      )
        add('number', i, j)
      if (['Date', 'DateTime'].includes(col.type) && dateValue(raw) === undefined) add('date', i, j)
      if (col.type === 'Boolean' && !/^(true|false|0|1)$/i.test(raw)) add('type', i, j)
      if (x !== undefined) {
        if (
          col.formula &&
          ['Change', 'Growth'].includes(col.formula.op) &&
          (num(d.rows[i - 1]?.[col.formula.field]) ?? 0) < 0
        )
          add('negativeBase', i, j, 'Warning')
        if (metric) {
          const sign = raw.match(/KRW|EUR|USD|CNY|GBP|JPY|[₩$€원£]/)?.[0]
          if (sign) units.add(sign)
        }
        if (col.type === 'Percentage' && (x < 0 || x > 100)) add('percent', i, j, 'Warning')
        if ((col.min !== undefined && x < col.min) || (col.max !== undefined && x > col.max))
          add('range', i, j)
        if (metric && part && x < 0) add('negative', i, j)
        if (metric) {
          found++
          if (c.ys[0] === j) total += x
        }
      }
    }
    if (c.kind === 'Percent' && !sum(values.map((x) => x ?? 0))) add('total', i)
  }
  const unitTags = new Set(
    [...units].map(
      (v) => (({ 원: 'KRW', '₩': 'KRW', $: 'USD', '€': 'EUR', '£': 'GBP' }) as Record<string, string>)[v] ?? v
    )
  )
  if (unitTags.size > 1) add('units')
  if (c.kind === 'Race' && c.limit > 0 && c.offset + c.limit < d.rows.length) add('crowd', -1, -1, 'Warning')
  if (!found && !['Card', 'Timeline', 'Map'].includes(c.kind)) add('fields')
  if (part && total <= 0 && c.kind !== 'Percent') add('total')
  if (
    ['Pie', 'Donut'].includes(c.kind) &&
    d.columns[c.ys[0]].type === 'Percentage' &&
    Math.abs(total - 100) > 1e-7
  )
    add('normalize', -1, -1, c.normalize ? 'Information' : 'Error')
  if (c.kind === 'Race')
    try {
      prepareRace(d, c)
    } catch {
      add('race')
    }
  if (c.kind === 'Map') {
    if (!c.geo?.length) add('geo')
    else {
      const ids = new Set(c.geo.map((g) => g.key))
      d.rows.forEach((r, i) => {
        if (!ids.has(r[c.x])) add('match', i, c.x, 'Warning')
      })
      if (!d.rows.some((r) => ids.has(r[c.x]))) add('geo')
    }
  }
  if (
    ![
      'Race',
      'Candle',
      'OHLC',
      'Line',
      'Area',
      'StackedArea',
      'MultiLine',
      'Histogram',
      'Box',
      'Scatter',
      'Bubble',
      'Map'
    ].includes(c.kind) &&
    d.rows.length > 15
  )
    add('crowd', -1, -1, 'Warning')
  if (d.sources.some((s) => s.status !== 'Verified')) add('source', -1, -1, 'Warning')
  return issues
}
