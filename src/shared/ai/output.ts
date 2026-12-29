import { artwork, translation } from '../visualPrompt/compiler'
import { suggestions } from '../storyboard/model'
import { writerFormats } from '../script/outputs'
import { z } from 'zod'
import { id, type AIRequest } from './tasks'
import { bytes } from './context'
const text = z.string().trim().min(1).max(100000),
  duration = z.number().positive().max(86400)
const ids = z.array(id).max(1000),
  paragraph = z.strictObject({ id, text, sourceIds: ids.optional() })
const scene = z.strictObject({
  sceneId: id,
  title: text,
  narration: text,
  estimatedDuration: duration,
  visualType: z.enum(['video', 'image', 'text', 'graphic']),
  keywords: ids,
  sourceIds: ids,
  requiresFactCheck: z.boolean(),
  assetId: id.optional()
})
function list<T extends z.ZodType>(row: T) {
  return z.array(row).min(1).max(2000)
}
const chapter = z.strictObject({
  order: z.int().positive(),
  title: id,
  narration: text,
  keywords: z.array(id).length(3),
  videoType: id,
  imageDescription: text,
  estimatedDurationSeconds: duration,
  requiresFactCheck: z.boolean()
})
export const schemas = {
  ...writerFormats,
  sceneHints: suggestions,
  artwork,
  artTranslation: translation,
  researchLines: z.strictObject({
    lines: z
      .array(z.strictObject({ ref: z.int().min(1).max(12), sentence: z.string().trim().min(1).max(1500) }))
      .min(1)
      .max(12)
  }),
  outline: z.strictObject({ title: id, language: id, chapters: list(chapter) }),
  analysis: list(chapter.extend({ sentenceIds: ids.min(1), motion: text })),
  terms: list(
    z.strictObject({
      keyword: id,
      original: text,
      category: id,
      paragraphId: id,
      sentenceId: id,
      frequency: z.int().positive(),
      related: ids,
      searchKo: ids,
      searchEn: ids
    })
  ),
  thumbnail: z.strictObject({ title: id, visual: text }),
  metadata: z.strictObject({ title: id, description: text, tags: ids }),
  json: z.union([z.record(z.string(), z.unknown()), list(z.unknown())]),
  paragraph,
  scene,
  script: z.strictObject({ title: text, paragraphs: list(paragraph) }),
  storyboard: list(scene),
  keywords: list(id),
  research: list(z.strictObject({ claim: text, sourceIds: ids.min(1) })),
  media: list(z.strictObject({ assetId: id, sourceId: id })),
  visual: z.strictObject({ prompt: text, sceneId: id }),
  narration: list(z.strictObject({ id, text })),
  subtitle: list(z.strictObject({ id, text, start: z.number().nonnegative(), duration })),
  timeline: list(z.strictObject({ id, assetId: id, duration, start: z.number().nonnegative() }))
}
export function validate(r: Pick<AIRequest, 'format' | 'assetIds' | 'sourceIds'>, value: string) {
  if (!value.trim() || bytes(value) > 512000) throw Error('invalid')
  if (r.format === 'text') return { text: value, repaired: false }
  const raw = value.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1')
  const data = schemas[r.format].parse(JSON.parse(raw))
  if (r.format === 'outline' && schemas.outline.parse(data).chapters.some((v, i) => v.order !== i + 1))
    throw Error('order')
  if (r.format === 'analysis' && schemas.analysis.parse(data).some((v, i) => v.order !== i + 1))
    throw Error('order')
  const seen = new Set<string>(),
    assets = new Set(r.assetIds),
    sources = new Set(r.sourceIds)
  function visit(v: unknown, depth = 0) {
    if (depth > 32) throw Error('depth')
    if (!v || typeof v !== 'object') return
    for (const [k, x] of Object.entries(v)) {
      if (['__proto__', 'constructor', 'prototype', 'command', 'action', 'tool_calls'].includes(k))
        throw Error('field')
      if ((k === 'sceneId' || k === 'id') && typeof x === 'string') {
        if (seen.has(x)) throw Error('duplicate')
        seen.add(x)
      }
      if (k === 'assetId' && !assets.has(String(x))) throw Error('asset')
      if (k === 'sourceId' && !sources.has(String(x))) throw Error('source')
      if (k === 'sourceIds' && (!Array.isArray(x) || x.some((s) => !sources.has(s)))) throw Error('source')
      visit(x, depth + 1)
    }
  }
  visit(data)
  return { text: raw, repaired: raw !== value.trim(), data }
}
