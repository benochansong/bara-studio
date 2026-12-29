import { create } from 'zustand'
import { active, sequenceSettings, contentLength, type Sequence, type Project } from '../../../shared/project'
import { frameToSample } from '../../../shared/audio/clock'
import { boardFor } from '../../../shared/mixer/board'
import { program } from '../preview/transport'
import { useProjectStore, publish } from '../stores/editor'
import { inputs, send } from '../audio/playback'
import {
  createAudioAutomationPlan,
  timing,
  duckOnly,
  previewAudioAutomationPlan
} from '../../../shared/duck/plan'
import type { DuckingConfig, AudioAutomationPlan as Plan, Timestamps } from '../../../shared/duck/model'
import { revision, mediaRevision } from '../../../shared/duck/model'
import type { ReductionMeter } from '../../../shared/duck/runtime'
export const useDock = create(() => ({ open: false }))
export const launch = () => {
  program.pause()
  useDock.setState({ open: true })
}
export const close = () => useDock.setState({ open: false })
export function commit(seq: Sequence) {
  const project = useProjectStore.getState().project
  if (active(project).id !== seq.id) throw Error('stale')
  program.pause()
  if (
    !publish(
      {
        ...project,
        sequences: project.sequences.map((s) => (s.id === seq.id ? seq : s)),
        updatedAt: new Date().toISOString()
      },
      { type: 'edit', label: 'audio' }
    )
  )
    throw Error('invalid')
}
export function context(project: Project) {
  const seq = active(project),
    settings = sequenceSettings(project),
    hz = settings.sampleRate,
    length = frameToSample(contentLength(seq), settings.frameRate, hz)
  const board = { ...boardFor(seq), autoMix: undefined }
  const items = inputs(project, 0, length).items
  return { settings, hz, length, board, items, seq }
}
export async function run(
  project: Project,
  config: DuckingConfig,
  prior: Plan | undefined,
  imported: Timestamps,
  token: string,
  convert = false,
  range?: [number, number]
) {
  const { settings, hz, length, board, items, seq } = context(project)
  if (!length) throw Error('empty')
  const seed = createAudioAutomationPlan(seq, config, hz, length)
  seed.mediaRevision = mediaRevision(project)
  if (!seed.sourceTrackIds.length && config.mode !== 'internal') throw Error('source')
  if (prior) {
    seed.voiceRegions = prior.voiceRegions
    seed.generatedEnvelopes = prior.generatedEnvelopes
    if (range) {
      seed.analysisResults = prior.analysisResults
      seed.levelingAdjustments = prior.levelingAdjustments
      seed.conflicts = prior.conflicts
    }
  }
  const reply = await send({
    op: 'duck',
    board,
    settings,
    items,
    seed,
    extra: timing(seq, config, settings, imported),
    token,
    convert,
    range
  })
  if (!reply.autoPlan) throw Error(reply.error ?? 'cancelled')
  if (
    mediaRevision(useProjectStore.getState().project) !== seed.mediaRevision ||
    revision(active(useProjectStore.getState().project)) !== seed.sourceRevision
  )
    throw Error('stale')
  return reply.autoPlan
}
export class Compare {
  private ctx?: AudioContext
  private gains: GainNode[] = []
  private ratio = 1
  private timer = 0
  private active = 0
  stop() {
    this.active++
    clearInterval(this.timer)
    this.gains = []
    void this.ctx?.close()
    this.ctx = undefined
  }
  switch(after: boolean, equal: boolean) {
    this.gains.forEach((g, i) => {
      const now = g.context.currentTime
      g.gain.cancelScheduledValues(now)
      g.gain.setTargetAtTime(i === Number(after) ? (i && equal ? this.ratio : 1) : 0, now, 0.008)
    })
  }
  async play(
    project: Project,
    p: Plan,
    mode: string,
    token: string,
    focus: string,
    update: (n: number, m: ReductionMeter[]) => void,
    done: () => void
  ) {
    this.stop()
    program.pause()
    const active = this.active
    const { settings, board, seq, hz, length, items } = context(project)
    const start = Math.min(length - 1, frameToSample(program.get().frame, settings.frameRate, hz)),
      count = Math.min(length - start, hz * 10)
    const listen = mode === 'listen' ? focus : undefined
    const ids = listen
      ? [focus]
      : p.config.roles
          .filter((r) => r.kind === mode || (mode === 'voice' && r.kind === 'dialogue'))
          .map((r) => r.id)
    if (!ids.length && !['full', 'duck'].includes(mode)) throw Error('empty')
    const tap = ids.length ? { ids, stage: 'postPan' as const } : undefined
    const ctx = (this.ctx = new AudioContext({ sampleRate: hz }))
    await ctx.resume()
    const buffers: AudioBuffer[] = [],
      energy: number[] = []
    let readings: ReductionMeter[] = []
    for (const b of [board, previewAudioAutomationPlan(mode === 'duck' ? duckOnly(p) : p, seq)]) {
      const res = await send({
        op: 'audition',
        settings,
        items,
        start,
        count,
        token,
        board: b,
        tap,
        listen: b.autoMix ? listen : undefined
      })
      if (active !== this.active) return
      if (!res.pcm) throw Error('preview')
      const audio = ctx.createBuffer(2, count, hz),
        l = audio.getChannelData(0),
        r = audio.getChannelData(1)
      let e = 0
      for (let i = 0; i < count; i++) {
        l[i] = res.pcm[i * 2]
        r[i] = res.pcm[i * 2 + 1]
        e += l[i] ** 2 + r[i] ** 2
      }
      buffers.push(audio)
      energy.push(e)
      readings = res.readings ?? []
    }
    this.ratio = energy[1] && energy[0] ? Math.min(4, Math.sqrt(energy[0] / energy[1])) : 1
    const when = ctx.currentTime + 0.035
    buffers.forEach((b, i) => {
      const node = ctx.createBufferSource(),
        gain = ctx.createGain()
      gain.gain.value = i
      node.buffer = b
      node.connect(gain).connect(ctx.destination)
      this.gains.push(gain)
      node.start(when)
      if (i === 1)
        node.onended = () => {
          if (this.active === active) {
            this.stop()
            done()
          }
        }
    })
    this.timer = window.setInterval(() => {
      const n = Math.max(0, Math.round((ctx.currentTime - when) * hz)) + start
      update(
        n,
        readings.filter((x) => x.at <= n && x.at + hz / 10 > n)
      )
    }, 50)
  }
}
