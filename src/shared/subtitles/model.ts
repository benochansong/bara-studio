import { z } from 'zod'
import { design, ink, styled } from '../titles/model'
import type { Sequence } from '../project'
const id = z.string().min(1).max(255),
  frame = z.int().min(0).max(1_000_000_000),
  unit = z.number().min(0).max(1),
  ms = z.number().min(0).max(1e12)
export const source = z.enum([
  'Manual',
  'Imported',
  'Estimated',
  'SpeechRecognition',
  'ForcedAlignment',
  'TTS'
])
export const styleId = z.int().min(1).max(50)
export const pos = z.object({ x: unit, y: unit })
export const guard = z
  .object({ top: unit, bottom: unit, left: unit, right: unit })
  .refine((s) => s.top + s.bottom <= 0.95 && s.left + s.right <= 0.95)
const effect = z.enum(['color', 'bold', 'scale', 'box', 'underline', 'glow', 'stroke', 'pop', 'sweep'])
export const highlight = z.object({
  mode: z.enum([
    'off',
    'current',
    'previous',
    'upcoming',
    'progressive',
    'word',
    'phrase',
    'keyword',
    'range',
    'karaoke'
  ]),
  effect,
  active: ink,
  completed: ink,
  upcoming: ink,
  scale: z.number().min(0.1).max(4),
  duration: ms,
  speed: z.number().min(0.01).max(20),
  ease: z.enum(['linear', 'smooth', 'ease-in', 'ease-out', 'ease-in-out']),
  fill: z.enum(['word', 'character', 'continuous', 'line', 'progressive', 'dual']),
  reverse: z.boolean(),
  soft: unit,
  glow: unit,
  offset: z.number().min(-60).max(60),
  words: z.int().min(0).max(100),
  start: frame,
  end: frame
})
export const anim = z.object({
  id: z.int().min(1).max(20),
  duration: frame,
  delay: frame,
  intensity: z.number().min(0).max(3),
  ease: highlight.shape.ease,
  direction: z.number().min(-360).max(360),
  stagger: z.number().min(0).max(600),
  scale: z.number().min(0.1).max(4),
  opacity: unit
})
export const animation = z.object({ enter: anim, exit: anim })
export const dictionary = z.object({
  terms: z.array(id).max(3000),
  exclude: z.array(id).max(3000),
  whole: z.boolean(),
  sensitive: z.boolean(),
  detect: z.boolean(),
  color: ink,
  effect
})
export const speaker = z.object({
  id,
  name: id,
  label: z.string().max(128),
  color: ink,
  styleId: styleId.optional(),
  position: pos.optional(),
  description: z.string().max(500)
})
export const word = z
  .object({
    id,
    text: z.string().min(1).max(5000),
    startTime: ms,
    endTime: ms,
    characterStart: frame,
    characterEnd: frame,
    confidence: unit.optional(),
    highlightStyle: effect.optional(),
    timingSource: source
  })
  .refine((v) => v.endTime > v.startTime && v.characterEnd > v.characterStart)
export const cue = z
  .object({
    id,
    trackId: id,
    startFrame: frame,
    endFrame: frame,
    text: z.string().max(10000),
    textRuns: design.shape.runs.optional(),
    speakerId: id.optional(),
    language: id.optional(),
    styleId: styleId.optional(),
    styleOverrides: styled.optional(),
    position: pos.optional(),
    alignment: design.shape.align.optional(),
    wordTimings: z.array(word).max(5000).optional(),
    animation: animation.optional(),
    highlight: highlight.optional(),
    sourceType: id,
    timingSource: source,
    confidence: unit.optional(),
    sourceCueId: id.optional(),
    linkedCueIds: z.array(id).max(500).optional(),
    reviewed: z.boolean().optional(),
    locked: z.boolean().optional(),
    disabled: z.boolean().optional(),
    generated: z.boolean().optional(),
    reviewWords: z.boolean().optional(),
    audioId: id.optional(),
    keywords: z.boolean().optional(),
    original: z
      .object({ startMs: ms, endMs: ms, source, words: z.array(word).max(5000).optional() })
      .optional(),
    metadata: z
      .object({
        identifier: z.string().max(500).optional(),
        settings: z.string().max(1000).optional(),
        voice: id.optional(),
        size: unit.optional(),
        origin: id.optional(),
        lineBreaks: z.array(frame).optional()
      })
      .optional()
  })
  .refine((c) => c.endFrame > c.startFrame)
