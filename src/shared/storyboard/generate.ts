import { active, sequenceSettings, type Project } from '../project'
import { frame, seconds, fps } from '../subtitles/timing'
import { uid } from '../script/model'
import { type Board, type Scene, type Line, type Settings, indexLines, continuity } from './model'
import { type Analysis, analyze } from './source'
import { directScene } from './director'
export const estimate = (k: Settings, sec: number) => ({
  min: Math.ceil(sec / k.max),
  max: Math.floor(sec / k.min),
  count: k.count || Math.max(1, Math.round((sec * k.density) / k.avg))
})
// A visual boundary may be exact even when a spoken expression cannot be subdivided.
export function breaks(t: string) {
  const out: number[] = []
  let level = 0
  for (let i = 0; i < t.length; i++) {
    if ('“‘([{「'.includes(t[i])) level++
    if ('”’)]}」'.includes(t[i])) level = Math.max(0, level - 1)
    if (level || !/\s/.test(t[i])) continue
    if (
      /(?:\d[만억년조천월]?|[A-Z]+)$/.test(t.slice(Math.max(0, i - 16), i)) &&
      /^\s+(?:[A-Z\d]|원|만|억|조|개월|년|월|일|위|%)/.test(t.slice(i, i + 15))
    )
      continue
    out.push(i + 1)
  }
  return out
}
function boundary(l: Line, prev: Line, k: Settings) {
  const pause = l.start - prev.end >= k.pause,
    chapter = l.chapter !== prev.chapter,
    paragraph = l.paragraph !== prev.paragraph,
    topic = !prev.keywords.slice(0, 3).some((x) => l.keywords.includes(x))
  const reason = chapter
    ? 'Chapter'
    : pause
      ? 'Silence'
      : l.hint?.cut
        ? 'AI'
        : paragraph
          ? 'Paragraph'
          : /^\d위|순위/.test(l.text)
            ? 'Ranking'
            : /따라서|하지만|반면|예를|결론|정리하/.test(l.text)
              ? 'Topic'
              : l.claims.includes('number')
                ? 'Number'
                : topic
                  ? 'Entity'
                  : 'Sentence'
  const term = k.terms.split(/[,，\n]/).some((t) => t.trim() && l.text.includes(t.trim()))
  switch (k.mode) {
    case 'Hybrid':
    case 'Semantic':
      return reason
    case 'Chapter':
      return chapter ? 'Chapter' : ''
    case 'Sentence':
      return 'Sentence'
    case 'Paragraph':
      return paragraph || chapter ? 'Paragraph' : ''
    case 'Silence':
      return pause ? 'Silence' : ''
    case 'Narration':
      return l.source === 'estimated' ? (paragraph ? 'Paragraph' : '') : 'Narration'
    case 'Keyword':
      return term || l.claims.includes('number') || topic ? 'Keyword' : ''
    default:
      return ''
  }
}
export function generate(p: Project, k: Settings, a: Analysis = analyze(p, k), old?: Board): Board {
  if (k.min <= 0 || k.max < k.min || k.avg <= 0 || k.density <= 0 || k.target < 0) throw Error('timing')
  const { lines, chapters } = a,
    clock = sequenceSettings(p),
    r = clock.frameRate,
    total = frame(a.end, r),
    plan = estimate(k, a.end),
    ideal = k.count ? a.end / plan.count : k.avg / k.density,
    rate = fps(r),
    warnings = new Set(a.warnings),
    auto = k.mode === 'Hybrid' || k.mode === 'Semantic'
  if (!total || total > 1e9) throw Error('timing')
  const cuts = new Map<number, string>([[0, 'Start']]),
    limits = new Set<number>()
  function cut(at: number, why: string, hard = false) {
    if (at > 0 && at < total) {
      if (!limits.has(at)) cuts.set(at, why)
      if (hard) limits.add(at)
    }
    if (cuts.size > 3000) throw Error('limit')
  }
  if (k.mode === 'Hybrid' || k.mode === 'Marker' || k.input === 'Markers') {
    for (const m of active(p).markers) if (!m.id.startsWith('sb-')) cut(m.frame, 'Marker', true)
    for (const m of k.markers) cut(m, 'Marker', true)
  }
  if (k.mode === 'Fixed') {
    if (a.end / ideal > 3001) throw Error('limit')
    for (let i = 1; i * ideal < a.end; i++) cut(frame(i * ideal, r), 'Fixed')
  }
  let last = 0
  for (const [i, l] of lines.entries()) {
    const at = frame(l.start, r),
      prev = lines[i - 1],
      reason = i ? boundary(l, prev, k) : '',
      d = l.end - l.start,
      factor = l.claims.some((x) => ['statistic', 'money', 'ranking'].includes(x)) ? 1.18 : 1
    if (
      reason &&
      (!auto ||
        ['Chapter', 'Silence', 'AI', 'Ranking'].includes(reason) ||
        ((at - last) / rate >= Math.min(k.min, ideal * 0.58) &&
          ((at - last) / rate + d > ideal * 1.25 || reason !== 'Sentence') &&
          (!l.hint || l.hint.cut || l.end - last / rate >= k.max)))
    ) {
      cut(at, reason)
      last = at
    }
    if (!auto) continue
    const count = Math.min(
      200,
      Math.max(1, Math.round(d / (ideal * factor)), Math.ceil(d / (k.max * factor)))
    )
    if (count < 2) continue
    const points = breaks(l.text)
    let lo = 0
    for (let j = 1; j < count; j++) {
      const pos = (l.text.length * j) / count
      const point = points
        .filter((v) => v > lo && v < l.text.length)
        .sort((a, b) => Math.abs(a - pos) - Math.abs(b - pos))[0]
      if (!point) continue
      const raw = l.start + (d * point) / l.text.length,
        word = l.words.find((x) => x[1] >= raw)
      const target = frame(word && word[1] - raw < 0.3 ? word[1] : raw, r)
      if (
        (target - last) / rate >= Math.min(ideal * 0.45, k.min) &&
        l.end - target / rate > Math.min(k.min * 0.65, ideal * 0.36)
      ) {
        cut(target, 'Duration')
        last = target
        lo = point
      }
    }
  }
  if (auto) {
    const ordered = [...cuts.keys()].sort((a, b) => a - b)
    let last = 0
    for (const [i, n] of ordered.entries()) {
      if (!n) continue
      const next = ordered[i + 1] ?? total
      if (
        !limits.has(n) &&
        cuts.get(n) !== 'Chapter' &&
        Math.min(n - last, next - n) < rate * Math.min(ideal * 0.32, k.min * 0.58)
      )
        cuts.delete(n)
      else last = n
    }
  }
  const starts = [...cuts.keys()].sort((a, b) => a - b),
    parts: Scene['parts'][] = starts.map(() => [])
  let cursor = 0
  for (const l of lines) {
    const a = frame(l.start, r),
      b = Math.max(a + 1, frame(l.end, r))
    while (cursor + 1 < starts.length && starts[cursor + 1] <= a) cursor++
    let offset = 0
    const candidates = breaks(l.text)
    for (let j = cursor; j < starts.length && starts[j] < b; j++) {
      const end = starts[j + 1] ?? total
      let to = l.text.length
      if (end < b) {
        const pos = ((end - a) * to) / (b - a)
        to = [offset, ...candidates.filter((x) => x > offset), to].reduce((u, v) =>
          Math.abs(v - pos) < Math.abs(u - pos) ? v : u
        )
      }
      if (to > offset) parts[j].push([l.id, offset, to])
      offset = to
    }
  }
  const map = indexLines(a)
  let ci = 0,
    prior = ''
  const scenes = starts.map((start, i) => {
    while (ci + 1 < lines.length && frame(lines[ci + 1].start, r) <= start) ci++
    const c = map.get(parts[i][0]?.[0]) ?? lines[ci]
    const scene = directScene(
      map,
      k,
      parts[i].length ? parts[i] : [[c.id, 0, 0]],
      start,
      starts[i + 1] ?? total,
      cuts.get(start)!,
      i,
      i === parts.length - 1,
      c.chapter !== prior,
      rate
    )
    scene.parts = parts[i]
    prior = c.chapter
    return scene
  })
  if (k.count && scenes.length !== k.count) warnings.add('count')
  if (k.mode === 'Silence' && lines.every((l) => l.source === 'estimated')) warnings.add('noSpeech')
  return {
    v: 1,
    id: old?.id ?? uid(),
    projectId: p.id,
    sequenceId: p.activeSequenceId,
    scriptId: a.scriptId,
    sourceRevision: a.sourceRevision,
    title: a.title,
    revision: (old?.revision ?? 0) + 1,
    settings: k,
    profile: old?.profile ?? continuity(k.style, k.lang === 'ko'),
    rate: r,
    width: clock.width,
    height: clock.height,
    created: old?.created ?? Date.now(),
    scenes,
    chapters,
    lines,
    warnings: [...warnings],
    total
  }
}
export function at(b: Board, f: number) {
  let lo = 0,
    hi = b.scenes.length
  while (lo + 1 < hi) {
    const m = (lo + hi) >> 1
    if (b.scenes[m].start <= f) lo = m
    else hi = m
  }
  const s = b.scenes[lo]
  return s.start <= f && f < s.end ? s : undefined
}
export const length = (b: Board) => seconds(b.total, b.rate)
