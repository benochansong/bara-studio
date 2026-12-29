import { z } from 'zod'
export const styles = [
  'Professional YouTube',
  'Cinematic Documentary',
  'Economic Analysis',
  'Industrial Technology',
  'Career Ranking',
  'Emotional Storytelling',
  'Self Development',
  'Science Explained',
  'News and Commentary',
  'High Energy Shorts',
  'Minimal Educational',
  'Custom Director'
] as const
export const moods = [
  'Curiosity',
  'Calmness',
  'Hope',
  'Concern',
  'Tension',
  'Surprise',
  'Confidence',
  'Determination',
  'Relief',
  'Reflection',
  'Inspiration',
  'Excitement',
  'Neutral'
] as const
export const purposes = [
  'Auto',
  'Explain',
  'Educate',
  'Compare',
  'Rank',
  'Analyze',
  'Document',
  'News',
  'Career',
  'Promote',
  'Persuade',
  'Review',
  'Inspire',
  'Entertain',
  'Tell a story',
  'Tutorial',
  'Shorts',
  'Information',
  'Technology Introduction',
  'Historical Explanation',
  'Product Presentation',
  'Personal Development',
  'Custom'
] as const
export const modes = ['Advisor', 'Assisted', 'Semi Automatic', 'Automatic', 'Custom'] as const
export const tempos = [
  'Very Slow',
  'Calm',
  'Documentary',
  'Standard',
  'Dynamic',
  'Fast Shorts',
  'Custom',
  'Fast',
  'Shorts'
] as const
export const speeds = [
  [12, 22],
  [8, 15],
  [6, 12],
  [4, 8],
  [2, 5],
  [1, 3],
  [0, 0],
  [1.5, 4],
  [1, 3]
]
export const knobs = [
  'overall',
  'speed',
  'variation',
  'camera',
  'transition',
  'graphics',
  'subtitle',
  'drama',
  'emotion',
  'density',
  'sfx',
  'music',
  'mood',
  'creativity'
] as const
export const gates = [
  'duration',
  'media',
  'camera',
  'transition',
  'graphics',
  'subtitle',
  'music',
  'sfx',
  'color',
  'replace'
] as const
export const kinds = [
  'Keep',
  'ChangeDuration',
  'ReplaceMedia',
  'InsertBroll',
  'AdjustCamera',
  'ChangeTransition',
  'AddTitle',
  'AddGraphic',
  'HighlightKeyword',
  'AdjustSubtitle',
  'AdjustAudio',
  'InsertPause',
  'RequestNewAsset',
  'RequestUserReview',
  'InsertSFX'
] as const
export const priorities = ['Critical', 'High', 'Normal', 'Creative'] as const
const id = z.string().min(1).max(255),
  pct = z.number().min(0).max(100),
  date = z.number().int().nonnegative()
export const tuning = z.strictObject({
  level: pct.optional(),
  emotion: z.enum(moods).optional(),
  strength: pct.optional(),
  style: z.enum(styles).optional(),
  hold: z.number().positive().max(240).optional(),
  lock: z.boolean().optional(),
  source: id.optional(),
  model: id.optional(),
  provider: id.optional(),
  important: z.boolean().optional(),
  ignore: z.array(z.enum(gates)).max(10).optional(),
  media: id.optional(),
  continuity: z.boolean().optional(),
  accent: id.optional(),
  styleSettings: z.record(z.enum(knobs), pct).optional()
})
export const settings = z.strictObject({
  style: z.enum(styles),
  mode: z.enum(modes),
  purpose: z.enum(purposes),
  audience: z.string().max(400),
  tempo: z.enum(tempos),
  hold: z.number().min(1).max(120),
  opening: z.number().min(1).max(120),
  levels: z.record(z.enum(knobs), pct),
  enabled: z.record(z.enum(gates), z.boolean()),
  tune: z.record(id, tuning),
  profile: z.string().max(255),
  notes: z.string().max(2000),
  look: z.string().max(300),
  closing: z.string().max(300),
  pause: z.number().min(0).max(10).optional(),
  intro: z
    .enum([
      'Question',
      'Cinematic',
      'Problem',
      'Strong Statement',
      'Data',
      'Story',
      'Countdown',
      'Visual Impact',
      'Documentary',
      'Minimal',
      'Custom'
    ])
    .optional()
})
export type Settings = z.infer<typeof settings>
export type Tune = z.infer<typeof tuning>
export const decision = z.strictObject({
  id,
  scene: id,
  shot: id,
  kind: z.enum(kinds),
  gate: z.enum(gates),
  before: z.string().max(500),
  after: z.string().max(500),
  reason: id,
  evidence: z.string().max(600),
  method: z.enum(['review', 'camera', 'transition', 'graphic', 'caption', 'music', 'media', 'sfx']),
  target: id,
  dependencies: z.array(id),
  priority: z.enum(priorities),
  status: z.enum(['Pending', 'Approved', 'Rejected', 'Applied']),
  revision: id,
  cost: z.literal(0),
  created: date
})
export type Decision = z.infer<typeof decision>
export const version = z.strictObject({
  v: z.literal(1),
  id,
  name: id,
  project: id,
  sequence: id,
  revision: id,
  config: settings,
  created: date,
  approved: z.array(id).max(40000),
  rejected: z.array(id).max(40000),
  hashes: z.record(id, id),
  applied: date.optional(),
  input: id.optional(),
  hadStrip: z.boolean().optional(),
  output: id.optional(),
  changes: z.array(id).optional(),
  receipt: z.array(decision).max(40000).optional()
})
export type Version = z.infer<typeof version>
export const library = z.strictObject({ v: z.literal(1), versions: z.array(version).max(30) })
export const directorExport = z.strictObject({
  op: z.literal('directorExport'),
  data: z.strictObject({
    version,
    production: id.optional(),
    timeline: id,
    board: id,
    topic: z.string().max(4000),
    purpose: id,
    actions: z.array(decision).max(40000),
    scenes: z
      .array(
        z.strictObject({
          id,
          chapter: id,
          start: date,
          end: date,
          locked: z.boolean(),
          role: id,
          importance: id,
          emotion: z.enum(moods),
          intensity: pct,
          density: pct,
          target: z.number().nonnegative(),
          warnings: z.array(id),
          sources: z.array(id),
          shots: z.array(id)
        })
      )
      .max(5000)
  })
})
export const insight = z.strictObject({ emotion: z.enum(moods), strength: pct, important: z.boolean() })
