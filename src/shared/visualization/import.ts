import { colNum, workbook } from './workbook'
import { dataset, type Geo, type VisualizationDataset } from './model'
import { parseGeo } from './map'
export type Sheet = { name: string; uncached: number; rows: string[][] }
export type Loaded = { sheets: Sheet[]; geo?: Geo; data?: VisualizationDataset; encoding: string }
export type ReadOptions = {
  bytes: Uint8Array
  name: string
  encoding: string
  delimiter: string
  path: string
  property: string
}
export function delimited(input: string, sep = '') {
  const s = input.replace(/^\ufeff/, '')
  if (!sep) {
    const line = s.split(/\r?\n/, 1)[0].replace(/"([^"]|"")*"/g, '')
    sep = [',', '\t', ';'].sort((a, b) => line.split(b).length - line.split(a).length)[0]
  }
  const rows: string[][] = []
  let row: string[] = [],
    field = '',
    quote = false,
    closed = false,
    count = 0
  for (let i = 0; i <= s.length; i++) {
    const ch = s[i]
    if (quote) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quote = false
          closed = true
        }
      } else if (ch === undefined) throw Error('invalid')
      else field += ch
    } else if (ch === sep || ch === '\r' || ch === '\n' || ch === undefined) {
      if (++count > 510000 || row.length >= 128 || rows.length > 100001 || field.length > 8192)
        throw Error('limit')
      row.push(field)
      field = ''
      closed = false
      if (ch !== sep) {
        if (ch !== undefined || row.length > 1 || row[0] || !rows.length) rows.push(row)
        row = []
        if (ch === '\r' && s[i + 1] === '\n') i++
      }
    } else if (ch === '"' && !field && !closed) quote = true
    else if (closed || ch === '"') throw Error('invalid')
    else field += ch
  }
  return rows
}
function table(input: unknown, path: string) {
  let x = input
  for (const part of path.split('.').filter(Boolean)) {
    if (!x || typeof x !== 'object' || !Object.hasOwn(x, part)) throw Error('path')
    x = (x as Record<string, unknown>)[part]
  }
  if (!Array.isArray(x) || !x.length) throw Error('path')
  const str = (v: unknown) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))
  if (x.every(Array.isArray)) return x.map((r) => r.map(str))
  if (x.some((r) => typeof r !== 'object' || !r || Array.isArray(r))) throw Error('path')
  const keys = [...new Set(x.flatMap((r) => Object.keys(r)))]
  if (keys.length > 128 || keys.length * x.length > 500000) throw Error('limit')
  return [keys, ...x.map((r) => keys.map((k) => (Object.hasOwn(r, k) ? str(r[k]) : '')))]
}
export function loadData(q: ReadOptions): Loaded {
  if (q.bytes.length > 12582912) throw Error('limit')
  if (/\.xlsx$/i.test(q.name)) return { sheets: workbook(q.bytes), encoding: 'XLSX' }
  let encoding = q.encoding || 'utf-8',
    s = ''
  try {
    s = new TextDecoder(encoding, { fatal: true }).decode(q.bytes)
  } catch {
    if (q.encoding) throw Error('encoding')
    encoding = 'euc-kr'
    s = new TextDecoder(encoding, { fatal: true }).decode(q.bytes)
  }
  let rows: string[][]
  if (/json$/i.test(q.name)) {
    const x = JSON.parse(s)
    if (x?.type === 'FeatureCollection') return { sheets: [], geo: parseGeo(x, q.property), encoding }
    if (x?.schemaVersion === 1 && x?.columns && x?.sources)
      return { sheets: [], data: dataset.parse(x), encoding }
    rows = table(x, q.path)
  } else rows = delimited(s, q.delimiter || (/\.tsv$/i.test(q.name) ? '\t' : ''))
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0)
  if (!width || width > 128 || rows.length * width > 510000) throw Error('limit')
  return { sheets: [{ name: q.name, rows, uncached: 0 }], encoding }
}
export function area(sheet: Sheet, range: string, head: boolean, skip: boolean) {
  const match = range
    .trim()
    .toUpperCase()
    .match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/)
  if (range.trim() && !match) throw Error('range')
  const all = match
    ? sheet.rows
        .slice(+match[2] - 1, +match[4])
        .map((row) => row.slice(colNum(match[1]), colNum(match[3]) + 1))
    : sheet.rows
  const rows = skip ? all.filter((r) => r.some((x) => x.trim())) : all
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0)
  if (!width || width > 128 || rows.length * width > 510000) throw Error('range')
  return {
    header: Array.from({ length: width }, (_, i) => (head ? rows[0][i] : '') || 'C' + (i + 1)),
    rows: rows.slice(head ? 1 : 0)
  }
}
