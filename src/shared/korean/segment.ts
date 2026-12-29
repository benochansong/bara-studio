// Keep quotations, brackets, numbers and short dotted abbreviations together.
export function sentences(p: string) {
  const opens: Record<string, string> = {
    '(': ')',
    '[': ']',
    '{': '}',
    '“': '”',
    '‘': '’',
    '「': '」',
    '『': '』',
    '"': '"'
  }
  const stack: string[] = [],
    out: string[] = []
  let start = 0,
    terminal = false
  for (let i = 0; i < p.length; i++) {
    const c = p[i],
      next = p[i + 1] ?? ''
    if (stack.length && c === stack.at(-1)) {
      stack.pop()
      // A parenthetical aside does not end the surrounding sentence.
      if (/[)\]}]/.test(c)) terminal = false
    } else if (opens[c]) stack.push(opens[c])
    else if (/[.!?。！？]/.test(c)) {
      terminal = !(
        c === '.' &&
        (/\d/.test(next) ||
          /(?:[A-Z]\.){2,}$|(?:Dr|Mr|Ms|Mrs|Prof|etc|e\.g|i\.e)\.$/.test(p.slice(Math.max(0, i - 15), i + 1)))
      )
    } else if (!/\s/.test(c)) terminal = false
    if (!stack.length && terminal && (/\s/.test(next) || (/[가-힣]/.test(next) && !/[”’")\]]/.test(c)))) {
      out.push(p.slice(start, i + 1))
      start = i + 1
      terminal = false
    }
  }
  if (start < p.length) out.push(p.slice(start))
  return out
}
export function breakPoint(text: string, limit: number, seg: Intl.Segmenter) {
  let end = 0,
    best = 0,
    score = 0
  const protectedSpans = Array.from(
    text
      .slice(0, limit + 120)
      .matchAll(
        /https?:\/\/\S+|[A-Za-z]+(?:[ .][A-Za-z]+)+|\d+(?:[,.]\d+)*(?:[만억조경]\s*)?(?:\d[\d,]*만\s*)?(?:원|[a-zA-Z°]+|시간|개월|명|개|년)|\([^)]*\)|“[^”]*”/gu
      )
  )
  for (const { index, segment } of seg.segment(text.slice(0, limit + 64))) {
    if (index + segment.length > limit) break
    end = index + segment.length
    if (end < limit / 3 || !/[\s,，]/.test(segment)) continue
    if (protectedSpans.some((m) => m.index! < end && m.index! + m[0].length > end)) continue
    const bonus = /(그리고|하지만|그러나|또한|그래서|따라서)\s/.test(text.slice(end, end + 5))
      ? 0.18
      : /[,，]\s?$/.test(text.slice(0, end))
        ? 0.1
        : 0
    if (end / limit + bonus > score) {
      best = end
      score = end / limit + bonus
    }
  }
  if (!end) throw Error('limit')
  return best || end
}
