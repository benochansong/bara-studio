import { create } from 'zustand'
import type { FrameRate, MediaAsset } from '../../../shared/project'
import type { Key } from '../i18n'
import { clamp, clampFrame } from '../features/time'

export type MonitorId = 'source' | 'program'
export type Phase =
  'idle' | 'loading' | 'ready' | 'playing' | 'paused' | 'seeking' | 'buffering' | 'ended' | 'error'
export type Marks = { inFrame: number | null; outFrame: number | null }
export type SourceSelection = {
  assetId: string
  sourceInFrame: number
  sourceOutFrame: number
  frameRate: FrameRate
}
export const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 4]
export type Loop = 'off' | 'entire' | 'range'
const blankMarks: Marks = { inFrame: null, outFrame: null }
const defaults = () => ({
  work: null as { startFrame: number; endFrameExclusive: number; repeat: boolean } | null,
  frame: 0,
  count: 0,
  rate: { num: 30, den: 1 } as FrameRate,
  phase: 'idle' as Phase,
  playing: false,
  started: false,
  speed: 1,
  reverse: false,
  volume: 100,
  muted: false,
  lastVolume: 100,
  loop: 'off' as Loop,
  ...blankMarks,
  request: 0,
  retry: 0,
  width: 0,
  height: 0,
  asset: null as MediaAsset | null,
  hasAudio: null as boolean | null,
  error: null as Key | null,
  notice: null as Key | null,
  picture: false,
  divisor: 1
})
export type State = ReturnType<typeof defaults>
export function range(s: State) {
  if (s.work) return [s.work.startFrame, s.work.endFrameExclusive]
  return s.loop === 'range' && s.inFrame !== null && s.outFrame !== null
    ? [s.inFrame, s.outFrame]
    : [0, s.count]
}
export class Transport {
  readonly use = create<State>(() => defaults())
  get = this.use.getState
  set = this.use.setState
  private selections = new Map<string, Marks>()
  other?: Transport
  constructor(readonly id: MonitorId) {}
  reset() {
    this.selections.clear()
    this.set(defaults())
  }
  forget(id: string) {
    this.selections.delete(id)
  }
  configure(
    asset: MediaAsset | null,
    count: number,
    rate: FrameRate,
    width: number,
    height: number,
    changed: boolean
  ) {
    const s = this.get()
    const marks = changed ? (asset && this.selections.get(asset.id)) || blankMarks : s
    const inFrame = marks.inFrame === null || !count ? null : clampFrame(marks.inFrame, count)
    const outFrame =
      marks.outFrame === null || !count ? null : clamp(marks.outFrame, (inFrame ?? 0) + 1, count)
    this.set({
      asset,
      count,
      rate,
      width,
      height,
      inFrame,
      outFrame,
      frame: changed ? 0 : clampFrame(s.frame, count),
      loop: changed || (s.loop === 'range' && (inFrame === null || outFrame === null)) ? 'off' : s.loop,
      playing: false,
      reverse: false,
      started: !changed && s.started,
      phase: count ? 'loading' : 'idle',
      error: null,
      notice: null,
      picture: false,
      hasAudio: asset?.type === 'audio' ? true : (asset?.metadata.hasAudio ?? null)
    })
  }
  selection(): SourceSelection | null {
    const { asset, count, inFrame, outFrame, rate } = this.get()
    return this.id === 'source' && asset && count
      ? { assetId: asset.id, sourceInFrame: inFrame ?? 0, sourceOutFrame: outFrame ?? count, frameRate: rate }
      : null
  }
  seek(n: number, resume = false) {
    const s = this.get()
    if (!s.count || (s.error && this.id === 'source')) return
    this.set({
      frame: clampFrame(n, s.count),
      work: resume ? s.work : null,
      phase: 'seeking',
      started: true,
      error: null,
      notice: null,
      playing: resume,
      reverse: resume && s.reverse,
      request: s.request + 1
    })
  }
  step(n: number) {
    this.seek(this.get().frame + n)
  }
  pause() {
    const s = this.get()
    if (s.playing)
      this.set({
        playing: false,
        reverse: false,
        phase: s.phase === 'playing' || s.phase === 'buffering' ? 'paused' : s.phase
      })
  }
  play(reverse = false, speed = this.get().speed) {
    const s = this.get()
    if (!s.count || s.error || (this.id === 'source' && s.asset?.type === 'image')) return
    this.other?.pause()
    const [a, b] = range(s)
    const frame =
      s.frame < a || s.frame >= b || (reverse ? s.frame === a : s.frame === b - 1)
        ? reverse
          ? b - 1
          : a
        : s.frame
    this.set({ playing: true, started: true, notice: null, speed, reverse, frame, request: s.request + 1 })
  }
  shuttle(reverse: boolean) {
    const s = this.get()
    this.play(reverse, s.playing && s.reverse === reverse ? (s.speed === 1 ? 2 : s.speed === 2 ? 4 : 1) : 1)
  }
  toggle() {
    if (this.get().playing) this.pause()
    else this.play()
  }
  stop() {
    this.seek(range(this.get())[0])
  }
  mark(which: 'in' | 'out' | 'clear') {
    const s = this.get()
    if (!s.count || s.error) return
    const marks =
      which === 'clear'
        ? blankMarks
        : {
            inFrame: which === 'in' ? s.frame : s.inFrame,
            outFrame: which === 'out' ? s.frame + 1 : s.outFrame
          }
    if (marks.inFrame !== null && marks.outFrame !== null && marks.outFrame <= marks.inFrame) {
      this.set({ notice: 'invalidRange' })
      return
    }
    if (this.id === 'source' && s.asset) this.selections.set(s.asset.id, marks)
    this.set({ ...marks, notice: null, loop: which === 'clear' && s.loop === 'range' ? 'off' : s.loop })
  }
  loop(mode?: Loop) {
    const s = this.get(),
      has = s.inFrame !== null && s.outFrame !== null
    const loop = mode ?? (s.loop === 'off' ? (has ? 'range' : 'entire') : 'off')
    if (!s.count || (!has && loop === 'range')) return
    this.set({ loop, work: null })
    if (loop === 'range' && s.playing && (s.frame < s.inFrame! || s.frame >= s.outFrame!))
      this.seek(s.inFrame!, true)
  }
  volume(value: number) {
    const volume = clamp(value, 0, 100)
    this.set({ volume, muted: !volume, lastVolume: volume || this.get().lastVolume })
  }
  mute() {
    const s = this.get()
    this.set({ muted: !s.muted, volume: s.volume || s.lastVolume })
  }
  fail(error: Key) {
    this.set({ playing: false, reverse: false, phase: 'error', error, picture: false })
  }
}
export const program = new Transport('program'),
  source = new Transport('source')
program.other = source
source.other = program
export const usePlaybackStore = program.use
