import { z } from 'zod'
import { active, sequenceSettings, type Project, type FrameRate } from '../project'
import { clusters } from '../titles/rich'
import {
  byTime,
  uuid,
  makeCue,
  freshTrack,
  track,
  getBook,
  book,
  source,
  type Track,
  type Book,
  type Cue,
  type Word
} from './model'
import { weight, frame, seconds, estimateWords, validWords, overlap } from './timing'
import { segment, type Settings, type Part } from './segment'
import { matches } from './keywords'
import { config, modes, type Config } from './options'
export { config, defaults, modes, policies, type Config } from './options'

const index = z.int().min(0).max(1e9)
export function distribute(parts: Part[], r: FrameRate, opts: Config) {
  const { start, end, options: o, mode, fixed } = opts
  const min = Math.max(1, Math.ceil((o.min * r.num) / r.den)),
    max = Math.max(min, Math.floor((o.max * r.num) / r.den))
  let weights = parts.map((v) => (mode === 'fixed' ? fixed : weight(v.text) / o.cps))
  const pause = frame(o.pause, r)
  const fit = (mode === 'proportional' || mode === 'reading') && end > 0
  const room = end - start - (parts.length - 1) * pause
  if (end && room < parts.length * min) throw Error('short')
  let lengths = weights.map((n) => Math.max(min, Math.min(max, frame(n, r))))
  if (fit) {
    const total = Math.min(room, max * parts.length)
    const extra = total - min * parts.length
    let remaining = extra
    lengths = parts.map(() => min)
    for (let j = 0; j < parts.length && remaining > 0; j++) {
      const sum = weights.reduce((a, b) => a + b, 0)
      if (sum === 0) break
      let cumulative = 0,
        prev = 0,
        added = 0
      const next = weights.slice()
      for (const [i, w] of weights.entries()) {
        cumulative += w
        const goal = Math.round((cumulative / sum) * remaining)
        const amount = Math.min(max - lengths[i], goal - prev)
        prev = goal
        lengths[i] += amount
        added += amount
        if (lengths[i] === max) next[i] = 0
      }
      if (!added) break
      remaining -= added
      weights = next
    }
  }
  let cursor = start
  return parts.map((part, i) => {
    const startFrame = cursor,
      endFrame = cursor + lengths[i]
    if (end && endFrame > end) throw Error('short')
    cursor = endFrame + pause
    return { startFrame, endFrame, part }
  })
}
const schema = z.object({
  planId: z.string(),
  schemaVersion: z.literal(1),
  projectId: z.string(),
  sequenceId: z.string(),
  sourceRevision: index,
  sourceType: z.string(),
  sourceLanguage: z.string(),
  targetLanguages: z.array(z.string()),
  targetTrackIds: z.array(z.string()),
  timingMode: z.enum(modes),
  timingSource: source,
  stylePresetId: z.number(),
  brandKitId: z.string().optional(),
  target: track,
  generatedCues: track.shape.cues,
  wordTimings: z.number(),
  generatedHighlights: z.number(),
  warnings: z.array(z.string()),
  conflicts: z.array(z.string()),
  validationResult: z.boolean(),
  config,
  characters: z.number(),
  removedIds: z.array(z.string())
})
export type SubtitlePlan = z.infer<typeof schema>
export type Context = { projectId: string; sequenceId: string; revision: number; r: FrameRate; b: Book }
export const context = (p: Project, revision: number): Context => ({
  projectId: p.id,
  sequenceId: active(p).id,
  revision,
  r: sequenceSettings(p).frameRate,
  b: getBook(active(p))
})
function merge(b: Book, plan: SubtitlePlan) {
  const prev = b.tracks.find((t) => t.id === plan.target.id)
  const del = new Set(plan.removedIds)
  const list = [...(prev?.cues.filter((c) => !del.has(c.id)) ?? []), ...plan.generatedCues].sort(byTime)
  const next = prev?.cues.length
    ? { ...prev, cues: list, metadata: { ...prev.metadata, ...plan.target.metadata } }
    : { ...plan.target, cues: list }
  return {
    ...b,
    tracks: (prev ? b.tracks.map((t) => (t === prev ? next : t)) : [...b.tracks, next]).map((t) =>
      !del.size
        ? t
        : {
            ...t,
            cues: t.cues.map((c) =>
              !t.locked && !c.locked && c.linkedCueIds
                ? { ...c, linkedCueIds: c.linkedCueIds.filter((id) => !del.has(id)) }
                : c
            )
          }
    )
  }
}
function removable(t: Track | undefined, cfg: Config) {
  return (
    t?.cues
      .filter(
        (c) =>
          !c.locked &&
          (cfg.policy === 'generated'
            ? c.generated
            : cfg.policy === 'range' && c.startFrame >= cfg.start && c.endFrame <= cfg.end)
      )
      .map((c) => c.id) ?? []
  )
}
export function createSubtitlePlan(
  ctx: Context,
  target: Track,
  data: string | Cue[],
  input: Config,
  measure?: (g: string) => number
) {
  const { r, b } = ctx,
    cfg = config.parse(input),
    warnings = new Set<string>(),
    conflicts: string[] = []
  if (cfg.policy === 'range' && !cfg.end) throw Error('timestamp')
  const old = cfg.policy === 'new' ? undefined : b.tracks.find((t) => t.id === target.id)
  const t =
    cfg.policy === 'new' ? { ...target, id: uuid(), locked: false, sequenceId: ctx.sequenceId } : target
  if (old?.locked || t.locked) throw Error('locked')
  const o = cfg.options
  let list: Cue[]
  if (typeof data === 'string') {
    const parts = segment(data, o, measure)
    list = distribute(parts, r, cfg).map(({ part, startFrame, endFrame }) => {
      if (part.warning) warnings.add('wrap')
      const c = makeCue(t.id, part.text, startFrame, endFrame, 'Estimated')
      c.sourceType = 'script'
      c.metadata = { lineBreaks: part.breaks }
      return c
    })
  } else list = data
  if (!list.length) throw Error('empty')
  const existing = old && old.cues.length > 0
  let wordTimings = 0,
    generatedHighlights = 0,
    characters = 0
  const generatedCues = list.map((raw) => {
    const c: Cue = {
      ...raw,
      id: uuid(),
      trackId: t.id,
      generated: true,
      keywords: cfg.keywords || raw.keywords,
      linkedCueIds: undefined
    }
    if (existing) {
      c.styleId ??= target.defaultStyleId
      c.styleOverrides ??= target.custom
      c.animation ??= target.animation
      c.highlight ??= target.highlight
    }
    if (cfg.estimate && !c.wordTimings?.length) c.wordTimings = estimateWords(c, r)
    if (c.timingSource === 'Estimated' || c.wordTimings?.some((w) => w.timingSource === 'Estimated'))
      warnings.add('estimated')
    if (!validWords(c, r)) throw Error('word')
    wordTimings += c.wordTimings?.length ?? 0
    if (c.keywords) generatedHighlights += matches(c.text, b.dictionary).length
    const chars = clusters(c.text).length
    characters += chars
    if (chars / seconds(c.endFrame - c.startFrame, r) > o.cps) warnings.add('speed')
    return c
  })
  const plan: SubtitlePlan = {
    planId: uuid(),
    schemaVersion: 1,
    projectId: ctx.projectId,
    sequenceId: ctx.sequenceId,
    sourceRevision: ctx.revision,
    sourceType: list[0].sourceType,
    sourceLanguage: t.languageCode,
    targetLanguages: [t.languageCode],
    targetTrackIds: [t.id],
    timingMode: cfg.mode,
    timingSource: list[0].timingSource,
    stylePresetId: t.defaultStyleId,
    brandKitId: t.brandKitId,
    target: { ...t, cues: [] },
    generatedCues,
    wordTimings,
    generatedHighlights,
    warnings: [...warnings],
    conflicts,
    validationResult: true,
    config: cfg,
    characters,
    removedIds: removable(old, cfg)
  }
  const joined = merge(b, plan).tracks.find((v) => v.id === t.id)!
  const bad = overlap({ ...joined, allowOverlap: cfg.policy === 'empty' ? false : joined.allowOverlap })
  for (const c of generatedCues) if (bad.has(c.id)) conflicts.push(c.id)
  plan.validationResult = conflicts.length === 0
  return schema.parse(plan)
}
export function validateSubtitlePlan(ctx: Context, input: SubtitlePlan) {
  const p = schema.parse(input),
    old = ctx.b.tracks.find((t) => t.id === p.target.id)
  if (
    !p.validationResult ||
    p.conflicts.length ||
    !p.generatedCues.length ||
    p.projectId !== ctx.projectId ||
    p.sequenceId !== ctx.sequenceId ||
    p.sourceRevision !== ctx.revision ||
    old?.locked ||
    p.target.locked ||
    p.target.sequenceId !== ctx.sequenceId ||
    p.targetTrackIds[0] !== p.target.id ||
    (p.config.policy === 'new' && old)
  )
    throw Error('stale')
  if (JSON.stringify(p.removedIds) !== JSON.stringify(removable(old, p.config))) throw Error('stale')
  const next = book.parse(merge(ctx.b, p)),
    t = next.tracks.find((t) => t.id === p.target.id)!
  const bad = overlap({ ...t, allowOverlap: p.config.policy === 'empty' ? false : t.allowOverlap })
  if (p.generatedCues.some((c) => bad.has(c.id) || !validWords(c, ctx.r))) throw Error('overlap')
  return next
}
export const previewSubtitlePlan = validateSubtitlePlan
export const applySubtitlePlan = validateSubtitlePlan
export const cancelSubtitlePlan = (p: SubtitlePlan) => ({ ...p, validationResult: false, generatedCues: [] })
export const regenerateSubtitlePlan = (ctx: Context, p: SubtitlePlan) =>
  createSubtitlePlan(ctx, p.target, p.generatedCues, p.config)
export const serializeSubtitlePlan = (p: SubtitlePlan) => JSON.stringify(schema.parse(p))
export function transcriptWords(
  words: Word[],
  r: FrameRate,
  sequenceId: string,
  language: string,
  o: Settings
) {
  const t = freshTrack(sequenceId, 1, language)
  let start = 0
  for (let end = 1; end <= words.length; end++) {
    const x = words[end - 1],
      next = words[end]
    if (
      next &&
      x.endTime <= next.startTime &&
      next.startTime - x.endTime < o.pause &&
      next.endTime - words[start].startTime <= o.max &&
      words
        .slice(start, end + 1)
        .map((w) => w.text)
        .join(' ').length <=
        o.chars * o.lines
    )
      continue
    const group = words.slice(start, end),
      text = group.map((w) => w.text).join(' ')
    const c = makeCue(t.id, text, frame(group[0].startTime, r), frame(x.endTime, r), group[0].timingSource)
    let pos = 0
    c.wordTimings = group.map((w) => {
      const a = pos
      pos += w.text.length + 1
      return { ...w, characterStart: a, characterEnd: pos - 1 }
    })
    if (!validWords(c, r)) throw Error('word')
    t.cues.push(c)
    start = end
  }
  return t
}
