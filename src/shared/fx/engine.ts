import { envelope } from '../audio/dsp'
import type { Effect, Lane } from '../mixer/schema'
import { Equalizer } from './filters'
import { Dynamics, amp } from './dynamics'
import { Echo, Room, Convolution } from './space'
import { Motion, Color } from './creative'
import { Reducer } from './fft'
import { category, isAdvanced } from './registry'
import { latency, setParam } from './model'
export class Align {
  private ring = new Float32Array(0)
  private pos = 0
  process(x: Float32Array, frames: number) {
    if (!frames) return x
    if (this.ring.length !== frames * 2) {
      this.ring = new Float32Array(frames * 2)
      this.pos = 0
    }
    for (let i = 0; i < x.length; i++) {
      const v = x[i]
      x[i] = this.ring[this.pos]
      this.ring[this.pos] = v
      if (++this.pos === this.ring.length) this.pos = 0
    }
    return x
  }
}
function create(t: string) {
  if (!isAdvanced(t)) throw Error('effect')
  if (t === 'reduce') return new Reducer()
  if (t === 'deHum') return new Equalizer()
  switch (category(t)) {
    case 0:
    case 3:
      return new Equalizer()
    case 1:
    case 2:
      return new Dynamics()
    case 4:
      return t === 'room' ? new Room() : new Convolution()
    case 5:
      return new Echo()
    case 6:
      return new Motion()
    default:
      return new Color()
  }
}
export type Watch = { owner: string; id: string; metric: Monitor }
export type Monitor = {
  input: number
  output: number
  gr: number
  status: string
  events: number
  eventsAt?: number[]
}
class Unit {
  private dry = new Align()
  private temp = new Float32Array(0)
  private dsp
  private mix?: number
  private post?: number
  private pre?: number
  gr = 0
  constructor(
    readonly type: string,
    readonly rate: number
  ) {
    this.dsp = create(type)
  }
  process(x: Float32Array, f: Effect, hz: number, start: number, lanes: Lane[], monitor?: Monitor) {
    const prefix = 'fx/' + f.id + ':',
      automated = lanes.filter((l) => l.points.length && l.path.startsWith(prefix))
    const n = latency(f, hz),
      range = f.range
    if (this.temp.length < x.length) this.temp = new Float32Array(x.length)
    const dry = this.temp.subarray(0, x.length)
    dry.set(x)
    this.dry.process(dry, n)
    if (monitor) for (const v of x) monitor.input = Math.max(monitor.input, Math.abs(v))
    for (let i = 0; i < x.length;) {
      const at = start + (i >> 1),
        tick = Math.floor(at / 64) * 64
      const end = automated.length ? Math.min(x.length, i + 2 * (tick + 64 - at)) : x.length
      const data = i === 0 && end === x.length ? x : x.subarray(i, end)
      let fx = f
      for (const lane of automated)
        fx = setParam(
          fx,
          lane.path.slice(prefix.length),
          envelope(lane.points, (Math.max(0, tick) * lane.hz) / hz)
        )
      const pre = amp(fx.inputGainDb ?? 0),
        post = amp(fx.outputGainDb ?? 0),
        wet = fx.wet / 100
      this.pre ??= pre
      this.post ??= post
      this.mix ??= wet
      if (this.pre !== 1 || pre !== 1)
        for (let j = 0; j < data.length; j += 2) {
          this.pre += (pre - this.pre) * 0.02
          data[j] *= this.pre
          data[j + 1] *= this.pre
        }
      this.dsp.process(data, fx, hz, at)
      if (this.dsp instanceof Dynamics) {
        this.gr = this.dsp.gr
        if (monitor) {
          monitor.status = this.dsp.status
          monitor.gr = Math.max(monitor.gr, this.gr)
          monitor.events = this.dsp.events
          if (monitor.eventsAt)
            for (const sample of this.dsp.marks) {
              if (monitor.eventsAt.length >= 256) break
              monitor.eventsAt.push(at + sample - n)
            }
        }
      }
      for (let j = i; j < end; j += 2) {
        const t = (start + (j >> 1) - n) / hz
        this.mix += (wet - this.mix) * 0.02
        this.post += (post - this.post) * 0.02
        const m = range && (t < range.start || t >= range.end) ? 0 : this.mix
        x[j] = dry[j] * (1 - m) + x[j] * this.post * m
        x[j + 1] = dry[j + 1] * (1 - m) + x[j + 1] * this.post * m
      }
      i = end
    }
    if (monitor) for (const v of x) monitor.output = Math.max(monitor.output, Math.abs(v))
  }
}
export class Effects {
  private units = new Map<string, Unit>()
  process(x: Float32Array, f: Effect, hz: number, start: number, lanes: Lane[] = [], monitor?: Monitor) {
    if (x.length % 2) throw Error('stereo')
    for (let i = 0; i < x.length; i++) if (!Number.isFinite(x[i])) x[i] = 0
    if (!f.enabled || f.bypass) return
    let u = this.units.get(f.id)
    if (u?.type !== f.type || u.rate !== hz) {
      u = new Unit(f.type, hz)
      this.units.set(f.id, u)
    }
    u.process(x, f, hz, start, lanes, monitor)
    for (let i = 0; i < x.length; i++)
      if (!Number.isFinite(x[i])) {
        x[i] = 0
        this.units.delete(f.id)
      }
  }
}
export function audition(
  source: Float32Array,
  fx: Effect[],
  hz: number,
  start = 0,
  lanes: Lane[] = [],
  legacy?: (x: Float32Array, f: Effect, start: number) => void
) {
  const engine = new Effects()
  const delay = fx.reduce((a, f) => a + latency(f, hz), 0)
  const data = new Float32Array(source.length + delay * 2)
  data.set(source)
  let offset = 0
  const meters = new Map<string, Monitor>(),
    history = new Map<string, number[]>()
  for (const f of fx) {
    const monitor: Monitor = { input: 0, output: 0, gr: 0, status: '', events: 0, eventsAt: [] },
      reduction: number[] = []
    if (!isAdvanced(f.type)) {
      legacy?.(data, f, start - offset)
      continue
    }
    let max = 0
    for (let i = 0; i < data.length; i += 2048) {
      monitor.gr = 0
      engine.process(data.subarray(i, i + 2048), f, hz, start - offset + (i >> 1), lanes, monitor)
      reduction.push(monitor.gr)
      max = Math.max(max, monitor.gr)
    }
    monitor.gr = max
    history.set(f.id, reduction)
    meters.set(f.id, monitor)
    offset += latency(f, hz)
  }
  return { data: data.subarray(2 * delay), meters, history }
}
