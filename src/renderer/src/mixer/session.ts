import { create } from 'zustand'
import type { Board, Channel, Stage, Effect } from '../../../shared/mixer/schema'
import type { MixerPlan } from '../../../shared/mixer/plan'
import type { Loudness } from '../../../shared/audio/ipc'
export const neutral = { volume: 100, mute: false, dim: false, mode: 'stereo', sink: '' }
export const useMixer = create(() => ({
  open: false,
  watch: undefined as { id: string; owner: string } | undefined,
  dock: false,
  size: 'normal',
  master: false,
  pin: true,
  tab: 'strip',
  ids: [] as string[],
  copy: null as Channel | null,
  fx: null as Effect | null,
  collapsed: [] as string[],
  clipPreview: null as Map<string, Effect[]> | null,
  preview: null as Board | null,
  revision: -1,
  plan: null as MixerPlan | null,
  error: '',
  stage: 'postPan' as Stage,
  monitor: neutral,
  deviceError: false,
  hold: 2,
  decay: 30,
  range: 60,
  reset: 0,
  loud: null as Loudness | null,
  reportRevision: -1,
  reportSequence: '',
  path: 'fader',
  armed: false
}))
export const set = useMixer.setState,
  get = useMixer.getState
type Context = AudioContext & { sinkId?: string; setSinkId?: (id: string) => Promise<void> }
export function listen(ctx: Context, input: GainNode) {
  const split = ctx.createChannelSplitter(2),
    join = ctx.createChannelMerger(2),
    output = ctx.createGain()
  input.connect(split)
  join.connect(output).connect(ctx.destination)
  function route({ monitor: m }: ReturnType<typeof get>, old?: ReturnType<typeof get>) {
    if (m === old?.monitor) return
    if (m.mode !== old?.monitor.mode) {
      split.disconnect()
      for (let i = 0; i < 2; i++) {
        if (m.mode === 'mono') {
          split.connect(join, 0, i)
          split.connect(join, 1, i)
        } else split.connect(join, m.mode === 'left' ? 0 : m.mode === 'right' ? 1 : i, i)
      }
    }
    output.gain.setTargetAtTime(
      m.mute ? 0 : (m.volume / 100) * (m.dim ? 10 ** (-18 / 20) : 1) * (m.mode === 'mono' ? 0.5 : 1),
      ctx.currentTime,
      0.004
    )
    if (ctx.setSinkId && m.sink !== (old?.monitor.sink ?? ctx.sinkId)) {
      void ctx
        .setSinkId(m.sink)
        .then(() => set({ deviceError: false }))
        .catch(() => {
          if (ctx.state !== 'closed') set({ deviceError: true })
        })
    }
  }
  route(get())
  const off = useMixer.subscribe(route)
  return () => {
    off()
    split.disconnect()
    join.disconnect()
    output.disconnect()
  }
}
