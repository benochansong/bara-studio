import type { Cue } from './model'
import { escape } from './keywords'
export interface Query {
  find: string
  replace: string
  regex: boolean
  whole: boolean
  sensitive: boolean
  clean?: 'trim' | 'spaces' | 'lines' | 'numbers' | 'symbols'
}
export function search(cues: Pick<Cue, 'id' | 'text'>[], q: Query) {
  if (q.find.length > 400 || q.replace.length > 1000 || (!q.find && !q.clean)) throw Error('query')
  const term = q.regex ? q.find : escape(q.find)
  if (q.regex && !q.clean) new RegExp(q.find, 'u')
  const exp = new RegExp(
    q.whole ? '(?<![\\p{L}\\p{N}_])(?:' + term + ')(?![\\p{L}\\p{N}_])' : term,
    q.sensitive ? 'gu' : 'giu'
  )
  let total = 0
  const out: { id: string; before: string; after: string }[] = []
  for (const { id, text } of cues) {
    exp.lastIndex = 0
    if (!q.clean && !exp.test(text)) continue
    exp.lastIndex = 0
    const after =
      q.clean === 'spaces'
        ? text.replace(/[ \t]+/g, ' ')
        : q.clean === 'lines'
          ? text.replace(/\n[ \t\n]+/g, '\n')
          : q.clean === 'trim'
            ? text.trim()
            : q.clean === 'numbers'
              ? text.replace(/(\d)\s+([.,%])(?=\d|\s|$)/g, '$1$2')
              : q.clean === 'symbols'
                ? text.replace(/[\u200B\uFEFF]/g, '')
                : q.regex
                  ? text.replace(exp, q.replace)
                  : text.replace(exp, () => q.replace)
    if (q.clean && text === after) continue
    if (after.length > 10000 || (total += after.length) > 10000000) throw Error('large')
    out.push({ id, before: text, after })
  }
  return out
}
