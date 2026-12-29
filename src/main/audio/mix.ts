import { Effects, type Watch } from '../../shared/fx/engine'
import { latency, tail } from '../../shared/fx/model'
import { isAdvanced } from '../../shared/fx/registry'
import { insert, MixerEngine, type Signals } from '../../shared/mixer/engine'
import type { Stage } from '../../shared/mixer/schema'
import type { Frame } from '../../shared/mixer/meter'
import { open } from 'node:fs/promises'
import { decode, writeAudio, wavHeader, type Config } from '../time/audio'
import { frameToSample, bounds, sourceAt, type Clock } from '../../shared/audio/clock'
import { processor, type Options } from '../../shared/audio/dsp'
import { type Clip, type Track } from '../../shared/audio/model'
import type { RenderPlan } from '../../shared/render'
import { streamFor, type Sources, type Span } from '../render/plan'

export type Source = { path: string; stream: number; mono: boolean; revision?: string; duration?: number }
export type Channel = { clip: Clip; track: Track; source: Source }
export class BufferPool {
  private data = new Map<string, Float32Array>()
  bytes = 0
  hits = 0
  reads = 0
  constructor(private limit = 64 * 1024 ** 2) {}
  resize(bytes: number) {
    this.limit = bytes
    while (this.bytes > bytes && this.data.size) {
      const key = this.data.keys().next().value!
      this.bytes -= this.data.get(key)!.byteLength
      this.data.delete(key)
    }
  }
  clear() {
    this.data.clear()
    this.bytes = 0
  }
  async get(key: string, make: () => Promise<Float32Array>, signal: AbortSignal) {
    signal.throwIfAborted()
    let a = this.data.get(key)
    if (a) {
      this.hits++
      this.data.delete(key)
      this.data.set(key, a)
      return a
    }
    this.reads++
    a = await make()
    signal.throwIfAborted()
    if (a.byteLength <= this.limit && !this.data.has(key)) {
      while (this.bytes + a.byteLength > this.limit) {
        const k = this.data.keys().next().value!
        this.bytes -= this.data.get(k)!.byteLength
        this.data.delete(k)
      }
      this.data.set(key, a)
      this.bytes += a.byteLength
    }
    return a
  }
}
export type Request = {
  ff: string
  signal: AbortSignal
  clock: Clock
  hz: number
  pool: BufferPool
  options?: Options
  mixer?: MixerEngine
  meterFrames?: Frame[]
  meterPoint?: Stage
  watch?: Watch
  selected?: { id: string; pre: Float32Array }
}
export async function clipPCM(req: Request, ch: Channel, offset: number, count: number) {
  const { ff, signal, hz, clock, pool } = req,
    { clip: c, source: s } = ch
  const config: Config = {
    ff,
    hz,
    path: s.path,
    stream: s.stream,
    signal,
    speed: c.playbackRate,
    pitch: c.preservePitch
  }
  const span = bounds(c, clock, hz)
  const speed = c.playbackRate ?? 1
  const raw = !c.remap && speed === 1
  const start = Math.round(sourceAt(c, clock) * hz)
  const limit = Math.round(Math.min(c.sourceSeconds?.end ?? Infinity, s.duration ?? Infinity) * hz)
  const first = raw ? start + offset : offset
  const last = raw ? Math.min(first + count, limit) : Math.min(first + count, span.length)
  const hop = Math.round(0.012 * hz)
  const size = raw ? 8 * hz : c.remap ? Math.round((4 * hz) / hop) * hop : 4 * hz
  const result = new Float32Array(2 * count)
  for (let i = first; i < last;) {
    const base = Math.floor(i / size) * size
    const key = JSON.stringify([
      s.path,
      s.revision,
      s.stream,
      hz,
      base,
      raw
        ? null
        : [
            c.remap,
            c.sourceSeconds,
            c.sourceInFrame,
            c.sourceOutFrame,
            c.sourceRate,
            span.length,
            c.durationFrames,
            speed,
            c.preservePitch,
            clock.frameRate
          ]
    ])
    const a = await pool.get(
      key,
      async () => {
        if (raw) return decode(config, base, size)
        const n = Math.min(size, span.length - base)
        if (!c.remap) return decode(config, start + Math.round(base * speed), n)
        const block = new Float32Array(n * 2)
        await writeAudio(config, block, c, clock.frameRate.num / clock.frameRate.den, base, n)
        return block
      },
      signal
    )
    const end = Math.min(last, base + size)
    result.set(a.subarray(2 * (i - base), 2 * (end - base)), 2 * (i - first))
    i = end
  }
  return result
}
type Meter = (id: string, track: string, pcm: Float32Array, at: number) => void
type State = {
  engine: Effects
  next: number
  latency: number
  lines: Map<string, { data: Float32Array; pos: number }>
}
const clips = new WeakMap<MixerEngine, Map<string, State>>()
export async function mixBlock(
  req: Request,
  channels: Channel[],
  start: number,
  count: number,
  meter?: Meter
) {
  const m = req.mixer,
    n = m?.timing.total ?? 0
  if (m && !m.contiguous(start + n)) {
    clips.delete(m)
    if (n)
      await rawBlock(
        { ...req, selected: undefined, meterFrames: undefined, watch: undefined },
        channels,
        start,
        n
      )
  }
  return rawBlock(req, channels, start + n, count, meter)
}
async function clipBlock(req: Request, ch: Channel, lo: number, hi: number, begin: number, length: number) {
  const { hz, mixer: m } = req,
    rack = ch.clip.audio.rack!,
    id = ch.clip.id
  let map = clips.get(m!)
  if (!map) {
    map = new Map()
    clips.set(m!, map)
  }
  let state = map.get(id)
  const delay = rack.reduce((n, f) => n + latency(f, hz), 0)
  let warm = 0
  if (!state || state.next !== lo || delay !== state.latency) {
    state = { engine: new Effects(), next: lo, latency: delay, lines: new Map() }
    map.set(id, state)
    warm = delay
  }
  state.next = hi
  const first = lo - begin + delay - warm,
    count = hi - lo + warm,
    data = new Float32Array(count * 2)
  if (first < length) {
    const pcm = await clipPCM(req, ch, first, Math.min(count, length - first))
    processor(ch.clip, ch.track, hz, begin, length, ch.source.mono, { ...req.options, preFader: true })(
      pcm,
      data,
      first
    )
  }
  let at = begin + first
  for (const f of rack) {
    if (isAdvanced(f.type))
      state.engine.process(
        data,
        f,
        hz,
        at,
        [],
        req.watch?.owner === id && req.watch.id === f.id ? req.watch.metric : undefined
      )
    else
      insert(
        data,
        f,
        undefined,
        ch.source.mono,
        () => {
          let ring = state.lines.get(f.id)
          if (!ring) {
            ring = { data: new Float32Array(4 * hz + 2), pos: 0 }
            state.lines.set(f.id, ring)
          }
          return ring
        },
        hz
      )
    at -= latency(f, hz)
  }
  return data.subarray(warm * 2)
}
async function rawBlock(
  req: Request,
  channels: Channel[],
  start: number,
  count: number,
  meter?: (id: string, track: string, pcm: Float32Array, at: number) => void
) {
  const out = new Float32Array(count * 2)
  const { hz, clock, options, signal } = req
  const signals: Signals = new Map()
  const useRack = !!req.mixer && !req.mixer.board.bypass && !options?.raw && options?.clipEffects !== false
  const extension = (clip: Clip) =>
    useRack ? (clip.audio.rack?.reduce((n, f) => n + tail(f, hz), 0) ?? 0) : 0
  const pending = channels.filter(({ clip }) => {
    const b = bounds(clip, clock, hz)
    return b.end + extension(clip) > start && b.start < start + count
  })
  const states = req.mixer && clips.get(req.mixer)
  if (states?.size) {
    const ids = new Set(pending.map((ch) => ch.clip.id))
    for (const k of states.keys()) if (!ids.has(k)) states.delete(k)
  }
  // Decode in small parallel batches. Sum in track order for reproducible roundoff.
  for (let i = 0; i < pending.length; i += 4) {
    const group = await Promise.all(
      pending.slice(i, i + 4).map(async (ch) => {
        const b = bounds(ch.clip, clock, hz),
          lo = Math.max(b.start, start),
          hi = Math.min(b.end + extension(ch.clip), start + count)
        if (useRack && ch.clip.audio.rack?.length)
          return { ch, b, lo, done: true, data: await clipBlock(req, ch, lo, hi, b.start, b.length) }
        return { ch, b, lo, data: await clipPCM(req, ch, lo - b.start, hi - lo) }
      })
    )
    for (const { ch, b, lo, data, done } of group) {
      signal.throwIfAborted()
      if (req.mixer) {
        req.mixer.duck?.adjustClip(ch.clip.id, data, lo)
        let track = signals.get(ch.track.id)
        if (!track) {
          track = { data: new Float32Array(out.length), mono: ch.source.mono }
          signals.set(ch.track.id, track)
        }
        track.mono &&= ch.source.mono
        if (done) {
          for (let j = 0, k = (lo - start) * 2; j < data.length; j++, k++) track.data[k] += data[j]
          if (req.selected?.id === ch.clip.id) {
            req.selected.pre.set(data, (lo - start) * 2)
            meter?.(ch.clip.id, '', req.selected.pre, 0)
          }
          continue
        }
        const pre = processor(ch.clip, ch.track, hz, b.start, b.length, ch.source.mono, {
          ...options,
          preFader: true
        })
        pre(data, track.data, lo - b.start, lo - start)
        if (req.selected?.id === ch.clip.id) {
          pre(data, req.selected.pre, lo - b.start, lo - start)
          meter?.(ch.clip.id, '', req.selected.pre, 0)
        }
        continue
      }
      const run = processor(ch.clip, ch.track, hz, b.start, b.length, ch.source.mono, options)
      if (meter) {
        if (req.selected?.id === ch.clip.id) {
          const pre = processor(ch.clip, ch.track, hz, b.start, b.length, ch.source.mono, {
            ...options,
            preFader: true
          })
          pre(data, req.selected.pre, lo - b.start, lo - start)
        }
        const stem = new Float32Array(data.length)
        run(data, stem, lo - b.start)
        meter(ch.clip.id, ch.track.id, stem, lo - start)
        for (let j = 0, k = (lo - start) * 2; j < stem.length; j++, k++) out[k] += stem[j]
      } else run(data, out, lo - b.start, lo - start)
    }
  }
  return (
    req.mixer?.process(
      signals,
      start,
      count,
      req.meterFrames,
      req.meterPoint,
      meter ? (c, x) => meter('', c.id, x, 0) : undefined,
      req.watch
    ) ?? out
  )
}
export const enhanced = (p: RenderPlan, o: Options) =>
  !!p.mixer ||
  o.preFader ||
  o.clipEffects === false ||
  o.trackAutomation === false ||
  p.audio.some(
    ({ clip, track }) =>
      track.automation?.length ||
      !!track.pan ||
      (track.volume ?? 0) > 6 ||
      (clip.type === 'audio' &&
        (clip.audio.edit ||
          clip.audio.gainDb > 12 ||
          !!clip.audio.pan ||
          !!clip.audio.fadeIn ||
          !!clip.audio.fadeOut))
  )
