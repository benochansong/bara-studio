import { printManual } from './manual'
import { boardFor } from '../mixer/board'
import { compile } from '../mixer/routing'
import { frameToSample, type Clock } from '../audio/clock'
import type { Sequence } from '../project'
import {
  plan,
  revision,
  runtime,
  source,
  target,
  type AudioAutomationPlan as Plan,
  type DuckingConfig as Config,
  type SpeechRegion,
  type Timestamps,
  type Loud
} from './model'
import { uid, interval, isSpeech, preserve } from './detect'
import { generate } from './envelope'
import { relations } from './presets'
export function timing(s: Sequence, c: Config, clock: Clock, imported: Timestamps = []) {
  const first = c.roles.find(source)?.id ?? '@estimate',
    hz = clock.sampleRate
  const rows: SpeechRegion[] = []
  if (c.detectionMode === 'timestamps')
    for (const a of imported)
      rows.push({
        ...interval(a.sourceTrackId, a.startSample, a.endSample, a.source),
        speaker: a.speaker,
        manuallyEdited: false,
        status: 'speech'
      })
  if (['combined', 'subtitle'].includes(c.detectionMode))
    for (const t of s.captions?.tracks ?? [])
      for (const cue of t.cues) {
        const start = frameToSample(cue.startFrame, clock.frameRate, hz),
          end = frameToSample(cue.endFrame, clock.frameRate, hz)
        const id = c.roles.find((r) => source(r) && r.id === cue.speakerId)?.id ?? first
        const ranges = cue.wordTimings?.length
          ? cue.wordTimings.map((w) => [Math.round(w.startTime * hz), Math.round(w.endTime * hz)])
          : [[start, end]]
        for (const [a, b] of ranges)
          if (b > a)
            rows.push({
              ...interval(id, a, b, 'subtitle/' + cue.timingSource),
              speaker: cue.speakerId,
              status: 'speech',
              manuallyEdited: false,
              confidence: 0.5
            })
      }
  return rows
}
export function createAudioAutomationPlan(s: Sequence, c: Config, hz: number, length: number): Plan {
  const roles = c.roles.slice()
  if (!roles.some(source) && ['subtitle', 'manual', 'combined'].includes(c.detectionMode))
    roles.push({ id: '@estimate', kind: 'voice', level: false, priority: 1, protect: false, trim: 0 })
  const config = { ...c, roles, enabled: true }
  return {
    config,
    schemaVersion: 1,
    planId: uid(),
    sequenceId: s.id,
    sourceRevision: revision(s),
    hz,
    length,
    sourceTrackIds: roles.filter(source).map((r) => r.id),
    targetTrackIds: roles.filter(target).map((r) => r.id),
    voiceRegions: [],
    analysisResults: [],
    duckingRelationships: relations(config),
    generatedEnvelopes: [],
    levelingAdjustments: [],
    mixerAdjustments: [],
    protections: [],
    effectAdjustments: [],
    loudnessResults: [],
    warnings: [],
    conflicts: [],
    validationResult: 'valid'
  }
}
export function selectRegions(p: Plan, pcm: SpeechRegion[], extra: SpeechRegion[], old: SpeechRegion[]) {
  const mode = p.config.detectionMode
  const regions =
    mode === 'manual'
      ? []
      : mode === 'subtitle' || mode === 'timestamps'
        ? extra
        : mode === 'combined'
          ? [
              ...pcm,
              ...extra.filter(
                (a) =>
                  !pcm.some(
                    (b) =>
                      isSpeech(b) &&
                      b.sourceTrackId === a.sourceTrackId &&
                      a.startSample < b.endSample &&
                      b.startSample < a.endSample
                  )
              )
            ]
          : pcm
  return preserve(regions, old)
    .filter((r) => r.startSample < p.length && p.sourceTrackIds.includes(r.sourceTrackId))
    .map((r) => ({ ...r, endSample: Math.min(r.endSample, p.length) }))
}
export function regenerateAudioAutomationPlan(p: Plan): Plan {
  const config = p.config,
    duckingRelationships = relations(config),
    q = { ...p, duckingRelationships }
  return {
    ...q,
    generatedEnvelopes: config.roles.filter(target).map((t) => generate(q, t)),
    effectAdjustments:
      config.enhancement === 'Off'
        ? []
        : config.roles.filter((r) => source(r) && r.kind !== 'important').map((r) => r.id)
  }
}
export function validateAudioAutomationPlan(p: Plan, s: Sequence) {
  const parsed = plan.parse(p)
  if (p.sequenceId !== s.id || p.sourceRevision !== revision(s) || p.validationResult !== 'valid')
    throw Error('staleAutoMix')
  compile({ ...boardFor(s), autoMix: runtime(parsed) })
  return parsed
}
export function previewAudioAutomationPlan(p: Plan, s: Sequence) {
  return { ...boardFor(s), autoMix: runtime(validateAudioAutomationPlan(p, s)) }
}
export function applyAudioAutomationPlan(p: Plan, s: Sequence): Sequence {
  const parsed = validateAudioAutomationPlan(p, s)
  return p.config.automationPolicy === 'manual' ? printManual(s, parsed) : { ...s, autoMix: parsed }
}
export function cancelAudioAutomationPlan(p: Plan): Plan {
  return { ...p, validationResult: 'cancelled' }
}
export const serializeAudioAutomationPlan = (p: Plan) => JSON.stringify(plan.parse(p))
export function match(c: Config, x: Pick<Loud, 'i' | 'tp'>) {
  const wanted = x.i <= -70 ? 0 : c.target - x.i
  const gain = Math.max(
    -c.cut,
    Math.min(c.boost, wanted, c.protectPeak && !c.limit ? c.ceiling - x.tp : Infinity)
  )
  return { gain, limited: Math.abs(wanted - gain) > 0.05 }
}
export function voiceGain(c: Config, rms: number, peak: number, floor: number) {
  if (rms < -80 || (c.protectNoise && floor < c.thresholdDb && rms < floor + 4)) return 0
  return Math.max(
    -c.cut,
    Math.min(
      c.boost,
      (((c.targetVoice - rms) * c.strength) / 100) * (1 - c.preserve / 100),
      c.protectPeak ? c.ceiling - peak : Infinity
    )
  )
}
export function duckOnly(p: Plan): Plan {
  return {
    ...p,
    config: {
      ...p.config,
      strength: 0,
      enhancement: 'Off',
      limit: false,
      roles: p.config.roles.map((r) => ({ ...r, trim: 0 }))
    },
    levelingAdjustments: [],
    mixerAdjustments: p.mixerAdjustments.filter(
      (a) =>
        a.clipId && p.config.wholeEffect && p.config.roles.some((r) => r.kind === 'effects' && r.id === a.id)
    )
  }
}
