import { categories } from './bank'
import { entry, dictionary, type Entry, type Options, type Match } from './model'
export const spell = (s: string) =>
  [...s.toUpperCase()]
    .map(
      (x) =>
        '에이 비 씨 디 이 에프 지 에이치 아이 제이 케이 엘 엠 엔 오 피 큐 알 에스 티 유 브이 더블유 엑스 와이 지'.split(
          ' '
        )[x.charCodeAt(0) - 65] ?? x
    )
    .join('')
const alt: Record<string, string[]> = {
  RAM: ['알에이엠'],
  SQL: ['시퀄'],
  JOBY: ['제이오비와이'],
  LOTO: ['로토'],
  NASA: ['엔에이에스에이']
}
export const bank = Object.entries(categories).flatMap(([category, words]) =>
  words.map((pair) => {
    const [original, spoken = original] = pair.split('=')
    return { original, spoken, category, alternatives: alt[original] ?? [], reviewed: false }
  })
)
const latin = (x: string) => /[A-Za-z0-9_]/.test(x)
export function matches(s: string, i: number, term: string, whole = true, sensitive = true) {
  const target = s.slice(i, i + term.length)
  if (sensitive ? target !== term : target.toLowerCase() !== term.toLowerCase()) return false
  if (!whole) return true
  if ((latin(term[0]) && latin(s[i - 1] ?? '')) || (latin(term.at(-1)!) && latin(s[i + term.length] ?? '')))
    return false
  if (/^[가-힣]/.test(term) && /[가-힣]/.test(s[i - 1] ?? '')) return false
  return (
    !/[가-힣]$/.test(term) ||
    !/[가-힣]/.test(s[i + term.length] ?? '') ||
    /^(와|과|의|은|는|이|가|을|를|에|도|로|으로|에서|인|입|만|부터|까지|하고|보다|처럼)/.test(
      s.slice(i + term.length)
    )
  )
}
const byTerm = new Map<string, typeof bank>()
for (const e of bank) {
  if (['Unit', 'Quantity'].includes(e.category)) continue
  const k = e.original[0],
    list = byTerm.get(k) ?? []
  list.push(e)
  byTerm.set(k, list)
}
for (const list of byTerm.values()) list.sort((a, b) => b.original.length - a.original.length)
export function builtin(s: string, i: number, opt: Options): Match | undefined {
  const entry = byTerm.get(s[i])?.find((e) => matches(s, i, e.original))
  if (!entry) return
  const { original, spoken, category, alternatives } = entry
  const acronym = /^[A-Z]{2,}$/.test(original)
  const say =
    opt.english === 'keep' && /[a-zA-Z]/.test(original)
      ? original
      : acronym && opt.english === 'letters'
        ? spell(original)
        : spoken
  return {
    n: original.length,
    say,
    type: category,
    rule: original,
    alternatives,
    review: !!alternatives.length || category === 'Brand' || category === 'Industry'
  }
}
const scope = ['sentence', 'project', 'voice', 'global']
const compare = (a: Entry, b: Entry) =>
  scope.indexOf(a.scope) - scope.indexOf(b.scope) ||
  b.priority - a.priority ||
  b.original.length - a.original.length
