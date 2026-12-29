import { usePreferencesStore } from '../stores/preferences'
import { begin } from './work'
import { tap } from '../fx/tap'
import { get, listen, set as setMixer } from '../mixer/session'
import { mediaRevision } from '../../../shared/duck/model'
import { boardFor } from '../../../shared/mixer/board'
import { create } from 'zustand'
import { active, sequenceSettings, type Project } from '../../../shared/project'
import {
  frameToSample,
  bounds,
  scheduleAudioPlayback,
  synchronizeAudioVideo
} from '../../../shared/audio/clock'
import { isSound, roleOf } from '../../../shared/audio/model'
import type { Reply, Request } from '../../../shared/audio/ipc'
import { gainToDb } from '../../../shared/audio/dsp'
import { program, range, type State } from '../preview/transport'
import { useSelectionStore } from '../stores/editor'

export const useAudio = create(() => ({
  tapRate: 0,
  live: undefined as Float32Array | undefined,
  meters: undefined as Reply['meters'],
  startMs: 0,
  underruns: 0,
  deviceRate: 0,
  solo: '',
  cursor: -1,
  playing: false,
  limit: null as null | [number, number],
  scrub: false,
  scrubMs: 100,
  scrubVolume: 0.4,
  filter: 'all',
  scale: 3,
  split: true,
  rms: true,
  visible: true,
  post: true,
  version: 0
}))
export async function send(q: Request, measurement: 'master' | 'loudness' = 'loudness'): Promise<Reply> {
  const kind =
    q.op === 'loudness'
      ? measurement
      : q.op === 'duck'
        ? 'duck'
        : q.op === 'analyse'
          ? 'analysis'
          : q.op === 'cache' && q.action !== 'info'
            ? 'wave'
            : q.op === 'fxInput' && q.summarize
              ? 'noise'
              : undefined
  const token = 'token' in q ? q.token : ''
  const task = kind ? begin(kind, () => void send({ op: 'cancel', token })) : undefined
  const update = (x: { token: string; progress: number }) => {
    if (x.token === token) task?.update(x.progress)
  }
  const off =
    q.op === 'loudness'
      ? window.studio?.onMeter?.(update)
      : q.op === 'duck'
        ? window.studio?.onDuck?.(update)
        : undefined
  try {
    const r: Reply = (await window.studio?.audio(q)) ?? { error: 'engine' }
    task?.finish(r.cancelled ? 'cancelled' : r.error ? 'failed' : 'completed', r.error)
    return r
  } catch {
    task?.finish('failed', 'processing')
    return { error: 'processing' }
  } finally {
    off?.()
  }
}
export function inputs(p: Project, first: number, count: number, filter = 'all', realtime = false) {
  const seq = active(p),
    settings = sequenceSettings(p),
    sel = useSelectionStore.getState()
  const tracks = seq.tracks.filter((t) => t.kind === 'audio' && t.enabled !== false)
  let board =
    get().preview ??
    (seq.autoMix?.config.enabled ||
    seq.mixer ||
    seq.mastering ||
    get().open ||
    tracks.some(
      (t) =>
        t.strip || (t.volume ?? 0) < -60 || t.clips.some((c) => c.type === 'audio' && c.audio.rack?.length)
    )
      ? boardFor(seq)
      : undefined)
  if (board?.autoMix && seq.autoMix?.mediaRevision && seq.autoMix.mediaRevision !== mediaRevision(p))
    board = { ...board, autoMix: undefined }
  const solo = !board && tracks.some((t) => t.solo)
  const selected = sel.clipId ?? undefined
  const focus =
    tracks.find((t) => t.clips.some((c) => c.id === selected))?.id ?? sel.trackIds[0] ?? tracks[0]?.id
  const items: Extract<Request, { op: 'mix' }>['items'] = []
  for (const { clips, ...track } of tracks) {
    if (
      (!board && track.muted) ||
      (solo && !track.solo) ||
      (filter === 'track' && track.id !== focus) ||
      (filter === 'voice' && roleOf(track) !== 'narration')
    )
      continue
    for (const clip of clips) {
      if (!isSound(clip) || clip.audio.muted || !clip.enabled) continue
      const { start, end } = bounds(clip, settings)
      if (start < first + count && end > first)
        items.push({
          clip: get().clipPreview?.has(clip.id)
            ? { ...clip, audio: { ...clip.audio, rack: get().clipPreview!.get(clip.id) } }
            : clip,
          track: { ...track, kind: 'audio' }
        })
    }
  }
  if (realtime && usePreferencesStore.getState().skipEffects && !get().preview) {
    if (board)
      board = {
        ...board,
        channels: board.channels.map((c) => ({
          ...c,
          inserts: c.inserts.map((f) => ({ ...f, bypass: true }))
        }))
      }
    for (const item of items)
      if (item.clip.type === 'audio' && item.clip.audio.rack)
        item.clip = { ...item.clip, audio: { ...item.clip.audio, rack: undefined } }
  }
  return { board, stage: get().stage, items, selected, solo: focus, settings }
}
type Node = {
  live?: Float32Array
  node: AudioBufferSourceNode
  at: number
  meters: Reply['meters']
  windows: Reply['windows']
}
const set = useAudio.setState
export class Scheduler {
  private project?: Project
  private disconnect?: () => void
  update(p: Project) {
    this.project = p
  }
  private ctx?: AudioContext
  private master?: GainNode
  private nodes = new Set<Node>()
  private timer = 0
  private key = ''
  private anchor = 0
  private base = 0
  private speed = 1
  private hz = 48000
  private running = false
  private device = () => {
    if (get().monitor.sink) setMixer({ deviceError: true })
    this.stop()
    program.pause()
    void this.ctx?.close()
    this.ctx = undefined
  }
  constructor() {
    navigator.mediaDevices?.addEventListener('devicechange', this.device)
  }
  dispose() {
    this.stop()
    navigator.mediaDevices?.removeEventListener('devicechange', this.device)
    void this.ctx?.close()
    this.ctx = undefined
  }
  stop() {
    if (this.key) void send({ op: 'cancel', token: this.key })
    this.key = ''
    clearTimeout(this.timer)
    this.running = false
    const now = this.ctx?.currentTime ?? 0
    this.master?.gain.cancelScheduledValues(now)
    this.master?.gain.setTargetAtTime(0, now, 0.001)
    for (const { node } of this.nodes) {
      node.stop(now + 0.005)
      node.onended = () => node.disconnect()
    }
    this.nodes.clear()
    const disconnect = this.disconnect
    this.disconnect = undefined
    if (disconnect) window.setTimeout(disconnect, 15)
    const old = this.master
    if (old) window.setTimeout(() => old.disconnect(), 15)
    this.master = undefined
    set({ playing: false, tapRate: 0, live: undefined, meters: undefined, cursor: -1 })
  }
  volume(s: State) {
    if (this.master && this.ctx)
      this.master.gain.setTargetAtTime(s.muted ? 0 : s.volume / 100, this.ctx.currentTime, 0.004)
  }
  levels() {
    const m = useAudio.getState().meters?.mix
    const v = this.master?.gain.value ?? 0
    return m ? [gainToDb(m.left * v), gainToDb(m.right * v)] : []
  }
  sample() {
    return this.running && this.ctx
      ? Math.max(
          this.base,
          synchronizeAudioVideo(this.ctx.currentTime, this.base, this.hz, this.anchor, this.speed)
        )
      : undefined
  }
  async play(p: Project, s: State, preview?: { first: number; end: number; reverse: boolean }) {
    this.stop()
    const token = (this.key = crypto.randomUUID()),
      start = performance.now()
    const ctx = (this.ctx ??= new AudioContext({ latencyHint: 'interactive' }))
    if (ctx.state !== 'running') await ctx.resume()
    if (this.key !== token) return false
    const master = (this.master = ctx.createGain())
    this.project = p
    const off = listen(ctx, master)
    const detach =
      get().watch && !preview
        ? tap(ctx, master, (data) => {
            if (this.key === token) set({ live: data, tapRate: ctx.sampleRate })
          })
        : undefined
    this.disconnect = () => {
      detach?.()
      off()
    }
    master.gain.value = s.muted ? 0 : (s.volume / 100) * (preview ? useAudio.getState().scrubVolume : 1)
    const hz = (this.hz = sequenceSettings(p).sampleRate),
      speed = (this.speed = preview ? 1 : s.speed)
    const limit = useAudio.getState().limit
    const at = (frame: number) => frameToSample(frame, s.rate, hz)
    const first = (this.base = preview?.first ?? Math.max(at(s.frame), limit?.[0] ?? 0))
    const end = preview?.end ?? Math.min(at(range(s)[1]), limit?.[1] ?? Infinity)
    const tracks = active(p).tracks.filter((t) => t.kind === 'audio' && t.clips.length)
    // Keep a longer lead when the timeline contains many short cuts or concurrent stems.
    const dense =
      !preview && (tracks.length >= 8 || tracks.reduce((sum, t) => sum + t.clips.length, 0) >= 100)
    const live = get().open && !preview
    const lead = live ? (dense ? 0.42 : 0.18) : dense ? 4 : 1.5
    const chunk = preview ? 1 : live ? (dense ? 0.3 : 0.2) : dense ? 2 : 0.5
    let next = first
    const fill = async () => {
      if (this.key !== token || next >= end) return
      if (this.running && scheduleAudioPlayback(next, first, hz, this.anchor, speed) > ctx.currentTime + lead)
        return
      const count = Math.min(end - next, Math.round(hz * chunk))
      const current = active(this.project ?? p).autoMix
      const warm =
        current?.config.enabled && ['internal', 'external'].includes(current.config.mode)
          ? Math.ceil(
              34 +
                (current.config.holdMs + 10 * current.config.releaseMs + 8 * current.config.attackMs) / 1000
            )
          : 8
      const q = await send({
        op: 'mix',
        watch: get().watch,
        token,
        start: next,
        count,
        ...inputs(
          this.project ?? p,
          next - Math.min(next, hz * warm),
          count + Math.min(next, hz * warm) + hz,
          preview ? useAudio.getState().filter : undefined,
          true
        )
      })
      if (this.key !== token) return
      if (!q.pcm) throw Error(q.error ?? 'audio')

      const pcm = q.pcm,
        buf = ctx.createBuffer(2, count, hz)
      for (let ch = 0; ch < 2; ch++) {
        const dst = buf.getChannelData(ch)
        for (let i = 0; i < count; i++) {
          const n = preview?.reverse ? count - 1 - i : i
          const fade = preview ? Math.min(1, i / (hz * 0.003), (count - 1 - i) / (hz * 0.003)) : 1
          dst[i] = pcm[2 * n + ch] * fade
        }
      }
      if (!this.running) {
        this.anchor = ctx.currentTime + 0.012
        this.running = true
        set({ deviceRate: ctx.sampleRate, startMs: performance.now() - start, playing: true })
      }
      const time = scheduleAudioPlayback(next, first, hz, this.anchor, speed)
      const delay = Math.max(0, ctx.currentTime - time)
      if (delay > 0.002) set((x) => ({ underruns: x.underruns + 1 }))
      const node = ctx.createBufferSource(),
        record = {
          live: live && get().watch ? q.pcm.slice(-65536) : undefined,
          node,
          at: time,
          meters: q.meters,
          windows: q.windows
        }
      node.buffer = buf
      node.playbackRate.value = speed
      node.connect(master)
      node.onended = () => {
        node.disconnect()
        this.nodes.delete(record)
        if (preview && this.key === token) this.stop()
      }
      if (delay * speed < count / hz) {
        this.nodes.add(record)
        node.start(Math.max(time, ctx.currentTime), delay * speed)
      } else node.disconnect()
      next += count
    }
    if (end <= first) return false
    await fill()
    let filling = false
    const pump = () => {
      if (this.key !== token) return
      const sample = this.sample()!
      const audible = [...this.nodes].filter((x) => x.at <= ctx.currentTime).at(-1)
      const pos = audible ? (ctx.currentTime - audible.at) * speed : 0
      const offset = preview?.reverse ? (audible?.node.buffer?.duration ?? 0) - pos : pos
      set({
        ...(useAudio.getState().tapRate ? {} : { live: audible?.live }),
        meters: audible?.windows?.[Math.floor(offset * 10)] ?? audible?.meters,
        cursor: sample
      })
      if (sample >= end && !preview && limit) {
        program.pause()
        return
      }
      if (!filling && next < end) {
        filling = true
        void fill()
          .catch(() => {
            if (this.key === token) {
              this.stop()
              program.set({ notice: 'audioError' })
              program.pause()
            }
          })
          .finally(() => {
            filling = false
          })
      }
      if (this.key === token) this.timer = window.setTimeout(pump, 35)
    }
    pump()
    return this.key === token
  }
}
let scrub: Scheduler | undefined
export function stopScrub() {
  scrub?.dispose()
  scrub = undefined
}
export function audition(p: Project, first: number, reverse: boolean, end?: number) {
  if (program.get().playing) return
  const count = Math.round((sequenceSettings(p).sampleRate * useAudio.getState().scrubMs) / 1000)
  const lo = Math.max(0, first - (reverse ? count : 0))
  scrub ??= new Scheduler()
  void scrub
    .play(p, program.get(), { first: lo, end: end ?? lo + count, reverse })
    .catch(() => program.set({ notice: 'audioError' }))
}
