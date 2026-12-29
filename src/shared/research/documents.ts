import { type Parsed, parsed, type Asset, dataMeta } from './model'
import { html } from './html'
export function csv(s: string) {
  const rows: string[][] = []
  let row: string[] = [],
    field = '',
    quoted = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === '"') {
      if (quoted && s[i + 1] === '"') {
        field += '"'
        i++
      } else if (!field || quoted) quoted = !quoted
      else throw Error('invalid')
    } else if (!quoted && (c === ',' || c === '\n' || c === '\r')) {
      row.push(field)
      field = ''
      if (c !== ',') {
        if (c === '\r' && s[i + 1] === '\n') i++
        rows.push(row)
        row = []
      }
    } else field += c
    if (row.length > 512 || field.length > 5000 || rows.length > 50000) throw Error('size')
  }
  if (quoted) throw Error('invalid')
  if (field || row.length) rows.push([...row, field])
  if (rows.length < 2 || rows[0].length < 2 || rows.some((x) => x.length !== rows[0].length))
    throw Error('invalid')
  return rows
}
function json(s: string) {
  const value: unknown = JSON.parse(s)
  if (!Array.isArray(value) || !value.length) return []
  if (value.every(Array.isArray)) return value.map((r) => r.map((x: unknown) => String(x ?? '')))
  if (!value.every((v) => v && typeof v === 'object' && !Array.isArray(v))) return []
  const keys = [...new Set(value.flatMap((v) => Object.keys(v)))]
  if (keys.length > 512 || value.length * keys.length > 600000) throw Error('size')
  return [
    keys,
    ...value.map((v) =>
      keys.map((k) =>
        Object.hasOwn(v, k) && v[k] != null
          ? typeof v[k] === 'object'
            ? JSON.stringify(v[k])
            : String(v[k])
          : ''
      )
    )
  ]
}
export const sheet = (title: string, rows: string[][], page = 0) => ({
  page,
  rows,
  meta: dataMeta.parse({
    title,
    unit: rows[0]?.join(' ').match(/(?:unit|단위)\s*[:：]?\s*([^\s,)]*)/i)?.[1] ?? ''
  })
})
export function parseText(a: Asset, s: string, url = ''): Parsed {
  s = s.replace(/^\uFEFF/, '')
  if (!s.trim() || s.includes('\0') || (a.format !== 'html' && s.includes('\uFFFD'))) throw Error('invalid')
  if (a.format === 'html') return parsed.parse(html(s, url))
  const rows = a.format === 'csv' ? csv(s) : a.format === 'json' ? json(s) : []
  const text = rows.length ? rows.map((r) => r.join('\t')).join('\n') : s
  const title = (s.match(/^#\s+(.+)$/m)?.[1] || a.name).slice(0, 500)
  return parsed.parse({
    meta: { title },
    links: [],
    toc: [],
    pages: [{ text, title }],
    tables: rows.length ? [sheet(title, rows)] : []
  })
}
export function graphic(
  g: Parsed['tables'][number] & { approved: boolean },
  kind: string,
  s: import('./model').Source
) {
  if (
    !g.approved ||
    !g.meta.unit.trim() ||
    !g.meta.period.trim() ||
    !g.meta.population.trim() ||
    g.rows.some((x) => x.length !== g.rows[0]?.length)
  )
    throw Error('invalid')
  return {
    kind,
    sourceId: s.id,
    version: s.asset.key,
    issuer: s.publisher,
    location: g.page + 1,
    ...g.meta,
    axes: g.rows[0],
    legend: g.rows[0].slice(1),
    values: g.rows
      .slice(1)
      .map((row) => row.map((v) => (/^(?:[-–—]|N\/A|NA|\.\.)?$/i.test(v.trim()) ? null : v))),
    approved: true
  }
}
