import { uid, isSpeech } from './detect'
import type {
  DuckingPoint as Point,
  DuckingConfig as Config,
  Relation,
  SpeechRegion,
  AudioAutomationPlan as Plan,
  Role
} from './model'
export const gainReduction = (db: number) => 10 ** (-db / 20)
export const dot = (
  timeSample: number,
  gainReductionDb: number,
  interpolation: Point['interpolation'] = 'linear'
): Point => ({
  timeSample,
  gainReductionDb,
  interpolation,
  id: uid(),
  handleIn: 1,
  handleOut: 0,
  locked: false,
  manual: false
})
export function shape(t: number, p: Point, b: Point) {
  switch (p.interpolation) {
    case 'linear':
      return t
    case 'smooth':
      return t * t * (3 - 2 * t)
    case 'easeIn':
      return t * t
    case 'easeOut':
      return 1 - (1 - t) ** 2
    case 'easeInOut':
      return t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2
    case 'exponential':
      return (Math.exp(4 * t) - 1) / (Math.exp(4) - 1)
    case 'logarithmic':
      return Math.log1p(t * 9) / Math.LN10
    case 'sCurve':
      return t ** 3 * (10 - 15 * t + 6 * t * t)
    case 'bezier':
      return 3 * (1 - t) * t * ((1 - t) * p.handleOut + t * b.handleIn) + t ** 3
    case 'custom':
      return t < 0.5
        ? (2 * t * (p.handleOut + b.handleIn)) / 2
        : 1 - 2 * (1 - t) * (1 - (p.handleOut + b.handleIn) / 2)
  }
}
export function value(points: Point[], n: number) {
  let a = 0,
    b = points.length
  while (a < b) {
    const m = (a + b) >> 1
    if (points[m].timeSample <= n) a = m + 1
    else b = m
  }
  if (!a) return 0
  const p = points[a - 1],
    q = points[a]
  if (!q || p.gainReductionDb === q.gainReductionDb) return p.gainReductionDb
  return (
    p.gainReductionDb +
    (q.gainReductionDb - p.gainReductionDb) * shape((n - p.timeSample) / (q.timeSample - p.timeSample), p, q)
  )
}
// Binary search once per block. Advance monotonically through the affected segments.
export function fillCurve(buffer: Float32Array, points: Point[], start: number, scale: number, cap: number) {
  let a = 0,
    b = points.length
  while (a < b) {
    const m = (a + b) >> 1
    if (points[m].timeSample <= start * scale) a = m + 1
    else b = m
  }
  let i = 0
  while (i < buffer.length) {
    const p = points[a - 1],
      q = points[a]
    const end = q ? Math.min(buffer.length, Math.ceil(q.timeSample / scale - start)) : buffer.length
    if (!p || !q || p.gainReductionDb === q.gainReductionDb)
      buffer.fill(Math.min(cap, p?.gainReductionDb ?? 0), i, end)
    else
      for (let k = i; k < end; k++) {
        const v = ((start + k) * scale - p.timeSample) / (q.timeSample - p.timeSample)
        buffer[k] = Math.min(
          cap,
          p.gainReductionDb + (q.gainReductionDb - p.gainReductionDb) * shape(v, p, q)
        )
      }
    i = end
    a++
  }
}
export function simplify(points: Point[], tolerance = 0.04) {
  const out: Point[] = []
  for (const p of points) {
    const a = out.at(-2),
      b = out.at(-1)
    if (
      a &&
      b &&
      !b.locked &&
      !b.manual &&
      a.interpolation === b.interpolation &&
      ((a.gainReductionDb === b.gainReductionDb && p.gainReductionDb === b.gainReductionDb) ||
        (a.interpolation === 'linear' &&
          Math.abs(value([a, p], b.timeSample) - b.gainReductionDb) <= tolerance))
    )
      out.pop()
    out.push(p)
  }
  return out
}
export function combine(list: Relation[], c: Config) {
  if (!list.length) return 0
  if (c.combine === 'priority') {
    const priorities = list.map((l) => c.roles.find((r) => r.id === l.source)?.priority ?? 4)
    list = list.filter((_, i) => priorities[i] === Math.min(...priorities))
  }
  const depths = list.map(
    (l) => l.depth * (c.combine === 'weighted' || c.combine === 'custom' ? l.weight : 1)
  )
  return Math.min(
    c.maximumReductionDb,
    c.combine === 'weighted' ? depths.reduce((a, b) => a + b, 0) : Math.max(...depths)
  )
}
type Span = { start: number; end: number; amount: number }
export function mask(regions: SpeechRegion[], links: Relation[], c: Config) {
  const events = new Map<number, (() => void)[]>(),
    live = new Map<string, Relation>()
  function at(n: number, fn: () => void) {
    const a = events.get(n) ?? []
    a.push(fn)
    events.set(n, a)
  }
  for (const r of regions.filter(isSpeech)) {
    const link = links.find((x) => x.source === r.sourceTrackId)
    if (!link) continue
    at(r.startSample, () => live.set(r.id, link))
    at(r.endSample, () => live.delete(r.id))
  }
  const spans: Span[] = []
  let prev = 0
  for (const t of [...events.keys()].sort((a, b) => a - b)) {
    const amount = combine([...new Map([...live.values()].map((l) => [l.source, l])).values()], c)
    if (amount > 0 && prev < t) {
      const last = spans.at(-1)
      if (last?.amount === amount && last.end === prev) last.end = t
      else spans.push({ start: prev, end: t, amount })
    }
    events.get(t)!.forEach((f) => f())
    prev = t
  }
  return spans
}
export function generate(p: Plan, t: Role) {
  const c = p.config,
    h = p.hz,
    ms = (x: number) => Math.round((h * x) / 1000),
    pre = ms(c.preRollMs),
    attack = ms(c.attackMs),
    hold = ms(Math.max(c.postRollMs, c.holdMs) + c.delayMs),
    release = ms((t.kind === 'ambient' && c.ambientRelease) || c.releaseMs)
  const spans = mask(
    p.voiceRegions,
    p.duckingRelationships.filter((l) => l.target === t.id),
    c
  )
  const points: Point[] = [],
    floor =
      t.kind === 'ambient'
        ? Math.max(0, (p.analysisResults.find((x) => x.id === t.id)?.rms ?? 0) - c.ambientFloor)
        : 40
  function add(n: number, v: number, curve: Point['interpolation'] = 'linear') {
    n = Math.max(0, Math.min(p.length, n))
    if (points.at(-1)?.timeSample === n) points.pop()
    if (n > (points.at(-1)?.timeSample ?? -1)) points.push(dot(n, Math.min(v, floor), curve))
  }
  let amount = 0
  for (let i = 0; i < spans.length; i++) {
    const r = spans[i],
      next = spans[i + 1],
      gap = next ? next.start - r.end : Infinity
    const start = Math.max(points.at(-1)?.timeSample ?? 0, r.start - pre)
    if (!i) add(0, 0)
    add(start, amount, c.curveType)
    add(Math.min(r.end, Math.max(start + 1, r.start - pre + attack)), r.amount)
    add(r.end, r.amount)
    amount = r.amount
    if (gap <= ms(c.shortPauseMs)) continue
    const from = r.end + hold,
      until = Math.min(p.length, next ? next.start - pre : p.length)
    if (until <= from) continue
    const width = c.sceneEnd && !next ? Math.min(release, until - from) : release
    const progress = Math.min(1, (until - from) / width),
      maximum = gap >= ms(c.longPauseMs) ? 1 : c.recovery / 100
    add(from, amount, c.recoveryCurve)
    amount *= 1 - maximum * shape(progress, points.at(-1)!, dot(0, 0))
    add(Math.min(until, from + width), amount)
  }
  if (points.length) add(p.length, amount)
  const old = p.generatedEnvelopes.find((e) => e.targetTrackId === t.id)
  if (old && (old.locked || c.automationPolicy !== 'regenerate')) return old
  const all = new Map(points.map((v) => [v.timeSample, v]))
  for (const x of old?.points ?? [])
    if ((x.locked || x.manual) && x.timeSample <= p.length) all.set(x.timeSample, x)
  return {
    id: old?.id ?? uid(),
    enabled: old?.enabled ?? true,
    locked: false,
    analysisVersion: 1 as const,
    sourceRevision: p.sourceRevision,
    targetTrackId: t.id,
    startSample: 0,
    endSample: p.length,
    appliedReductionDb: spans.reduce((m, r) => Math.max(m, Math.min(floor, r.amount)), 0),
    points: [...all.values()].sort((a, b) => a.timeSample - b.timeSample)
  }
}
