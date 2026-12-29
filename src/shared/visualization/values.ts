import type { ChartDocument as C, Formula, VisualizationDataset as D } from './model'
export function numberValue(raw?: string): number | undefined {
  if (!raw?.trim()) return
  const scaled = raw.trim().match(/^([+-]?[\d,]+(?:\.\d+)?)\s*(만|억|조)\s*원$/)
  if (scaled) {
    const n = numberValue(scaled[1])
    if (n === undefined) return
    const val = n * (scaled[2] === '만' ? 1e4 : scaled[2] === '억' ? 1e8 : 1e12)
    return Math.abs(val) <= Number.MAX_SAFE_INTEGER ? val : undefined
  }
  const a = raw
    .trim()
    .replace(/^(?:[$₩£¥€]|KRW|USD|EUR|JPY|CNY|GBP)\s*/, '')
    .replace(/\s*(?:%p?|원|명|개|USD|KRW|EUR|JPY|CNY|GBP)$/, '')
  if (!/^[+-]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(a)) return
  const n = Number(a.replaceAll(',', ''))
  return Number.isFinite(n) && Math.abs(n) <= Number.MAX_SAFE_INTEGER ? n : undefined
}
export function dateValue(raw: string) {
  if (!/^\d{4}(?:-\d\d(?:-\d\d)?)?(?:T\d\d:\d\d(?::\d\d(?:\.\d+)?)?Z?)?$/.test(raw)) return
  const t = Date.parse(raw.includes('T') && !raw.endsWith('Z') ? raw + 'Z' : raw)
  return Number.isFinite(t) && new Date(t).toISOString().startsWith(raw.split('T')[0]) ? t : undefined
}
export function format(n: number, c: C, ko = true, unit = c.unit) {
  if (!Number.isFinite(n)) return '—'
  const money = ['KRW', '원', '₩'].includes(c.currency || unit)
  const fmt = (v: number, places = Math.min(10, Math.max(0, Math.trunc(c.digits)))) =>
    new Intl.NumberFormat(ko ? 'ko-KR' : 'en-US', {
      maximumFractionDigits: places,
      roundingMode: ({ Nearest: 'halfExpand', Floor: 'floor', Ceil: 'ceil', Truncate: 'trunc' } as const)[
        c.round
      ]
    })
      .format(v)
      .replace(/^-0$/, '0')
  const pre = c.prefix + (c.currency && !money ? c.currency + ' ' : '')
  if (c.compact && ko && money) {
    const v = Number(fmt(n).replaceAll(',', '')),
      parts: string[] = []
    let rest = Math.abs(v)
    for (const [i, k] of ['조', '억', '만', ''].entries()) {
      const u = 10000 ** (3 - i),
        amount = u === 1 ? rest : Math.floor(rest / u)
      if (amount) parts.push(fmt(amount) + k)
      rest -= amount * u
    }
    return pre + (v < 0 ? '-' : '') + (parts.join(' ') || '0') + ' 원'
  }
  const j = !ko && c.compact && Math.abs(n) >= 1000 ? Math.min(4, Math.floor(Math.log10(Math.abs(n)) / 3)) : 0
  return (
    pre +
    fmt(n / 1000 ** j, j && c.digits === 0 ? 2 : Math.min(10, Math.max(0, Math.trunc(c.digits)))) +
    ['', 'K', 'M', 'B', 'T'][j] +
    (money ? (ko ? ' 원' : ' KRW') : unit)
  )
}
type V = number | undefined
export const sum = (v: number[]) => v.reduce((a, b) => a + b, 0)
export function quantile(sorted: number[], p: number) {
  const at = (sorted.length - 1) * p,
    i = Math.floor(at)
  return sorted[i] + (sorted[Math.ceil(at)] - sorted[i]) * (at - i)
}
export function calculate(v: V[], f: Formula, b: V[] = []) {
  const a = v.filter((n): n is number => n !== undefined),
    t = sum(a),
    sorted = [...a].sort((x, y) => x - y),
    rank = new Map(sorted.map((x, i) => [x, a.length - i]))
  let total = 0,
    rolling = 0,
    valid = 0
  return v.map((x, i): V => {
    const p = v[i - 1],
      base = b[i],
      first = v[0],
      last = v.at(-1)
    if (f.op === 'Count') return a.length
    if (!a.length) return
    switch (f.op) {
      case 'Sum':
        return t
      case 'Average':
        return t / a.length
      case 'Min':
        return sorted[0]
      case 'Max':
        return sorted.at(-1)
      case 'Median':
        return quantile(sorted, 0.5)
      case 'CAGR':
        return first && first > 0 && last && last > 0 && v.length > 1
          ? ((last / first) ** (1 / f.period) - 1) * 100
          : undefined
    }
    if (x === undefined) {
      valid = rolling = 0
      return
    }
    switch (f.op) {
      case 'Difference':
      case 'Points':
        return p === undefined ? undefined : x - p
      case 'Change':
      case 'Growth':
        return p ? ((x - p) / p) * 100 : undefined
      case 'Share':
        return t ? (x / t) * 100 : undefined
      case 'Ratio':
      case 'Percentage':
        return base ? (x / base) * (f.op === 'Ratio' ? 1 : 100) : undefined
      case 'Index':
        return first ? (x / first) * 100 : undefined
      case 'Cumulative':
        return (total += x)
      case 'Moving': {
        if (!Number.isInteger(f.period)) return
        rolling += x
        if (++valid > f.period) rolling -= v[i - f.period]!
        return valid >= f.period ? rolling / f.period : undefined
      }
      case 'Rank':
        return rank.get(x)
    }
  })
}
export function recalculate(d: D) {
  for (const [j, c] of d.columns.entries())
    if (c.formula) {
      const col = (i: number) => d.rows.map((r) => numberValue(r[i]))
      const results = calculate(col(c.formula.field), c.formula, col(c.formula.base))
      d.rows.forEach((r, i) => (r[j] = Number.isFinite(results[i]) ? String(results[i]) : ''))
    }
  return d
}
export function fillMissing(
  d: D,
  j: number,
  op: 'Keep' | 'Exclude' | 'Zero' | 'Previous' | 'Next' | 'Linear'
) {
  if (op === 'Keep' || d.columns[j].formula) return
  if (op === 'Exclude') {
    d.rows = d.rows.filter((r) => r[j].trim())
    return
  }
  for (let i = 0; i < d.rows.length;) {
    if (d.rows[i][j].trim()) {
      i++
      continue
    }
    let k = i + 1
    while (k < d.rows.length && !d.rows[k][j].trim()) k++
    const a = d.rows[i - 1]?.[j],
      b = d.rows[k]?.[j],
      x = numberValue(a),
      y = numberValue(b)
    for (let n = i; n < k; n++) {
      const val =
        op === 'Zero'
          ? '0'
          : op === 'Previous'
            ? a
            : op === 'Next'
              ? b
              : x !== undefined && y !== undefined
                ? String(x + ((y - x) * (n - i + 1)) / (k - i + 1))
                : undefined
      if (val !== undefined) {
        d.rows[n][j] = val
        d.edits.push(n + ':' + j + ':' + op)
      }
    }
    i = k
  }
}
export function makeData(
  projectId: string,
  header: string[],
  rows: string[][],
  name = 'Data',
  origin = 'Manual'
): D {
  const now = new Date().toISOString()
  const columns = header.map((v, j): D['columns'][number] => {
    const sample = rows.slice(0, 150).find((r) => r[j]?.trim())?.[j] ?? ''
    const type = /%$/.test(sample)
      ? 'Percentage'
      : /[₩$€원]|KRW|USD/.test(sample) && numberValue(sample) !== undefined
        ? 'Currency'
        : numberValue(sample) !== undefined
          ? 'Decimal'
          : dateValue(sample) !== undefined
            ? 'Date'
            : 'Text'
    return {
      name: v.trim() || 'C' + (j + 1),
      type,
      unit:
        type === 'Percentage' ? '%' : type === 'Currency' ? (sample.match(/[₩$€원]|KRW|USD/)?.[0] ?? '') : '',
      nullable: true
    }
  })
  const full = rows.map((r) => columns.map((_, j) => r[j] ?? ''))
  return {
    id: crypto.randomUUID(),
    schemaVersion: 1,
    projectId,
    name,
    origin,
    revision: 1,
    columns,
    rows: full,
    original: full.map((r) => [...r]),
    edits: [],
    sources: [
      {
        id: crypto.randomUUID(),
        publisher: '',
        datasetName: name,
        url: '',
        publication: '',
        period: '',
        accessed: '',
        unit: '',
        method: '',
        notes: '',
        status: 'Missing'
      }
    ],
    createdAt: now,
    updatedAt: now,
    frozen: false
  }
}
