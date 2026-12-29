import type { Match } from './model'
export type Limit = {
  id: string
  frames: number
  source: number
  image: boolean
  available: number
  weight?: number
  min?: number
  max?: number
  locked?: boolean
}
export type Allocation = { frames: number; method: Match['priority'][number] | 'keep'; rate: number }
const sum = (values: number[]) => values.reduce((x, y) => x + y, 0)
export function distribute(total: number, weights: number[], lo: number[], hi: number[]) {
  if (
    !Number.isSafeInteger(total) ||
    total < sum(lo) ||
    total > sum(hi) ||
    weights.some((v, i) => !Number.isFinite(v) || v <= 0 || hi[i] < lo[i])
  )
    throw Error('durationLimit')
  // Find the common scale of the constrained shares, then assign fractional remainders in input order.
  let a = 0,
    b = total / Math.min(...weights)
  const alloc = (f: number) => weights.map((w, i) => Math.max(lo[i], Math.min(hi[i], w * f)))
  for (let i = 0; i < 64; i++) {
    const mid = (a + b) / 2
    if (sum(alloc(mid)) <= total) a = mid
    else b = mid
  }
  const exact = alloc(a),
    frames = exact.map(Math.floor)
  let left = total - sum(frames)
  const order = exact.map((v, i) => ({ i, rem: v - frames[i] })).sort((x, y) => y.rem - x.rem || x.i - y.i)
  for (const { i } of order)
    if (left > 0 && frames[i] < hi[i]) {
      frames[i]++
      left--
    }
  if (left) throw Error('durationLimit')
  return frames
}
export function matchDuration(items: Limit[], target: number, s: Match) {
  if (
    !items.length ||
    !(
      s.min <= s.max &&
      s.min >= 0.01 &&
      s.max <= 100 &&
      s.minimum >= 1 &&
      s.maximum >= s.minimum &&
      target >= 1 &&
      Number.isInteger(target)
    )
  )
    throw Error('durationLimit')
  const result: Allocation[] = items.map((i) => ({ frames: i.frames, rate: 1, method: 'keep' }))
  const priority =
    s.strategy === 'balanced'
      ? (['image', 'speed'] as const)
      : s.strategy === 'custom'
        ? s.priority
        : [s.strategy]
  let delta = target - sum(items.map((i) => i.frames))
  for (const method of priority) {
    const subset = items
      .map((item, i) => ({ item, i }))
      .filter(({ item: x }) => !x.locked && x.image === (method === 'image'))
    if (!subset.length) continue
    const weights: number[] = [],
      lo: number[] = [],
      hi: number[] = []
    let before = 0
    for (const { item: x, i } of subset) {
      const limits =
        method === 'speed'
          ? [Math.ceil(x.source / s.max - 1e-8), Math.floor(x.source / s.min + 1e-8)]
          : method === 'image'
            ? [1, 1e9]
            : method === 'trim'
              ? [1, Math.floor(x.available)]
              : [Math.ceil(x.source / result[i].rate), 1e9]
      let mn = Math.max(s.minimum, x.min ?? 1, limits[0]),
        mx = Math.min(s.maximum, x.max ?? 1e9, limits[1])
      if (mx < mn) {
        if (s.strategy !== 'custom') throw Error('durationLimit')
        mn = mx = result[i].frames
      }
      lo.push(mn)
      hi.push(mx)
      before += result[i].frames
      const w = x.weight ?? 1
      weights.push(
        s.allocation === 'equal'
          ? 1
          : s.allocation === 'ratio'
            ? x.frames
            : s.allocation === 'custom'
              ? w
              : s.allocation === 'weighted'
                ? x.source * w
                : s.allocation === 'minimum'
                  ? result[i].frames
                  : x.source
      )
    }
    const total = Math.max(sum(lo), Math.min(sum(hi), before + delta))
    const frames = distribute(total, weights, lo, hi)
    subset.forEach(({ i, item: x }, j) => {
      const n = frames[j]
      if (n !== result[i].frames || method === 'speed')
        result[i] = {
          frames: n,
          method,
          rate:
            method === 'speed' ? x.source / n : method === 'hold' || method === 'loop' ? result[i].rate : 1
        }
    })
    delta -= total - before
    if (!delta) break
  }
  return { result, delta }
}
