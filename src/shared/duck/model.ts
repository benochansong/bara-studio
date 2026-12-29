import { z } from 'zod'
const id = z.string().min(1).max(256),
  n = (a: number, b: number) => z.number().min(a).max(b),
  sample = z.int().min(0).max(1e12),
  depth = n(0, 40),
  flag = z.boolean(),
  db = n(-200, 80)
export const curves = [
  'linear',
  'smooth',
  'easeIn',
  'easeOut',
  'easeInOut',
  'exponential',
  'logarithmic',
  'sCurve',
  'bezier',
  'custom'
] as const
const interpolation = z.enum(curves)
export const kinds = ['voice', 'dialogue', 'important', 'music', 'ambient', 'effects', 'off'] as const
const role = z.strictObject({
  id,
  kind: z.enum(kinds),
  priority: z.int().min(1).max(4),
  protect: flag,
  level: flag,
  trim: n(-40, 24)
})
const link = z.strictObject({ source: id, target: id, depth, weight: n(0, 1) })
export const voiceModes = [
  'Off',
  'Natural Voice',
  'Clear Narration',
  'Warm Voice',
  'Documentary Voice',
  'Educational Voice',
  'Podcast Voice',
  'Broadcast Voice',
  'Soft Voice',
  'Strong Voice',
  'Custom'
] as const
export const config = z
  .strictObject({
    schemaVersion: z.literal(1),
    id,
    enabled: flag,
    mode: z.enum(['offline', 'external', 'internal', 'converted']),
    roles: z.array(role).max(256),
    overrides: z.array(role).max(10000),
    links: z.array(link).max(4096),
    detectionMode: z.enum([
      'rms',
      'energy',
      'adaptive',
      'weighted',
      'subtitle',
      'combined',
      'manual',
      'timestamps'
    ]),
    thresholdDb: n(-100, 0),
    sensitivity: n(0, 100),
    noiseFloor: flag,
    minimumSpeechMs: n(0, 5000),
    minimumSilenceMs: n(0, 10000),
    windowMs: z.int().min(5).max(200),
    hopMs: z.int().min(1).max(100),
    smoothingMs: n(0, 500),
    hysteresisDb: n(0, 30),
    ignoreClicks: flag,
    merge: flag,
    attackMs: n(1, 3000),
    holdMs: n(0, 5000),
    releaseMs: n(10, 10000),
    lookaheadMs: n(0, 200),
    preRollMs: n(0, 2000),
    postRollMs: n(0, 3000),
    maximumReductionDb: depth,
    curveType: interpolation,
    recoveryCurve: interpolation,
    delayMs: n(0, 5000),
    recovery: n(0, 100),
    shortPauseMs: n(0, 5000),
    longPauseMs: n(0, 20000),
    sceneEnd: flag,
    music: depth,
    ambient: depth,
    effects: depth,
    ambientFloor: n(-120, 0),
    ambientRelease: n(0, 10000),
    wholeEffect: flag,
    combine: z.enum(['maximum', 'priority', 'weighted', 'custom']),
    sideThreshold: n(-100, 0),
    ratio: n(1, 100),
    knee: n(0, 40),
    detector: z.enum(['peak', 'rms']),
    detectionFilter: z.enum(['off', 'highPass', 'lowPass', 'bandPass', 'bell', 'voice']),
    frequency: n(20, 20000),
    q: n(0.1, 20),
    filterGain: n(-24, 24),
    slope: z.union([z.literal(6), z.literal(12), z.literal(24), z.literal(48)]),
    selective: z.enum(['full', 'voiceBand', 'dynamicEQ', 'multiBand', 'range']),
    low: n(20, 18000),
    high: n(30, 20000),
    center: n(20, 20000),
    bandQ: n(0.1, 20),
    strength: n(0, 100),
    targetVoice: n(-60, 0),
    boost: n(0, 30),
    cut: n(0, 40),
    levelSmooth: n(1, 3000),
    segmentMs: n(100, 30000),
    preserve: n(0, 100),
    protectNoise: flag,
    enhancement: z.enum(voiceModes),
    wet: z.array(n(0, 100)).length(7),
    output: n(-24, 24),
    match: flag,
    target: n(-60, 0),
    ceiling: n(-20, 0),
    protectPeak: flag,
    limit: flag,
    automationPolicy: z.enum(['regenerate', 'freeze', 'manual'])
  })
  .refine(
    (c) =>
      c.low < c.high && c.hopMs <= c.windowMs && new Set(c.roles.map((r) => r.id)).size === c.roles.length
  )
export type DuckingConfig = z.infer<typeof config>
export type Role = DuckingConfig['roles'][number]
export type Relation = DuckingConfig['links'][number]
export const profile = z.strictObject({ name: id, config, favorite: flag, primary: flag })
export const timestamps = z
  .array(
    z
      .strictObject({
        sourceTrackId: id,
        startSample: sample,
        endSample: sample,
        speaker: id.optional(),
        source: z.enum(['tts', 'whisper', 'import'])
      })
      .refine((r) => r.startSample < r.endSample)
  )
  .max(50000)