export const track = z.object({
  id,
  sequenceId: id,
  name: id,
  language: id,
  languageCode: id,
  role: z.enum(['primary', 'secondary', 'additional', 'accessibility']),
  visible: z.boolean(),
  locked: z.boolean(),
  enabled: z.boolean(),
  solo: z.boolean().optional(),
  export: z.boolean(),
  allowOverlap: z.boolean(),
  defaultStyleId: styleId,
  cues: z.array(cue).max(50000),
  metadata: z.object({
    header: z.string().max(4000).optional(),
    blocks: z.array(z.string().max(100000)).max(2000).optional()
  }),
  schemaVersion: z.literal(1),
  custom: styled.optional(),
  animation: animation.optional(),
  highlight: highlight.optional(),
  safe: guard,
  labels: z.boolean(),
  brandKitId: id.optional(),
  brandLinked: z.boolean().optional()
})
export const book = z
  .object({
    version: z.literal(1),
    tracks: z.array(track).min(1).max(64),
    speakers: z.array(speaker).max(2000),
    dictionary,
    mode: z.enum(['burn', 'off', 'embed', 'srt', 'vtt']),
    dual: z.enum(['custom', 'primaryAbove', 'secondaryAbove', 'opposite'])
  })
  .refine((b) => {
    const ids = new Set<string>()
    for (const t of b.tracks) {
      if (ids.has(t.id)) return false
      ids.add(t.id)
      for (const c of t.cues) {
        if (c.trackId !== t.id || ids.has(c.id)) return false
        ids.add(c.id)
      }
    }
    return true
  })
export type Book = z.infer<typeof book>
export type Track = z.infer<typeof track>
export type Cue = z.infer<typeof cue>
export type Word = z.infer<typeof word>
export type Speaker = z.infer<typeof speaker>
export type Source = z.infer<typeof source>
export type Animation = z.infer<typeof animation>
export type Highlight = z.infer<typeof highlight>
export type Dictionary = z.infer<typeof dictionary>
export const uuid = () => crypto.randomUUID()
export function freshTrack(
  sequenceId: string,
  n = 1,
  languageCode = n === 2 ? 'en' : 'ko',
  id: string = uuid()
): Track {
  const language = languageCode === 'ko' ? '한국어' : languageCode === 'en' ? 'English' : languageCode
  return {
    id,
    sequenceId,
    languageCode,
    language,
    name: 'S' + n + ' · ' + language,
    role: n === 1 ? 'primary' : n === 2 ? 'secondary' : n === 4 ? 'accessibility' : 'additional',
    schemaVersion: 1,
    visible: true,
    enabled: true,
    export: true,
    locked: false,
    allowOverlap: false,
    defaultStyleId: n === 2 ? 6 : 2,
    cues: [],
    metadata: {},
    safe: { left: 0.065, right: 0.065, top: 0.08, bottom: 0.08 },
    labels: true
  }
}
export function emptyBook(s: Pick<Sequence, 'id'>): Book {
  return {
    version: 1,
    tracks: [freshTrack(s.id, 1, 'ko', 'S1')],
    speakers: [],
    dictionary: {
      terms: [],
      exclude: [],
      whole: false,
      sensitive: false,
      detect: true,
      color: '#ffd447',
      effect: 'bold'
    },
    mode: 'burn',
    dual: 'secondaryAbove'
  }
}
export const getBook = (s: Sequence) => s.captions ?? emptyBook(s)
export function makeCue(
  trackId: string,
  text: string,
  startFrame: number,
  endFrame: number,
  timingSource: Source = 'Manual'
): Cue {
  return { id: uuid(), trackId, text, startFrame, endFrame, timingSource, sourceType: timingSource }
}
export const byTime = (a: Cue, b: Cue) =>
  a.startFrame - b.startFrame || a.endFrame - b.endFrame || a.id.localeCompare(b.id)
export function lastCue(b?: Book) {
  let result = 0
  for (const t of b?.tracks ?? []) for (const c of t.cues) result = Math.max(c.endFrame, result)
  return result
}
export class CueIndex {
  readonly list: Cue[]
  readonly ends: number[] = []
  constructor(c: Cue[]) {
    this.list = [...c].sort(byTime)
    let n = 0
    for (const v of this.list) this.ends.push((n = Math.max(n, v.endFrame)))
  }
  between(start: number, end: number) {
    let l = 0,
      h = this.list.length
    while (l < h) {
      const m = (l + h) >>> 1
      if (this.list[m].startFrame < end) l = m + 1
      else h = m
    }
    const hits: Cue[] = []
    for (let i = l - 1; i >= 0 && this.ends[i] > start; i--)
      if (this.list[i].endFrame > start) hits.push(this.list[i])
    return hits.reverse()
  }
  at(frame: number) {
    return this.between(frame, Math.floor(frame) + 1)
  }
}
const cache = new WeakMap<Cue[], CueIndex>()
export function indexOfCues(c: Cue[]) {
  let i = cache.get(c)
  if (!i) {
    i = new CueIndex(c)
    cache.set(c, i)
  }
  return i
}
