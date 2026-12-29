import { create } from 'zustand'
import { program } from '../preview/transport'
import { type Item, type Prefs, seconds } from '../../../shared/library/model'
export const usePlayer = create(() => ({
  playing: false,
  id: '',
  current: 0,
  volume: 0.55,
  muted: false,
  loop: false,
  from: 0,
  to: 0,
  error: '',
  waiting: false
}))
const set = usePlayer.setState,
  get = usePlayer.getState
let token = 0,
  ctx: AudioContext | undefined,
  master: GainNode | undefined,
  timer = 0,
  dimmed: number | undefined
const sources = new Set<AudioBufferSourceNode>()
function output() {
  return (ctx ??= new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' }))
}
// A cold AudioContext can block Chromium's UI thread while the system
// discovers devices. Request that discovery asynchronously, without reading
// any device labels or requesting capture permission.
let preparing: Promise<void> | undefined
export function prepareAudition() {
  let disposed = false
  preparing = (async () => {
    try {
      await navigator.mediaDevices?.enumerateDevices()
      if (!disposed)
        void output()
          .resume()
          .catch(() => {})
    } catch {
      // Retry on explicit playback if initialization was unavailable.
    }
  })()
  return () => {
    disposed = true
    preparing = undefined
    release()
  }
}
export function volume(patch: Partial<ReturnType<typeof get>>) {
  set(patch)
  if (master && ctx) master.gain.setTargetAtTime(get().muted ? 0 : get().volume, ctx.currentTime, 0.006)
}
export function stop(reset = false) {
  token++
  window.clearInterval(timer)
  for (const src of sources) {
    src.onended = null
    src.stop()
    src.disconnect()
  }
  sources.clear()
  if (dimmed !== undefined) {
    if (program.get().volume === dimmed * 0.25) program.set({ volume: dimmed })
    dimmed = undefined
  }
  set({ playing: false, waiting: false, ...(reset ? { current: get().from } : {}) })
}
export function release() {
  stop(true)
  void ctx?.close()
  master = undefined
  ctx = undefined
}
export function choose(a?: Item) {
  if (get().id === a?.id) return
  stop()
  set({ id: a?.id ?? '', current: 0, from: 0, to: 0, error: '' })
}
export function mark(side: 'from' | 'to', at = get().current) {
  if (side === 'from') set({ from: at, to: get().to > at ? get().to : 0 })
  else if (at > get().from) set({ to: at })
}
export function seek(a: Item, policy: Prefs['policy'], seconds: number, scrub = false) {
  const play = get().playing
  stop()
  set({ current: seconds })
  if (play || scrub) void listen(a, policy, scrub && !play ? 0.16 : 0)
}
export async function listen(a: Item, policy: Prefs['policy'], scrub = 0) {
  choose(a)
  if (get().playing) {
    stop()
    return
  }
  stop()
  const id = token,
    state = get(),
    lo = scrub ? 0 : state.from,
    hi = scrub ? Math.min(seconds(a), state.current + scrub) : state.to || seconds(a)
  let pos = state.current >= lo && state.current < hi ? state.current : lo
  if (a.offline || hi <= lo || !window.studio) {
    set({ error: 'range' })
    return
  }
  if (policy === 'pause') program.pause()
  if (policy === 'dim') {
    dimmed = program.get().volume
    program.set({ volume: dimmed * 0.25 })
  }
  set({ playing: true, waiting: true, error: '' })
  try {
    const first = window.studio.library({ op: 'listen', id: a.id, start: pos, length: Math.min(hi - pos, 1) })
    const [, initial] = await Promise.all([preparing, first])
    if (id !== token) return
    const ac = output()
    if (!master) {
      master = ac.createGain()
      master.connect(ac.destination)
    }
    volume({})
    await ac.resume()
    if (id !== token) return
    let start = 0
    const spans: { start: number; pos: number }[] = []
    timer = window.setInterval(() => {
      if (id !== token || !spans.length) return
      while (spans.length > 1 && ac.currentTime >= spans[1].start) spans.shift()
      const s = spans[0]
      set({ current: Math.min(hi, s.pos + Math.max(0, ac.currentTime - s.start)) })
    }, 45)
    while (id === token) {
      if (start > ac.currentTime + 1.25) {
        await new Promise((r) => setTimeout(r, 100))
        continue
      }
      const result = spans.length
        ? await window.studio.library({ op: 'listen', id: a.id, start: pos, length: Math.min(hi - pos, 6) })
        : initial
      if (id !== token) return
      if (!result.pcm?.length) throw Error(result.error ?? 'decode')
      const pcm = result.pcm,
        n = pcm.length / 2,
        b = ac.createBuffer(2, n, 48000)
      for (let j = 0; j < 2; j++) {
        const out = b.getChannelData(j)
        for (let i = 0; i < n; i++) out[i] = pcm[2 * i + j]
      }
      const src = ac.createBufferSource()
      src.buffer = b
      src.connect(master!)
      start = Math.max(ac.currentTime + 0.008, start)
      spans.push({ start, pos })
      sources.add(src)
      src.start(start)
      set({ waiting: false })
      start += b.duration
      pos += b.duration
      const final = pos >= hi - 1 / 48000
      const done = final && (!get().loop || !!scrub)
      src.onended = () => {
        sources.delete(src)
        src.disconnect()
        if (done && id === token) {
          stop()
          set({ current: scrub ? state.current : lo })
        }
      }
      if (done) return
      if (final) pos = lo
    }
  } catch (e) {
    if (id === token) {
      stop()
      set({ error: (e as Error).message })
    }
  }
}