type Node = { children: Map<string, Node>; entries: Entry[] }
const node = (): Node => ({ children: new Map(), entries: [] })
export class DictionaryIndex {
  private root = node()
  constructor(entries: Entry[]) {
    for (const e of entries) {
      if (!e.enabled) continue
      let ptr = this.root
      for (const c of e.original.normalize().toLowerCase()) {
        let child = ptr.children.get(c)
        if (!child) ptr.children.set(c, (child = node()))
        ptr = child
      }
      ptr.entries.push(e)
    }
  }
  at(s: string, i: number, id: string, speaker: string): Match | undefined {
    let ptr: Node | undefined = this.root
    const a: Entry[] = []
    for (let j = i; j < s.length && ptr;) {
      const c = String.fromCodePoint(s.codePointAt(j)!)
      ptr = ptr.children.get(c.toLowerCase())
      j += c.length
      if (ptr?.entries.length)
        for (const e of ptr.entries) {
          if (
            (e.scope === 'sentence' && e.target !== id) ||
            (e.scope === 'voice' && e.target !== speaker) ||
            (e.context && !s.includes(e.context))
          )
            continue
          if (matches(s, i, e.original.normalize(), e.whole, e.sensitive)) a.push(e)
        }
    }
    a.sort(compare)
    const e = a[0]
    if (!e) return
    const conflicts = a.filter((f) => f !== e && f.original === e.original && f.spoken !== e.spoken)
    return {
      n: e.original.normalize().length,
      say: e.spoken,
      rule: e.scope,
      type: 'Custom',
      entry: e.id,
      alternatives: [...new Set([...e.alternatives, ...conflicts.map((f) => f.spoken)])],
      review: !!conflicts.length,
      locked: e.scope === 'sentence'
    }
  }
}
function fields(row: string, delim: string) {
  let part = '',
    quoted = false
  const out: string[] = []
  for (let i = 0; i < row.length; i++) {
    const x = row[i]
    if (x === '"') {
      if (quoted && row[i + 1] === '"') {
        part += '"'
        i++
      } else quoted = !quoted
    } else if (x === delim && !quoted) {
      out.push(part)
      part = ''
    } else part += x
  }
  if (quoted) throw Error('quote')
  return [...out, part]
}
export function parseDictionary(text: string, format: string) {
  if (format === 'json') return dictionary.parse(JSON.parse(text))
  const list = text
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
  if (list.length > 10001) throw Error('size')
  return dictionary.parse(
    list.flatMap((line, i) => {
      if (!i && /^"?Original"?[,\t]/i.test(line)) return []
      const parts = fields(line, format === 'csv' ? ',' : '\t')
      if (parts.length < 2 || parts.length > 3) throw Error('columns')
      const [original, spoken, category] = parts.map((x) => x.replace(/^'(?=[=+@-])/, ''))
      return [entry.parse({ original, spoken, category: category || 'Custom' })]
    })
  )
}
export function serializeDictionary(rows: Pick<Entry, 'original' | 'spoken' | 'category'>[], format: string) {
  if (format === 'json') return JSON.stringify(rows, null, 2)
  const escape = (s: string) => '"' + s.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"'
  return [['Original', 'Pronunciation', 'Category'], ...rows.map((r) => [r.original, r.spoken, r.category])]
    .map((row) => row.map(escape).join(format === 'csv' ? ',' : '\t'))
    .join('\r\n')
}
export function merge(list: Entry[], incoming: Entry[], replace = false) {
  const rows = list.slice(),
    positions = new Map<string, number>()
  const key = (e: Entry) =>
    JSON.stringify([e.sensitive ? e.original : e.original.toLowerCase(), e.scope, e.target, e.context])
  rows.forEach((e, i) => positions.set(key(e), i))
  let conflict = 0,
    duplicates = 0
  for (const e of incoming) {
    const i = positions.get(key(e))
    if (i === undefined) {
      positions.set(key(e), rows.length)
      rows.push({ ...e, id: crypto.randomUUID() })
    } else if (rows[i].spoken === e.spoken) duplicates++
    else {
      conflict++
      if (replace) rows[i] = { ...e, id: rows[i].id }
    }
  }
  return { rows: dictionary.parse(rows), conflict, duplicates }
}

// Index both sides of an edit so a rename or removal can also invalidate old matches.
export function dictionaryChanges(before: Entry[], after: Entry[]) {
  const old = new Map(before.map((e) => [e.id, e]))
  const touched: Entry[] = []
  for (const e of after) {
    const prior = old.get(e.id)
    if (!prior || JSON.stringify(prior) !== JSON.stringify(e)) {
      if (prior) touched.push(prior)
      touched.push(e)
    }
    old.delete(e.id)
  }
  touched.push(...old.values())
  const index = new DictionaryIndex(touched)
  return (s: { id: string; text: string; speaker: string }) => {
    const text = s.text.normalize()
    for (let i = 0; i < text.length; i++) if (index.at(text, i, s.id, s.speaker)) return true
    return false
  }
}