export type Timestamps = z.infer<typeof timestamps>
const section = { startSample: sample, endSample: sample }
const region = z
  .strictObject({
    ...section,
    id,
    sourceTrackId: id,
    averageLevel: db,
    peakLevel: db,
    confidence: n(0, 1),
    detectionSource: id,
    speaker: id.optional(),
    manuallyEdited: flag,
    locked: flag,
    status: z.enum(['speech', 'possible', 'noise', 'silence', 'manual', 'excluded', 'review'])
  })
  .refine((r) => r.endSample > r.startSample)
export type SpeechRegion = z.infer<typeof region>
const point = z.strictObject({
  id,
  timeSample: sample,
  gainReductionDb: depth,
  interpolation,
  handleIn: n(0, 1),
  handleOut: n(0, 1),
  locked: flag,
  manual: flag
})
export type DuckingPoint = z.infer<typeof point>
const env = z
  .strictObject({
    ...section,
    id,
    targetTrackId: id,
    sourceRevision: id,
    analysisVersion: z.literal(1),
    points: z.array(point).max(200000),
    appliedReductionDb: depth,
    enabled: flag,
    locked: flag
  })
  .refine((e) => e.points.every((p, i) => !i || p.timeSample > e.points[i - 1].timeSample))
export type DuckingEnvelope = z.infer<typeof env>
const adjustment = z.strictObject({ ...section, id, clipId: id.optional(), gain: n(-60, 36), fade: sample })
const levels = z.strictObject({
  id,
  peakAt: sample.optional(),
  rms: db,
  peak: db,
  floor: db,
  threshold: db,
  band: db,
  range: n(0, 280),
  wave: z.array(n(0, 10000)).max(6000)
})
const issue = z.strictObject({
  ...section,
  peakAt: sample.optional(),
  kind: id,
  a: id,
  b: id.optional(),
  value: db,
  band: db.optional(),
  severity: z.enum(['info', 'warning', 'error'])
})
export type Issue = z.infer<typeof issue>
const loud = z.strictObject({
  i: db,
  s: db,
  m: db,
  lra: n(0, 280),
  peak: db,
  tp: db,
  gain: n(-60, 36),
  limited: flag
})
export type Loud = z.infer<typeof loud>
export const program = z.strictObject({
  config,
  hz: z.int().min(8000).max(192000),
  length: sample,
  duckingRelationships: z.array(link).max(4096),
  generatedEnvelopes: z.array(env).max(256),
  levelingAdjustments: z.array(adjustment).max(100000),
  mixerAdjustments: z.array(adjustment).max(10000),
  protections: z.array(z.strictObject({ ...section, id, priority: n(0, 4) })).max(20000)
})
export type Program = z.infer<typeof program>
export const plan = program.extend({
  schemaVersion: z.literal(1),
  mediaRevision: id.optional(),
  planId: id,
  sequenceId: id,
  sourceRevision: id,
  sourceTrackIds: z.array(id).max(256),
  targetTrackIds: z.array(id).max(256),
  voiceRegions: z.array(region).max(100000),
  analysisResults: z.array(levels).max(256),
  effectAdjustments: z.array(id).max(256),
  loudnessResults: z.array(loud).max(8),
  warnings: z.array(issue).max(10000),
  conflicts: z.array(issue).max(20000),
  validationResult: z.enum(['valid', 'cancelled'])
})
export type AudioAutomationPlan = z.infer<typeof plan>
export const runtime = (p: AudioAutomationPlan): Program => ({
  config: p.config,
  hz: p.hz,
  length: p.length,
  duckingRelationships: p.duckingRelationships,
  generatedEnvelopes: p.generatedEnvelopes,
  levelingAdjustments: p.levelingAdjustments,
  mixerAdjustments: p.mixerAdjustments,
  protections: p.protections
})
export const source = (r: Role) => ['voice', 'dialogue', 'important'].includes(r.kind) && !r.protect
export const target = (r: Role) => ['music', 'effects', 'ambient'].includes(r.kind) && !r.protect
export function revision(s: import('../project').Sequence) {
  return digest([s.tracks.filter((t) => t.kind === 'audio'), s.mixer, s.captions, s.settings, s.markers])
}
export function mediaRevision(p: import('../project').Project) {
  const s = p.sequences.find((x) => x.id === p.activeSequenceId)!
  const ids = new Set(
    s.tracks.filter((t) => t.kind === 'audio').flatMap((t) => t.clips.map((c) => c.assetId))
  )
  const k = s.settings ?? p.settings
  return digest([
    k.sampleRate,
    k.frameRate,
    p.mediaAssets
      .filter((m) => ids.has(m.id))
      .map((m) => [m.id, m.modifiedAt, m.bytes, m.streams, m.metadata.duration])
  ])
}
export function digest(input: unknown) {
  const v = JSON.stringify(input, (_, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(
          Object.keys(x)
            .sort()
            .map((k) => [k, x[k]])
        )
      : x
  )
  let a = 5381,
    b = 31
  for (let i = 0; i < v.length; i++) {
    a = Math.imul(a ^ v.charCodeAt(i), 16777619)
    b = (Math.imul(b, 33) + v.charCodeAt(i)) | 0
  }
  return [a, b, v.length].join('/')
}
