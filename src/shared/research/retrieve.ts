import { material, type Library, type Source, type Study } from './model'
import { urlKey } from './directory'
export type Hit = {
  source: string
  key: string
  page: number
  start: number
  end: number
  quote: string
  table?: number
  row?: number
  column?: number
}
export function chunks(s: Study, lib: Library) {
  const out: Hit[] = []
  for (const a of s.sources) {
    if (out.length >= 150000) break
    const key = a.asset.key,
      parsed = lib.get(key)
    if (!parsed || a.merged) continue
    const data = material(s, key, parsed)
    data.pages.forEach((p, page) => {
      if (out.length >= 150000) return
      for (const m of p.text.matchAll(/[^\r\n]+/g)) {
        if (!m[0].trim()) continue
        for (let i = 0; i < m[0].length;) {
          const line = m[0].slice(i, i + 450)
          const length =
            line.length === 450
              ? Math.max(200, line.lastIndexOf('. ') + 1, line.lastIndexOf(' '))
              : line.length
          const start = m.index + i
          out.push({ source: a.id, key, page, start, end: start + length, quote: line.slice(0, length) })
          if (out.length >= 150000) return
          i += length
        }
      }
    })
    data.tables.forEach((t, table) =>
      t.rows.slice(1).forEach((r, i) => {
        if (out.length >= 150000) return
        const quote = r
          .map((v, j) => (t.rows[0][j] ?? '') + ' ' + v)
          .join(' | ')
          .slice(0, 480)
        out.push({ source: a.id, key, page: t.page, start: 0, end: quote.length, quote, table, row: i + 1 })
      })
    )
  }
  return out
}
export function valid(h: Hit, s: Study, lib: Library) {
  const a = s.sources.find((x) => x.id === h.source && x.asset.key === h.key)
  const data = lib.get(h.key)
  if (!a || !data || !h.quote.trim() || h.quote.length > 500) return false
  if (h.table !== undefined) {
    const t = data.tables[h.table],
      r = t?.rows[h.row ?? -1]
    return (
      !!r &&
      t.page === h.page &&
      h.quote ===
        (h.column !== undefined
          ? r[h.column]
          : r
              .map((v, i) => (t.rows[0][i] ?? '') + ' ' + v)
              .join(' | ')
              .slice(0, 480))
    )
  }
  return material(s, h.key, data).pages[h.page]?.text.slice(h.start, h.end) === h.quote
}
export function tokens(s: string) {
  return [
    ...new Set(
      (s.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).map(
        (t) => t.replace(/(?:에서|으로|입니다|은|는|이|가|을|를|의|에)$/, '') || t
      )
    )
  ].slice(0, 50)
}
export function index(hits: Hit[]) {
  const items = hits.map((h) => h.quote.toLowerCase()),
    lookup = new Map<string, number[]>()
  items.forEach((q, i) => {
    for (const t of tokens(q)) {
      if (!lookup.has(t)) lookup.set(t, [])
      lookup.get(t)!.push(i)
    }
  })
  return (q: string, exact = false, max = 80) => {
    const search = q.trim().toLowerCase(),
      parts = tokens(search),
      scores = new Map<number, number>()
    for (const part of parts) for (const i of lookup.get(part) ?? []) scores.set(i, (scores.get(i) ?? 0) + 3)
    return items
      .map((v, i) => {
        let score = v.includes(search) ? 10 : 0
        if (!exact) score += (scores.get(i) ?? 0) + parts.filter((t) => v.includes(t)).length
        return { hit: hits[i], score }
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, max)
      .map((x) => x.hit)
  }
}
export function semantic(vectors: number[][], query: number[], hits: Hit[], model: string, version: string) {
  if (!model || model !== version || vectors.length !== hits.length) throw Error('stale')
  const norm = (v: number[]) => Math.sqrt(v.reduce((a, x) => a + x * x, 0))
  return vectors
    .map((v, i) => {
      if (v.length !== query.length || !norm(v) || !norm(query)) throw Error('invalid')
      return { hit: hits[i], score: v.reduce((s, x, j) => s + x * query[j], 0) / norm(v) / norm(query) }
    })
    .sort((a, b) => b.score - a.score)
    .filter((x) => x.score > 0)
    .map((x) => x.hit)
}
export function duplicate(a: Source, b: Source, lib?: Library) {
  if (a.asset.hash === b.asset.hash) return 'exact'
  if (
    [a.url, a.canonical, a.final].some(
      (x) => x && [b.url, b.canonical, b.final].some((y) => urlKey(x) && urlKey(x) === urlKey(y))
    )
  )
    return 'version'
  if (a.origin && urlKey(a.origin) && urlKey(a.origin) === urlKey(b.origin)) return 'syndicated'
  if (a.title && a.title === b.title) return 'possible'
  const head = (v: Source) => tokens(lib?.get(v.asset.key)?.pages[0].text.slice(0, 3000) ?? '')
  const x = head(a),
    y = head(b)
  if (x.length > 8 && x.filter((w) => y.includes(w)).length / Math.max(x.length, y.length) > 0.8)
    return 'possible'
  return ''
}
export function age(a: Source, now = Date.now()) {
  if (a.merged) return 'superseded'
  if (a.historical) return 'historical'
  if (a.expires && Date.parse(a.expires) < now) return 'outdated'
  const base = Date.parse(a.reference || a.published)
  if (!Number.isFinite(base)) return 'unknown'
  if (now - base > a.days * 86400000) return 'outdated'
  return now - base > a.days * 70000000 ? 'review' : 'current'
}
export const budget = (s: Study) =>
  ({
    Quick: { sources: 5, calls: 2 },
    Standard: { sources: 30, calls: 8 },
    Deep: { sources: 100, calls: 16 },
    Local: { sources: 100, calls: 12 },
    Official: { sources: 50, calls: 10 },
    Custom: { sources: Math.min(100, s.limit * 5), calls: s.limit }
  })[s.depth]
