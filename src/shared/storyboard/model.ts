import { z } from 'zod'
import * as c from './catalog'
import { methods } from '../sync/model'
const id = z.string().min(1).max(255),
  str = z.string().max(4000),
  ids = z.array(id).max(2000),
  n = z.int().min(0).max(1e9),
  flag = z.boolean(),
  sec = z.number().nonnegative().max(864000)
const settings = z
  .strictObject({
    input: z.enum(c.inputs),
    selection: str,
    mode: z.enum(c.modes),
    style: z.enum(c.styles),
    pace: z.enum(['Ultra', 'Fast', 'Dynamic', 'Standard', 'Documentary', 'Detailed', 'Custom']),
    min: sec,
    max: sec,
    avg: sec,
    count: z.int().min(0).max(3000),
    target: sec,
    density: z.number().min(0.1).max(5),
    variation: z.number().min(0).max(1),
    pause: sec,
    markers: z.array(n).max(5000),
    terms: str,
    lang: z.enum(['ko', 'en'])
  })
  .refine((v) => v.min > 0 && v.max >= v.min && v.avg > 0)
export type Settings = z.infer<typeof settings>
export function defaults(
  style: Settings['style'] = 'YouTube',
  target = 0,
  lang: Settings['lang'] = 'en'
): Settings {
  const pace: Settings['pace'] =
    style === 'Shorts'
      ? 'Fast'
      : ['Documentary', 'History', 'Economic'].includes(style)
        ? 'Documentary'
        : style === 'Industrial'
          ? 'Dynamic'
          : style === 'Custom'
            ? 'Custom'
            : 'Standard'
  const [min, max] = c.pace[pace]
  return {
    style,
    target,
    mode: 'Hybrid',
    input: 'Writer',
    selection: '',
    pace,
    min,
    max,
    avg: (min + max) / 2,
    count: 0,
    density: 1,
    variation: 0.5,
    pause: 0.65,
    markers: [],
    terms: '',
    lang
  }
}
export const profile = z.strictObject({
  style: z.enum(c.paintings),
  palette: str,
  lighting: str,
  contrast: str,
  camera: str,
  characters: str,
  clothes: str,
  locations: str,
  objects: str,
  environment: str,
  period: str,
  typography: str,
  brand: str,
  reference: str,
  locked: flag
})
export type Profile = z.infer<typeof profile>
export function continuity(style: Settings['style'], ko = false): Profile {
  const growth = style === 'Growth',
    tech = ['Science', 'Industrial'].includes(style)
  return {
    style: growth
      ? 'Oil Painting'
      : tech
        ? 'Technical Illustration'
        : style === 'History'
          ? 'Documentary Illustration'
          : style === 'Economic'
            ? 'Minimal Infographic'
            : 'Cinematic',
    palette: growth ? '#C09770 · #F4E2BC · #485967' : '#152137 · #4285FF · #F5F5F5',
    lighting: growth
      ? ko
        ? '따뜻한 창가 빛'
        : 'Warm window light'
      : ko
        ? '부드러운 자연광'
        : 'Soft daylight',
    contrast: ko ? '중간' : 'Medium',
    camera: growth ? 'Slow Zoom In' : 'Static',
    characters: '',
    clothes: '',
    locations: '',
    objects: '',
    environment: '',
    period: '',
    typography: style === 'Shorts' ? 'Bold 84' : 'Sans 56',
    brand: '',
    reference: '',
    locked: growth
  }
}
export const hint = z.strictObject({
  line: z.int().min(1).max(12),
  title: z.string().trim().min(1).max(120),
  english: z.string().max(200),
  visual: z.string().min(1).max(300),
  cut: flag
})
export const suggestions = z.strictObject({ scenes: z.array(hint).min(1).max(12) })
export type Hint = z.infer<typeof hint>
const line = z.strictObject({
  id,
  paragraph: id,
  chapter: id,
  revision: n,
  text: z.string().max(100000),
  spoken: z.string().max(160000),
  start: sec,
  end: sec,
  estimate: sec,
  source: z.enum(methods),
  clip: str,
  asset: str,
  cues: ids,
  words: z.array(z.tuple([str, sec, sec])).max(20000),
  keywords: z.array(str).max(64),
  english: str,
  visual: str,
  real: flag,
  claims: ids,
  evidence: ids,
  sources: ids,
  data: ids,
  verified: flag,
  model: str,
  hint: hint.optional()
})
export type Line = z.infer<typeof line>
const shot = z.strictObject({
  id,
  frames: n,
  visual: z.enum(c.visuals),
  description: str,
  asset: str,
  audio: str,
  camera: z.enum(c.cameras),
  angle: z.enum(c.angles),
  motion: z.enum(c.motions),
  intensity: z.number().min(0).max(1),
  focus: z.tuple([z.number(), z.number()]),
  transition: z.enum(c.transitions),
  fade: sec,
  graphic: z.enum(c.graphics),
  sound: str,
  sources: ids,
  review: z.enum(['Draft', 'Review', 'Approved']),
  disclosure: z.enum(c.disclosures),
  manual: flag
})
export type Shot = z.infer<typeof shot>
const scene = z.strictObject({
  id,
  chapter: id,
  title: str,
  parts: z.array(z.tuple([id, n, n])).max(20000),
  start: n,
  end: n,
  reason: str,
  roles: z.array(z.enum(c.roles)).min(1).max(30),
  priority: z.enum(c.priorities),
  footage: z.enum(c.footage),
  keywords: z.array(str).max(128),
  english: str,
  shots: z.array(shot).min(1).max(512),
  notes: str,
  locked: flag,
  manual: flag,
  star: flag,
  repeat: z.enum(['Auto', 'Intentional', 'Approved']),
  exception: str,
  updated: z.int().nonnegative(),
  created: z.int().nonnegative()
})
export type Scene = z.infer<typeof scene>
const unique = (a: { id: string }[]) => new Set(a.map((v) => v.id)).size === a.length
export const board = z
  .strictObject({
    v: z.literal(1),
    id,
    projectId: id,
    sequenceId: id,
    scriptId: id,
    title: str,
    sourceRevision: id,
    revision: n,
    created: z.int().nonnegative(),
    settings,
    profile,
    rate: z
      .strictObject({ num: z.int().positive(), den: z.int().positive() })
      .refine((v) => v.num / v.den >= 1 && v.num / v.den <= 240),
    width: n,
    height: n,
    chapters: z.array(z.strictObject({ id, title: str, locked: flag })).max(3000),
    lines: z.array(line).min(1).max(20000),
    scenes: z.array(scene).min(1).max(3000),
    warnings: z.array(str).max(5000),
    total: n
  })
  .refine((b) => {
    const lines = new Map(b.lines.map((l) => [l.id, l.text.length])),
      chapters = new Set(b.chapters.map((v) => v.id))
    return (
      unique(b.chapters) &&
      unique(b.lines) &&
      unique(b.scenes) &&
      unique(b.scenes.flatMap((s) => s.shots)) &&
      b.lines.every((l) => l.end > l.start && chapters.has(l.chapter)) &&
      b.scenes.every(
        (s, i) =>
          s.start === (b.scenes[i - 1]?.end ?? 0) &&
          s.end > s.start &&
          chapters.has(s.chapter) &&
          s.parts.every(([k, a, v]) => a < v && v <= (lines.get(k) ?? 0)) &&
          s.shots.every((h) => h.frames > 0) &&
          s.shots.reduce((n, h) => n + h.frames, 0) === s.end - s.start
      ) &&
      b.total === b.scenes.at(-1)?.end
    )
  })
export type Board = z.infer<typeof board>
export const indexLines = (b: Pick<Board, 'lines'>) => new Map(b.lines.map((l) => [l.id, l]))
export const narration = (m: Map<string, Line>, s: Pick<Scene, 'parts'>) =>
  s.parts
    .map(([id, a, b]) => m.get(id)!.text.slice(a, b))
    .join(' ')
    .trim()
export const locked = (b: Board, s: Scene) => s.locked || !!b.chapters.find((c) => c.id === s.chapter)?.locked
export const distinct = <T>(a: T[]) => [...new Set(a)]
