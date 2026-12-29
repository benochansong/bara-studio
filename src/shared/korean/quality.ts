import type { Token, Options } from './model'
import { numberAt } from './numbers'

// Check against the original numeric span, never a previous replacement.
export function validateNumbers(text: string, spoken: string, options: Options) {
  const issues: string[] = []
  let offset = 0
  for (let i = 0; i < text.length;) {
    const x = text.slice(i),
      hit = numberAt(x, options)
    if (!hit) {
      i++
      continue
    }
    if (hit.type === 'InvalidDate' || hit.type === 'Timecode') {
      issues.push('review:' + hit.type + '@' + i)
      i += hit.n
      continue
    }
    const span = x.slice(0, hit.n)
    const candidates = [hit.say, ...(hit.alternatives ?? []), span]
    const pos = candidates
      .map((t) => ({ t, index: spoken.indexOf(t, offset) }))
      .filter((x) => x.index >= 0)
      .sort((a, b) => a.index - b.index || b.t.length - a.t.length)[0]
    if (!pos) issues.push('error:value@' + i)
    else offset = pos.index + pos.t.length
    i += hit.n
  }
  return issues
}
export function checkMapping(original: string, spoken: string, tokens: Token[]) {
  let i = 0,
    j = 0
  for (const t of tokens) {
    if (
      t.start !== i ||
      t.from !== j ||
      t.end <= t.start ||
      t.to <= t.from ||
      original.slice(i, t.end) !== t.original ||
      spoken.slice(j, t.to) !== t.spoken
    )
      return false
    i = t.end
    j = t.to
  }
  return i === original.length && j === spoken.length
}
