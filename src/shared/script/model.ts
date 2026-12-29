import { z } from 'zod'
import { ref, id } from '../ai/tasks'
import { idea } from './outputs'
const small = z.string().max(500),
  long = z.string().max(12000),
  key = z.uuid(),
  time = z.int().nonnegative(),
  positive = z.int().min(1).max(3600)
export const content = z.enum([
  'Information',
  'Economy',
  'Industry',
  'Future',
  'Career',
  'Certification',
  'Ranking',
  'Documentary',
  'Science',
  'History',
  'Education',
  'Growth',
  'Investing',
  'News',
  'Comparison',
  'Biography',
  'Story',
  'Case',
  'Shorts',
  'Custom'
])
export const style = z.enum([
  'Friendly',
  'Professional',
  'Documentary',
  'News',
  'Educational',
  'Conversational',
  'Calm',
  'Emotional',
  'Motivational',
  'Analytical',
  'Cinematic',
  'Storytelling',
  'Humorous',
  'Custom'
])
export const story = z.enum([
  'Solution',
  'Arc',
  'Cause',
  'Timeline',
  'Answers',
  'Compare',
  'Countdown',
  'Steps',
  'Case',
  'Documentary',
  'Growth',
  'Custom'
])
export const durations = [15, 30, 45, 60, 90, 180, 300, 480, 600, 720, 900, 1200, 1500, 1800, 2700, 3600]
const opt = small.default('')
const on = z.boolean().default(true)
const source = z.strictObject({ id: key, title: small, location: small, date: small, note: long })
export const settings = z.strictObject({
  topic: opt,
  keyword: opt,
  keywords: opt,
  content: content.default('Information'),
  target: positive.default(600),
  count: z.int().min(0).max(30).default(0),
  language: z.enum(['ko', 'en']).default('ko'),
  audience: opt,
  age: opt,
  level: opt,
  style: style.default('Friendly'),
  tone: opt,
  depth: opt,
  detail: z.array(z.int().min(0).max(5)).length(10).default([2, 2, 2, 3, 2, 1, 2, 1, 1, 1]),
  story: story.default('Arc'),
  channel: opt,
  description: opt,
  identity: opt,
  subjects: opt,
  purpose: opt,
  opening: opt,
  closing: opt,
  avoid: opt,
  dictionary: opt,
  look: opt,
  intro: on,
  summary: on,
  cta: z.boolean().default(false),
  headings: on,
  visuals: on,
  citations: on,
  unique: on,
  instructions: long.default(''),
  references: long.default(''),
  sources: z.array(source).max(100).default([]),
  items: opt,
  ranking: opt,
  criterion: opt,
  shorts: opt,
  titleType: opt,
  hookType: opt,
  hookSeconds: positive.default(15),
  excluded: opt,
  previous: long.default(''),
  speed: z.number().min(1).max(12).default(4.8),
  pause: z.number().min(0).max(5).default(0.32),
  gap: z.number().min(0).max(10).default(0.45),
  tolerance: z.number().min(0).max(50).default(5),
  distribution: z.enum(['equal', 'weight', 'custom']).default('weight'),
  profile: key.optional(),
  model: ref.optional()
})
export type Settings = z.infer<typeof settings>
export const profile = z.strictObject({
  id: key,
  name: small,
  kind: z.enum(['channel', 'preset']),
  settings,
  created: time,
  updated: time
})
export const reviewStatus = z.enum([
  'unverified',
  'needsSource',
  'attached',
  'conflicting',
  'verified',
  'outdated',
  'rejected',
  'reviewed'
])
const sentence = z.strictObject({
  id: key,
  text: z.string().max(10000),
  revision: time,
  locked: z.boolean(),
  pause: z.number().min(0).max(3600),
  emphasis: z.boolean(),
  parents: z.array(key).max(1000),
  sources: z.array(key).max(100),
  notes: small,
  review: reviewStatus,
  stale: z.boolean()
})
export const visualTypes = z.enum([
  'Footage',
  'Stock',
  'Still',
  'AI',
  '3D',
  'Infographic',
  'Bar',
  'Pie',
  'Line',
  'Map',
  'Timeline',
  'Ranking',
  'Table',
  'Counter',
  'Text',
  'Icons'
])
const direction = z.strictObject({
  type: visualTypes,
  visual: small,
  search: small,
  english: small,
  camera: small,
  transition: small,
  sound: small,
  real: z.boolean()
})
const paragraph = z.strictObject({
  id: key,
  original: long,
  locked: z.boolean(),
  sentences: z.array(sentence).min(1).max(1000),
  direction,
  clips: z.array(id),
  cues: z.array(id),
  assets: z.array(id)
})
const chapter = z.strictObject({
  id: key,
  role: z.enum(['hook', 'intro', 'body', 'summary', 'outro']),
  title: small,
  purpose: small,
  message: small,
  keywords: small,
  visual: small,
  check: small,
  target: positive,
  weight: z.number().min(0.01).max(3600),
  fixed: z.boolean(),
  locked: z.boolean(),
  parts: z.int().min(1).max(300),
  paragraphs: z.array(paragraph).max(500)
})
export type Chapter = z.infer<typeof chapter>
export type Paragraph = z.infer<typeof paragraph>
export type Sentence = z.infer<typeof sentence>
export const document = z
  .strictObject({
    id: key,
    projectId: id,
    title: small,
    settings,
    message: small,
    chapters: z.array(chapter).max(100),
    titles: z.array(small).max(100),
    hooks: z.array(small).max(100),
    revision: time,
    created: time,
    updated: time,
    status: z.enum(['draft', 'approved']),
    step: z.int().min(0).max(11)
  })
  .refine((d) => {
    const all = d.chapters.flatMap((c) => [
      c.id,
      ...c.paragraphs.flatMap((p) => [p.id, ...p.sentences.map((s) => s.id)])
    ])
    return new Set(all).size === all.length
  })
export type Doc = z.infer<typeof document>
export const version = z.strictObject({
  id: key,
  name: small,
  created: time,
  parent: time,
  author: z.enum(['AI', 'user', 'mixed']),
  model: ref.optional(),
  prompt: small,
  snapshot: document
})
export const notebook = z.strictObject({
  v: z.literal(1),
  draft: document,
  versions: z.array(version).max(60),
  profiles: z.array(profile).max(64),
  ideas: z.array(idea.extend({ favorite: z.boolean() })).max(300)
})
export type Book = z.infer<typeof notebook>
export const uid = () => crypto.randomUUID()
export function blank(projectId: string, config: z.input<typeof settings> = {}): Doc {
  const now = Date.now()
  return {
    id: uid(),
    projectId,
    settings: settings.parse(config),
    title: '',
    message: '',
    chapters: [],
    titles: [],
    hooks: [],
    step: 0,
    status: 'draft',
    revision: 0,
    created: now,
    updated: now
  }
}
export const newBook = (projectId: string): Book => ({
  v: 1,
  draft: blank(projectId),
  versions: [],
  profiles: [],
  ideas: []
})
