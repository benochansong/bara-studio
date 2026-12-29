import { boardFor, writeBoard } from '../mixer/board'
import { dot, putLane } from '../mixer/automation'
import type { Dot } from '../mixer/schema'
import type { Sequence } from '../project'
import { value } from './envelope'
import { revision, type AudioAutomationPlan as Plan } from './model'
import { live } from './runtime'
const modes: Record<string, Dot['mode']> = {
  linear: 'linear',
  smooth: 'smooth',
  easeIn: 'in',
  easeOut: 'out',
  bezier: 'bezier'
}
export function printManual(s: Sequence, p: Plan) {
  if (live(p) || p.config.selective !== 'full') throw Error('fullBand')
  const b = boardFor({ ...s, autoMix: undefined })
  for (const e of p.generatedEnvelopes) {
    if (!e.enabled || !e.points.length) continue
    const index = b.channels.findIndex((x) => x.id === e.targetTrackId),
      channel = b.channels[index]
    if (!channel || channel.locked || channel.mode === 'off' || channel.lanes.some((l) => l.path === 'duck'))
      throw Error('locked')
    const points: Dot[] = []
    const sample = (t: number) => {
      const protectedGain = p.protections.some(
        (a) =>
          a.id === channel.id &&
          a.startSample <= t &&
          a.endSample > t &&
          (a.priority === 0 ||
            p.duckingRelationships
              .filter((l) => l.target === a.id)
              .every((l) => (p.config.roles.find((r) => r.id === l.source)?.priority ?? 1) >= a.priority))
      )
      return protectedGain ? 0 : -Math.min(p.config.maximumReductionDb, value(e.points, t))
    }
    if (e.points[0].timeSample > 0) points.push(dot(0, 0, 'hold'))
    e.points.forEach((a, i) => {
      const mode = modes[a.interpolation],
        next = e.points[i + 1]
      points.push({
        ...dot(a.timeSample, sample(a.timeSample), mode),
        handleIn: a.handleIn,
        handleOut: a.handleOut
      })
      if (!mode && next && next.gainReductionDb !== a.gainReductionDb) {
        for (let j = 1; j < 48; j++) {
          const t = Math.round(a.timeSample + ((next.timeSample - a.timeSample) * j) / 48)
          points.push(dot(t, sample(t)))
        }
      }
    })
    for (const r of p.protections.filter((r) => r.id === channel.id))
      for (const t of [r.startSample - 1, r.startSample, r.endSample - 1, r.endSample])
        if (t >= 0) points.push(dot(t, sample(t)))
    b.channels[index] = putLane(channel, 'duck', p.hz, points)
  }
  const next = writeBoard(s, b)
  return {
    ...next,
    autoMix: {
      ...p,
      sourceRevision: revision(next),
      generatedEnvelopes: p.generatedEnvelopes.map((e) => ({ ...e, enabled: false }))
    }
  }
}
