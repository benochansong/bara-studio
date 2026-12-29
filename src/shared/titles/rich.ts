import type { Design, RunStyle } from './model'
const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' })
export const clusters = (s: string) =>
  Array.from(segmenter.segment(s), (r) => ({ value: r.segment, index: r.index }))
type Runs = Design['runs']
export function atRun(runs: Runs, index: number) {
  let l = 0,
    h = runs.length
  while (l < h) {
    const m = (l + h) >>> 1
    if (runs[m].end <= index) l = m + 1
    else h = m
  }
  return runs[l]?.start <= index ? runs[l].style : {}
}
function add(out: Runs, start: number, end: number, style: RunStyle) {
  if (start >= end || !Object.keys(style).length) return
  const prev = out.at(-1)
  if (prev && prev.end === start && JSON.stringify(prev.style) === JSON.stringify(style)) prev.end = end
  else out.push({ start, end, style })
}
export function styleRange(runs: Runs, start: number, end: number, delta: RunStyle | null) {
  const steps = [...new Set([start, end, ...runs.flatMap((r) => [r.start, r.end])])].sort((a, b) => a - b)
  const out: Runs = []
  for (let i = 1; i < steps.length; i++) {
    const a = steps[i - 1],
      style = atRun(runs, a)
    add(out, a, steps[i], a >= start && a < end ? (delta ? { ...style, ...delta } : {}) : style)
  }
  return out
}
export function cutRuns(runs: Runs, start: number, end: number) {
  const out: Runs = []
  for (const a of runs) add(out, Math.max(0, a.start - start), Math.min(a.end, end) - start, a.style)
  return out
}
export function spliceRuns(runs: Runs, start: number, end: number, length: number, insert?: Runs) {
  const out = cutRuns(runs, 0, start)
  if (insert) for (const r of insert) add(out, r.start + start, r.end + start, r.style)
  else add(out, start, start + length, atRun(runs, Math.max(0, start - 1)))
  const delta = length - end + start
  for (const r of runs) add(out, Math.max(end, r.start) + delta, r.end + delta, r.style)
  return out
}
export function revise(before: string, after: string, runs: Runs) {
  const a = clusters(before),
    b = clusters(after)
  let lo = 0,
    i = a.length,
    j = b.length
  while (lo < i && lo < j && a[lo].value === b[lo].value) lo++
  while (i > lo && j > lo && a[i - 1].value === b[j - 1].value) {
    i--
    j--
  }
  const start = a[lo]?.index ?? before.length
  return spliceRuns(runs, start, a[i]?.index ?? before.length, (b[j]?.index ?? after.length) - start)
}
