import { paramValue } from '../fx/model'
import { envelope } from '../audio/dsp'
import { limits, type Channel, type Dot, type Lane } from './schema'
export function valueOf(c: Channel, path: string) {
  if (path === 'duck') return 0
  if (path.startsWith('send/')) return c.sends.find((x) => 'send/' + x.id === path)?.gainDb ?? 0
  if (path.startsWith('fx/') && path.includes(':')) {
    const f = c.inserts.find((x) => path.startsWith('fx/' + x.id + ':'))
    return f ? paramValue(f, path.slice(f.id.length + 4)) : 0
  }
  if (path.startsWith('fx/')) return c.inserts.find((x) => 'fx/' + x.id === path)?.value ?? 0
  return path === 'fader'
    ? c.faderDb
    : path === 'input'
      ? c.inputGainDb
      : path === 'pan'
        ? c.pan
        : path === 'balance'
          ? c.balance
          : path === 'mute'
            ? Number(c.muted)
            : c.width
}
export function dot(sample: number, valueDb: number, mode: Dot['mode'] = 'linear'): Dot {
  return { sample: Math.round(sample), valueDb, id: crypto.randomUUID(), mode }
}
export function putLane(c: Channel, path: string, hz: number, dots: Dot[]): Channel {
  const [lo, hi] = limits(path, c)
  const points = [
    ...new Map(dots.map((d) => [d.sample, { ...d, valueDb: Math.max(lo, Math.min(hi, d.valueDb)) }])).values()
  ].sort((a, b) => a.sample - b.sample)
  const lanes = c.lanes.filter((l) => l.path !== path)
  if (points.length) lanes.push({ hz, path, points })
  return { ...c, lanes }
}
export function simplify(points: Dot[], tolerance = 0.05) {
  const result: Dot[] = []
  for (const q of points) {
    const a = result.at(-2),
      p = result.at(-1)
    if (
      a &&
      p &&
      a.mode === 'linear' &&
      p.mode === 'linear' &&
      Math.abs(envelope([a, q], p.sample) - p.valueDb) <= tolerance
    )
      result.pop()
    result.push(q)
  }
  return result
}
export function written(c: Channel, path: string, hz: number, data: Dot[], release: boolean) {
  if (!data.length) return c
  const l: Lane | undefined = c.lanes.find((x) => x.path === path)
  const prior = l?.points.map((x) => ({ ...x, sample: Math.round((x.sample * hz) / l.hz) })) ?? []
  const from = data[0].sample,
    to = data[data.length - 1].sample
  const before = (n: number) => (prior.length ? envelope(prior, n) : valueOf(c, path))
  const guards: Dot[] = []
  if (from > 0) guards.push(dot(from - 1, before(from - 1)))
  if (release) guards.push(dot(to + 1, before(to + 1)))
  return putLane(c, path, hz, [
    ...prior.filter((p) => p.sample < from || p.sample > to),
    ...guards,
    ...simplify(data)
  ])
}
