import type { Dictionary } from './model'
export const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const boundary = (v: string) => !/[\p{L}\p{N}_]/u.test(v)
const rules =
  /(?:[₩$€£¥]\s*)?[+-]?(?:\d[\d,]*(?:\.\d+)?\s*[조억만천]\s*)+원?|TOP\s*\d+|\d{4}[-./]\d{1,2}[-./]\d{1,2}|(?:[₩$€£¥]\s*)?[+-]?\d[\d,]*(?:\.\d+)?(?:%|위|원|년|월|일|달러|명|개)?|[A-Z]{2,}|[₩$€£¥]/gu
export function matches(text: string, d: Dictionary) {
  const norm = (s: string) => (d.sensitive ? s : s.toLowerCase())
  const list: { start: number; end: number; priority: number }[] = [],
    block: { start: number; end: number }[] = []
  const target = norm(text)
  for (const [i, items] of [d.exclude, d.terms].entries())
    for (const word of items) {
      if (!word) continue
      let n = 0
      while ((n = target.indexOf(norm(word), n)) !== -1) {
        const end = n + word.length
        if (!i) block.push({ start: n, end })
        else if (!d.whole || (boundary(text[n - 1] ?? '') && boundary(text[end] ?? '')))
          list.push({ start: n, end, priority: 2 })
        n = end
      }
    }
  if (d.detect)
    for (const m of text.matchAll(rules))
      list.push({ start: m.index, end: m.index + m[0].trimEnd().length, priority: 1 })
  const out: { start: number; end: number }[] = []
  for (const v of list.sort(
    (a, b) => b.priority - a.priority || b.end - b.start - (a.end - a.start) || a.start - b.start
  )) {
    const overlap = (s: { start: number; end: number }) => s.end > v.start && s.start < v.end
    if (!block.some(overlap) && !out.some(overlap)) out.push({ start: v.start, end: v.end })
  }
  return out.sort((a, b) => a.start - b.start)
}
