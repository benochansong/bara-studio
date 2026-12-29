import type { Collection, Filter, Item } from './model'
import { nameOf, seconds, tempo } from './model'
import { synonyms } from './labels'
const fold = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[_/.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
export const words = (s: string) =>
  s
    .split(/[,，;\n]/)
    .map((t) => t.trim())
    .filter(Boolean)
export function phrases(query: string, dict: [string, string][] = []) {
  let q = fold(query)
  const out: string[][] = []
  for (const [k, str] of [...dict, ...Object.entries(synonyms)].sort((a, b) => b[0].length - a[0].length)) {
    const word = fold(k)
    if (!word || !q.includes(word) || (!word.includes(' ') && !q.split(' ').includes(word))) continue
    out.push([word, ...(str.includes(',') ? words(str) : str.split(/\s+/)).map(fold).filter(Boolean)])
    q = q.split(word).join(' ')
  }
  return out.concat(
    q
      .split(/\s+/)
      .filter(Boolean)
      .map((t) => [t])
  )
}
export function indexText(a: Item) {
  const n = a.note,
    r = n.rights
  return fold(
    [
      a.asset.name,
      a.asset.originalName,
      n.title,
      n.description,
      n.kind,
      n.category,
      n.subcategory,
      ...n.tags,
      ...n.genre,
      ...n.instruments,
      ...n.scene,
      ...n.mood,
      a.meta.artist,
      a.meta.album,
      a.meta.title,
      a.meta.composer,
      a.meta.genre,
      r.creator,
      r.license,
      r.status,
      r.source,
      r.url,
      a.provider
    ].join(' ')
  )
}
export function matches(a: Item, f: Filter) {
  const n = a.note,
    s = a.summary,
    d = seconds(a),
    bpm = tempo(a),
    m = a.asset.metadata
  if (
    (f.kind && n.kind !== f.kind) ||
    n.rating < f.rating ||
    (f.favorite && !n.favorite) ||
    (f.used && !a.uses) ||
    (f.loop && !n.loop && !s?.suggested)
  )
    return false
  if (d < f.seconds[0] || (f.seconds[1] && d >= f.seconds[1]) || (f.status && n.rights.status !== f.status))
    return false
  if ((f.tempo[0] || f.tempo[1]) && (!bpm || bpm < f.tempo[0] || (f.tempo[1] && bpm >= f.tempo[1])))
    return false
  if (
    (f.hz && m.sampleRate !== f.hz) ||
    (f.channels && m.channels !== f.channels) ||
    (f.analyzed && (f.analyzed === 'yes') !== !!s) ||
    (f.key && f.key !== (n.key || s?.key))
  )
    return false
  if ((f.energy[0] || f.energy[1] < 100) && (!s || s.energy < f.energy[0] || s.energy > f.energy[1]))
    return false
  for (const k of ['mood', 'genre', 'instruments'] as const)
    if (
      f[k].length &&
      !f[k].every((x) => (k === 'genre' ? [...n[k], a.meta.genre] : n[k]).some((y) => fold(x) === fold(y)))
    )
      return false
  return true
}
export class SearchIndex {
  private docs: string[] = []
  private postings = new Map<string, number[]>()
  constructor(
    public items: Item[],
    collections: Collection[] = [],
    private dict: [string, string][] = []
  ) {
    const sets = new Map<string, string>()
    for (const c of collections)
      for (const id of c.ids) sets.set(id, (sets.get(id) ?? '') + ' ' + fold(c.name))
    items.forEach((a, i) => {
      const raw = indexText(a) + (sets.get(a.id) ?? '')
      this.docs.push(raw)
      const seen = new Set<string>()
      for (let j = 0; j < raw.length - 2; j++) {
        const token = raw.slice(j, j + 3)
        if (seen.has(token)) continue
        seen.add(token)
        const list = this.postings.get(token)
        if (list) list.push(i)
        else this.postings.set(token, [i])
      }
    })
  }
  find(f: Filter) {
    const terms = phrases(f.query, this.dict)
    let list: Set<number> | undefined
    for (const row of terms) {
      if (row.some((t) => t.length < 3)) continue
      const candidates = new Set<number>()
      for (const t of row) for (const i of this.postings.get(t.slice(0, 3)) ?? []) candidates.add(i)
      if (!list || list.size > candidates.size) list = candidates
    }
    const ok = (a: Item, i: number) =>
      terms.every((g) => g.some((t) => this.docs[i].includes(t))) && matches(a, f)
    return list
      ? [...list]
          .sort((a, b) => a - b)
          .filter((i) => ok(this.items[i], i))
          .map((i) => this.items[i])
      : this.items.filter(ok)
  }
}
export function similar(items: Item[], v: Item) {
  const terms = [...v.note.mood, ...v.note.genre, ...v.note.scene, ...v.note.instruments, ...v.note.tags].map(
    fold
  )
  return items
    .filter((a) => !a.offline && a.id !== v.id && a.note.kind === v.note.kind)
    .map((a) => {
      const text = indexText(a)
      return {
        a,
        score:
          terms.filter((t) => text.includes(t)).length +
          (tempo(v) && tempo(a) ? Math.max(0, 1 - Math.abs(tempo(v)! - tempo(a)!) / 30) : 0)
      }
    })
    .sort((x, y) => y.score - x.score || nameOf(x.a).localeCompare(nameOf(y.a)))
    .slice(0, 6)
}
