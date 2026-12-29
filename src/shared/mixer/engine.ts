import { Effects, Align, type Watch } from '../fx/engine'
import { isAdvanced } from '../fx/registry'
import { latency } from '../fx/model'
import { latencyPlan } from './routing'
import type { Board, Channel, Effect, Stage, Tap } from './schema'
import { AutoDuckingEngine, live } from '../duck/runtime'
import { processingGraph, soloPolicy, tailSamples, type Graph } from './routing'
import { envelope, panGains, type Options } from '../audio/dsp'
import { level, type Frame } from './meter'
export const gain = (db: number) => (db <= -120 ? 0 : 10 ** (db / 20))
type Block = Float32Array
type Ring = { data: Block; pos: number }
export type Signals = Map<string, { data: Block; mono: boolean }>
export type MixOptions = Options & { includeMuted?: boolean; ignoreSolo?: boolean; mixerTap?: Tap }
type Reader = (n: number) => number
const curve = (c: Channel, path: string, start: number, hz: number, enabled: boolean): Reader | undefined => {
  const lane = enabled && c.mode !== 'off' && c.lanes.find((l) => l.path === path)
  if (!lane || !lane.points.length) return
  return (n) => envelope(lane.points, ((n + start) * lane.hz) / hz)
}
export function evaluate(c: Channel, path: string, n: number, hz: number, value: number) {
  return curve(c, path, 0, hz, true)?.(n) ?? value
}
function multiply(x: Block, db: number, read?: Reader) {
  if (!read && db === 0) return
  const k = gain(db)
  for (let i = 0; i < x.length; i += 2) {
    const v = read ? gain(read(i / 2)) : k
    x[i] *= v
    x[i + 1] *= v
  }
}
function sum(x: Block, y: Block) {
  for (let i = 0; i < x.length; i++) y[i] += x[i]
}
export function spatial(
  x: Block,
  pan: number,
  balance: number,
  width: number,
  mono = false,
  read?: Reader,
  bal?: Reader,
  wide?: Reader,
  c?: Channel
) {
  if (!pan && !balance && width === 100 && !read && !bal && !wide && !c?.dual && !c?.phaseInvert && !c?.swap)
    return
  const dl = (c?.left ?? -100) + 100,
    dr = (c?.right ?? 100) + 100
  const ll = Math.cos((dl * Math.PI) / 400),
    lr = Math.sin((dl * Math.PI) / 400),
    rl = Math.cos((dr * Math.PI) / 400),
    rr = Math.sin((dr * Math.PI) / 400)
  const inv = c?.phaseInvert ? -1 : 1
  const fixed = panGains(pan, mono)
  for (let i = 0; i < x.length; i += 2) {
    const a = x[i],
      b = x[i + 1],
      mid = (a + b) * 0.5,
      side = (a - b) * ((wide ? wide(i / 2) : width) / 200) * (c?.swap ? -1 : 1)
    const left = mid + side,
      right = mid - side
    const l = c?.dual ? ll * left + rl * right : left,
      r = c?.dual ? lr * left + rr * right : right
    const p = read ? panGains(read(i / 2), mono) : fixed
    const t = (bal ? bal(i / 2) : balance) / 100
    x[i] = l * inv * (1 - Math.max(0, t)) * p[0]
    x[i + 1] = r * inv * (1 + Math.min(0, t)) * p[1]
  }
}
export function insert(
  x: Block,
  f: Effect,
  read: Reader | undefined,
  mono: boolean,
  ring: () => Ring,
  hz: number
) {
  if (!f.enabled || f.bypass || !f.wet) return
  const original = f.wet === 100 ? undefined : x.slice()
  switch (f.type) {
    case 'gain':
      multiply(x, f.value, read)
      break
    case 'pan':
      spatial(x, f.value, 0, 100, mono, read)
      break
    case 'balance':
      spatial(x, 0, f.value, 100, false, undefined, read)
      break
    case 'width':
      spatial(x, 0, 0, f.value, false, undefined, undefined, read)
      break
    case 'invert':
      for (let i = 0; i < x.length; i++) if ((read?.(i >> 1) ?? f.value) >= 0.5) x[i] = -x[i]
      break
    case 'delay': {
      const line = ring(),
        v = line.data
      for (let i = 0; i < x.length; i += 2) {
        const delay = 2 * Math.round(((read?.(i / 2) ?? f.value) * hz) / 1000)
        const j = (line.pos + v.length - delay) % v.length
        v[line.pos] = x[i]
        v[line.pos + 1] = x[i + 1]
        x[i] = v[j]
        x[i + 1] = v[j + 1]
        line.pos = (line.pos + 2) % v.length
      }
    }
  }
  if (original) {
    const wet = f.wet / 100
    for (let j = 0; j < x.length; j++) x[j] = x[j] * wet + original[j] * (1 - wet)
  }
}
export type Sink = (c: Channel, x: Block) => void
export class MixerEngine {
  graph: Graph
  tail: number
  private lines = new Map<string, Ring>()
  private units = new Map<string, Effects>()
  private aligns = new Map<string, Align>()
  timing: ReturnType<typeof latencyPlan>
  observe?: Sink
  duck?: AutoDuckingEngine
  private configure(b: Board) {
    this.duck =
      b.autoMix?.config.enabled && !this.settings.raw && !b.bypass && this.settings.trackAutomation !== false
        ? new AutoDuckingEngine(b.autoMix, this.hz)
        : undefined
    return processingGraph(this.duck ? b : { ...b, autoMix: undefined })
  }
  private warm() {
    const p = this.duck?.p
    return p && live(p)
      ? Math.ceil((this.hz * (p.config.holdMs + 10 * p.config.releaseMs + 8 * p.config.attackMs)) / 1000)
      : p?.config.selective && p.config.selective !== 'full'
        ? this.hz
        : 0
  }
  private measure(g: Graph) {
    return latencyPlan(
      g,
      (c) =>
        this.settings.raw || this.board.bypass || c.bypass
          ? 0
          : c.inserts.reduce((n, f) => n + latency(f, this.hz), 0),
      this.duck?.end.bind(this.duck)
    )
  }
  private align(id: string, x: Block, n: number) {
    if (!n) return x
    let a = this.aligns.get(id)
    if (!a) {
      a = new Align()
      this.aligns.set(id, a)
    }
    return a.process(x.slice(), n)
  }
  contiguous(start: number) {
    return this.next === start
  }
  private next = -1
  private outputIds?: Set<string>
  private policy
  constructor(
    public board: Board,
    readonly hz: number,
    readonly settings: MixOptions = {}
  ) {
    this.graph = this.configure(board)
    this.timing = this.measure(this.graph)
    this.tail = board.bypass
      ? 0
      : this.warm() + tailSamples(this.graph, hz) + Math.ceil((board.clipTail ?? 0) * hz)
    this.policy = soloPolicy(this.graph, settings.ignoreSolo)
    const tap = settings.mixerTap
    if (tap && new Set(tap.ids).size !== tap.ids.length) throw Error('duplicate')
    if (
      tap?.ids.length &&
      tap.ids.some((id) => tap.ids.some((other) => other !== id && this.dependsOn(id, other)))
    )
      throw Error('duplicate')
    if (tap && tap.ids.some((id) => !this.graph.nodes.has(id))) throw Error('missing')
    if (tap)
      this.outputIds = new Set(
        tap.ids.map((id) => {
          const c = this.graph.nodes.get(id)!
          return tap.stage === 'master'
            ? 'MASTER'
            : tap.stage === 'postBus' && c.type === 'track'
              ? c.output!
              : id
        })
      )
    if (this.outputIds)
      for (const id of this.outputIds)
        for (const other of this.outputIds)
          if (other !== id && this.dependsOn(id, other)) throw Error('duplicate')
  }
  private dependsOn(id: string, other: string, visited = new Set<string>()): boolean {
    if (visited.has(id)) return false
    visited.add(id)
    return this.graph.incoming.get(id)?.some((x) => x === other || this.dependsOn(x, other, visited)) ?? false
  }
  // All spectral hop sizes divide 4096. Keep the original frame grid when seeking.
  warmStart(n: number) {
    const first = Math.max(0, n - this.tail)
    return this.tail ? first - (first % 4096) : first
  }
  needsWarmup(n: number) {
    return this.next !== n + this.timing.total && this.tail > 0
  }
  update(b: Board) {
    if (JSON.stringify(b) === JSON.stringify(this.board)) return
    const g = this.configure(b)
    const topology = (c: Channel) => [
      c.id,
      c.output,
      c.enabled,
      c.bypass,
      c.sends.map((x) => x.target),
      c.inserts.map((f) => [f.id, f.type, f.enabled, f.bypass, latency(f, this.hz)])
    ]
    if (
      b.autoMix ||
      this.board.autoMix ||
      b.bypass !== this.board.bypass ||
      JSON.stringify(b.channels.map(topology)) !== JSON.stringify(this.board.channels.map(topology))
    ) {
      this.lines.clear()
      this.next = -1
      this.graph = g
    } else this.graph.nodes = g.nodes
    this.board = b
    this.timing = this.measure(g)
    this.tail = b.bypass ? 0 : this.warm() + tailSamples(g, this.hz) + Math.ceil((b.clipTail ?? 0) * this.hz)
    this.policy = soloPolicy(g, this.settings.ignoreSolo)
  }
  process(
    signals: Signals,
    start: number,
    count: number,
    meters?: Frame[],
    monitor: Stage = 'postPan',
    onOutput?: Sink,
    watch?: Watch
  ) {
    const { graph, hz, settings: o, policy } = this
    if (start !== this.next) {
      this.lines.clear()
      this.units.clear()
      this.aligns.clear()
      this.duck?.reset()
    }
    this.duck?.begin()
    this.next = start + count
    const out = new Float32Array(count * 2)
    const buses = new Map<string, Block>()
    const buffer = (id: string) => {
      let data = buses.get(id)
      if (!data) {
        data = new Float32Array(out.length)
        buses.set(id, data)
      }
      return data
    }
    const tap = o.mixerTap
    for (const id of graph.order) {
      const c = graph.nodes.get(id)!,
        src = signals.get(id)
      const main = c.type === 'master'
      if (
        !c.enabled ||
        !policy.allows(id) ||
        (!main &&
          (!this.duck || (!live(this.duck.p) && this.duck.p.config.selective === 'full')) &&
          !src &&
          !buses.has(id) &&
          !this.timing.total &&
          !c.inserts.some((f) => f.type === 'delay' || isAdvanced(f.type)))
      )
        continue
      const x = src?.data ?? buffer(id)
      const auto = o.trackAutomation !== false && !o.raw
      let shift = Math.max(0, ...(graph.incoming.get(id) ?? []).map((k) => this.timing.end.get(k)!))
      const read = (path: string) => curve(c, path, start - shift, hz, auto)
      const routeSignal = (target: string, block: Block) => {
        const key = JSON.stringify([id, target])
        sum(this.align(key, block, this.timing.compensation.get(key) ?? 0), buffer(target))
      }
      const muted = c.muted && !o.includeMuted

      const blocked = muted
      const request = this.outputIds?.has(id) ? tap?.stage : undefined
      const point = (stage: Stage) => {
        const post = stage === 'postPan'
        if (
          meters &&
          (main ? post : monitor === stage || (post && (monitor === 'master' || monitor === 'postBus')))
        ) {
          const step = hz / 10
          for (let n = 0; n < meters.length; n++)
            meters[n][id] = level(x, 2 * n * step, Math.min(x.length, 2 * (n + 1) * step))
        }
        if (!blocked && (request === stage || (post && (request === 'postBus' || request === 'master'))))
          sum(this.align('tap/' + id, x, this.timing.total - shift), out)
      }
      if (blocked) x.fill(0)
      point('preGain')
      if (!o.raw) multiply(x, c.inputGainDb, read('input'))
      point('postGain')
      point('preFX')
      if (!o.raw && !this.board.bypass && !c.bypass)
        for (const fx of c.inserts) {
          if (isAdvanced(fx.type)) {
            let engine = this.units.get(id)
            if (!engine) {
              engine = new Effects()
              this.units.set(id, engine)
            }
            engine.process(
              x,
              fx,
              hz,
              start - shift,
              auto ? c.lanes : [],
              watch?.owner === id && watch.id === fx.id ? watch.metric : undefined
            )
            shift += latency(fx, hz)
            continue
          }
          insert(
            x,
            fx,
            read('fx/' + fx.id),
            !!src?.mono,
            () => {
              const key = JSON.stringify([id, fx.id])
              let line = this.lines.get(key)
              if (!line) {
                if (this.lines.size >= 128) throw Error('depth')
                line = { data: new Float32Array(4 * hz + 2), pos: 0 }
                this.lines.set(key, line)
              }
              return line
            },
            hz
          )
        }
      const mute = o.includeMuted ? undefined : read('mute')
      if (blocked) x.fill(0)
      if (mute) for (let i = 0; i < x.length; i += 2) if (mute(i / 2) >= 0.5) x[i] = x[i + 1] = 0
      if (this.duck) {
        this.duck.process(id, x, start, shift, this.timing.end, this.align.bind(this))
        shift = this.timing.end.get(id)!
        if (blocked) x.fill(0)
      }
      if (
        auto &&
        !this.duck?.p.generatedEnvelopes.some((e) => e.targetTrackId === id && e.enabled) &&
        !this.duck?.p.duckingRelationships.some((l) => l.target === id && this.duck && live(this.duck.p))
      )
        multiply(x, 0, read('duck'))
      point('postFX')
      point('preFader')
      const route = (mode: 'pre' | 'post') => {
        if (blocked) return
        for (const s of c.sends) {
          if (!s.enabled || s.muted || s.mode !== mode || !policy.edge(id, s.target)) continue
          const v = x.slice()
          multiply(v, s.gainDb, read('send/' + s.id))
          spatial(v, s.pan, 0, 100)
          routeSignal(s.target, v)
        }
      }
      route('pre')
      if (!o.raw && !(o.preFader && c.type === 'track')) {
        if (c.mode !== 'off' && auto && c.automation?.length) {
          const pts = c.automation,
            scale = (c.automationHz ?? hz) / hz
          multiply(x, 0, (n) => envelope(pts, (start - shift + n) * scale))
        }
        if (o.trackGain !== false || c.type !== 'track') multiply(x, c.faderDb, read('fader'))
      }
      point('postFader')
      if (!o.raw && !(o.preFader && c.type === 'track'))
        spatial(x, c.pan, c.balance, c.width, !!src?.mono, read('pan'), read('balance'), read('width'), c)
      if (main && this.board.mastering && !this.board.bypass && !o.raw) multiply(x, this.board.mastering.gain)
      point('postPan')
      if (this.observe) this.observe(c, this.align('observe/' + id, x, this.timing.total - shift))
      onOutput?.(c, x)
      route('post')
      if (c.output && policy.edge(id, c.output)) routeSignal(c.output, x)
      if (main && !tap?.ids.length) out.set(x)
    }
    for (const v of out) if (!Number.isFinite(v)) throw Error('nonfinite')
    return out
  }
}
