import { chunks, combine, bytes, type Chunk } from './context'
import type { Result } from './ipc'
export type Section = Chunk & { id: string; ids: number[] }
export function groups(text: string, limit: number) {
  const out: Section[] = []
  for (const x of chunks(text, limit)) {
    const prev = out.at(-1)
    if (prev && bytes(prev.text + x.text) <= limit) {
      prev.end = x.end
      prev.text += x.text
      if (!prev.ids.includes(x.paragraph)) prev.ids.push(x.paragraph)
    } else out.push({ ...x, ids: [x.paragraph], id: x.paragraph + '-' + x.start + '-' + x.end })
  }
  return out
}
export function assemble(sections: Section[], results: Map<string, Result>) {
  return combine(
    sections,
    sections.flatMap((x) => {
      const r = results.get(x.id)
      return r?.status === 'completed' && r.text ? [{ ...x, text: r.text + '\n' }] : []
    })
  )
}
export function changes(before: string, after: string) {
  const tokens = (s: string) =>
    new Set(
      s.match(
        /(?:\d[\d.,]*\d|\d)(?:만|억|원|%|년|월|일)*|[A-Z][\w.]+|[가-힣]{2,}(?:전자|그룹|대표|기업|회사|교수|씨)/g
      ) ?? []
    )
  const a = tokens(before),
    b = tokens(after)
  return [...a].filter((v) => !b.has(v)).concat([...b].filter((v) => !a.has(v)))
}