export async function mixFile(
  ff: string,
  p: RenderPlan,
  files: Sources,
  span: Span,
  file: string,
  signal: AbortSignal,
  options: Options,
  pool: BufferPool
) {
  const clock = p.settings,
    hz = p.output.sample,
    r = clock.frameRate,
    at = (n: number) => frameToSample(n - p.range.start, r, hz)
  const count = at(span.end) - at(span.start),
    first = frameToSample(p.range.start, r, hz) + at(span.start)
  const channels: Channel[] = []
  const mixer = p.mixer
    ? new MixerEngine(p.mixer, hz, {
        ...options,
        mixerTap: p.mixerTap,
        ignoreSolo: p.ignoreSolo,
        includeMuted: p.includeMuted
      })
    : undefined
  if (mixer?.duck) mixer.duck.metering = false
  for (const item of mixer ? p.audio : span.items) {
    const c = item.clip
    if (c.type !== 'audio') continue
    const f = files.get(c.assetId)!,
      s = streamFor(item, f)
    channels.push({
      clip: c,
      track: item.track,
      source: {
        path: f.path,
        mono: s.channels === 1,
        stream: s.index,
        duration: s.duration ?? f.probe.duration ?? undefined
      }
    })
  }
  const handle = await open(file, 'wx')
  let peak = 0
  try {
    await handle.writeFile(wavHeader(count, hz))
    const req = { ff, signal, hz, clock, options, pool, mixer }
    for (let n = mixer?.warmStart(first) ?? first; n < first; n += hz)
      await mixBlock(req, channels, n, Math.min(first - n, hz))
    for (let i = 0; i < count; i += hz) {
      const data = await mixBlock(req, channels, first + i, Math.min(count - i, hz))
      if (p.tailFade) {
        const fade = frameToSample(p.tailFade, r, hz)
        for (let j = 0; j < data.length; j++)
          data[j] *= Math.min(1, Math.max(0, (p.samples - at(span.start) - i - (j >> 1) - 1) / fade))
      }
      for (let k = 0; k < data.length; k++) peak = Math.max(peak, Math.abs(data[k]))
      await handle.writeFile(Buffer.from(data.buffer))
    }
  } finally {
    await handle.close()
  }
  return peak
}
