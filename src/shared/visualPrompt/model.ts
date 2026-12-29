import { z } from 'zod'
import { uid } from '../script/model'
import type { Board } from '../storyboard/model'
export const fields = [
  'subject',
  'character',
  'action',
  'expression',
  'objects',
  'environment',
  'background',
  'time',
  'weather',
  'light',
  'angle',
  'shot',
  'lens',
  'composition',
  'palette',
  'style',
  'mood',
  'material',
  'ratio',
  'exclude',
  'position',
  'margin',
  'season',
  'effects',
  'period',
  'technical'
] as const
export const groups = {
  Character: [
    'role',
    'age',
    'appearance',
    'face',
    'skin',
    'hair',
    'hairColor',
    'eyes',
    'brows',
    'beard',
    'build',
    'height',
    'features',
    'accessories',
    'personality',
    'expression',
    'notes'
  ],
  Costume: ['upper', 'lower', 'outer', 'footwear', 'accessories', 'colors', 'materials', 'season', 'notes'],
  Location: [
    'type',
    'country',
    'region',
    'period',
    'architecture',
    'interior',
    'layout',
    'furniture',
    'materials',
    'colors',
    'lighting',
    'weather',
    'source',
    'notes'
  ],
  Object: ['type', 'geometry', 'colors', 'materials', 'dimensions', 'features', 'notes']
} as const
export const kinds = ['Character', 'Costume', 'Location', 'Object'] as const
export const models = [
  'Generic',
  'OpenAI',
  'Imagen',
  'Gemini',
  'Stable Diffusion',
  'SDXL',
  'FLUX',
  'ComfyUI',
  'Local',
  'Custom'
] as const
export const modes = ['Strict', 'Balanced', 'Flexible', 'Custom'] as const
export const variations = [
  'Camera',
  'Lighting',
  'Composition',
  'Mood',
  'Background',
  'Creative',
  'Style'
] as const
export const lengths = ['Minimal', 'Short', 'Standard', 'Detailed', 'Cinematic Detailed', 'Custom'] as const
export const scopes = [
  'Images',
  'All',
  'Chapter',
  'Selection',
  'Scene',
  'Shot',
  'Missing',
  'Changed',
  'Character',
  'Location',
  'Review',
  'Failed',
  'Favorites'
] as const
export const refTypes = [
  'Character',
  'Face',
  'Costume',
  'Style',
  'Location',
  'Object',
  'Color',
  'Composition'
] as const
export const detailKeys = [
  'brush',
  'canvas',
  'thickness',
  'harmony',
  'edges',
  'surface',
  'shadow',
  'contrast',
  'detail',
  'atmosphere',
  'direction',
  'lightIntensity',
  'temperature',
  'hardness',
  'ambient',
  'highlights',
  'diffusion',
  'haze',
  'aperture',
  'depth',
  'focus',
  'perspective',
  'blur',
  'height',
  'tilt',
  'distance',
  'framing',
  'primary',
  'secondary',
  'accent',
  'backgroundColor',
  'highlight',
  'shade',
  'saturation',
  'emotion',
  'equipment',
  'structure',
  'safety',
  'components',
  'scale'
] as const
const key = z.string().min(1).max(255),
  text = z.string().max(16000),
  num = z.int().nonnegative(),
  flag = z.boolean(),
  pair = z.tuple([z.string().max(4000), z.string().max(4000)]),
  ids = z.array(key).max(1000)
export type Pair = z.infer<typeof pair>
export type Field = (typeof fields)[number]
export type Kind = (typeof kinds)[number]
export type Target = (typeof models)[number]
export type Scope = (typeof scopes)[number]
export type Variation = (typeof variations)[number]
const ref = z.strictObject({ id: key, type: z.enum(refTypes), primary: flag })
const refs = z.array(ref).max(64)
const traits = z.record(z.string().regex(/^[a-zA-Z]{1,32}$/), pair)
export const profile = z.strictObject({
  id: key,
  kind: z.enum(kinds),
  name: pair,
  owner: z.string().max(255),
  outfit: z.string().max(255),
  traits,
  locks: ids,
  refs,
  version: num
})
export type Profile = z.infer<typeof profile>
const actor = z.strictObject({
  id: key,
  outfit: z.string().max(255),
  position: pair,
  facing: pair,
  action: pair,
  expression: pair,
  interaction: pair,
  distance: pair,
  scale: pair,
  occlusion: pair
})
export type Actor = z.infer<typeof actor>
const binding = z.strictObject({
  cast: z.array(actor).max(20),
  location: z.string().max(255),
  objects: ids,
  refs,
  elapsed: flag,
  exception: z.string().max(500)
})
export type Binding = z.infer<typeof binding>
const structured = z.partialRecord(z.enum(fields), pair)
export type Intent = z.infer<typeof structured>
const params = z.strictObject({
  width: z.int().min(64).max(16384),
  height: z.int().min(64).max(16384),
  count: z.int().min(1).max(100),
  seed: z.int().min(-1).max(4294967295),
  steps: z.int().min(1).max(250),
  guidance: z.number().min(0).max(50),
  quality: z.enum(['low', 'medium', 'high', 'auto']),
  format: z.enum(['png', 'jpeg', 'webp'])
})
export type Params = z.infer<typeof params>
const config = z.strictObject({
  style: z.int().min(0).max(66),
  styleLock: flag,
  palette: pair,
  mode: z.enum(modes),
  length: z.enum(lengths),
  limit: z.int().min(1).max(32000),
  target: z.enum(models),
  params,
  global: structured,
  details: z.partialRecord(z.enum(detailKeys), pair),
  refs
})
export type Config = z.infer<typeof config>
export const content = z.strictObject({ en: text, ko: text, negative: text })
const snapshot = content.extend({
  intent: structured.optional(),
  id: key,
  parent: z.string().max(255),
  at: num,
  author: key,
  change: key,
  source: key,
  profiles: ids,
  style: key,
  target: z.enum(models),
  params,
  star: flag
})
export type Version = z.infer<typeof snapshot>
export const document = z.strictObject({
  id: key,
  storyboard: key,
  scene: key,
  shot: key,
  revision: num,
  created: num,
  updated: num,
  link: binding,
  intent: structured,
  locks: ids,
  manual: ids,
  versions: z.array(snapshot).max(200),
  selected: z.string().max(255),
  approved: z.string().max(255),
  star: flag,
  issues: ids,
  alternative: flag
})
export type Doc = z.infer<typeof document>
const action = z.strictObject({
  shot: key,
  version: key,
  rank: num,
  enabled: flag,
  count: z.int().min(1).max(100),
  approved: flag,
  hash: key
})
export const library = z
  .strictObject({
    v: z.literal(1),
    projectId: key,
    config,
    profiles: z.array(profile).max(3000),
    docs: z.array(document).max(6000),
    jobs: z.array(action).max(6000),
    pending: z.array(key).max(6000),
    failed: z.array(key).max(6000)
  })
  .refine((b) => {
    const unique = (a: string[]) => new Set(a).size === a.length
    return (
      unique(b.docs.map((v) => v.shot)) &&
      unique(b.docs.map((v) => v.id)) &&
      unique(b.profiles.map((v) => v.id)) &&
      unique(b.jobs.map((v) => v.shot)) &&
      b.docs.every(
        (d) =>
          unique(d.versions.map((v) => v.id)) &&
          (!d.selected || d.versions.some((v) => v.id === d.selected)) &&
          (!d.approved || d.versions.some((v) => v.id === d.approved))
      )
    )
  })
export type Book = z.infer<typeof library>
export const emptyLink = (): Binding => ({
  cast: [],
  objects: [],
  location: '',
  refs: [],
  elapsed: false,
  exception: ''
})
export function draft(b: Board, scene: string, shot: string): Doc {
  const now = Date.now()
  return {
    id: uid(),
    storyboard: b.id,
    scene,
    shot,
    revision: 0,
    created: now,
    updated: now,
    link: emptyLink(),
    intent: {},
    locks: [],
    manual: [],
    versions: [],
    selected: '',
    approved: '',
    star: false,
    issues: [],
    alternative: false
  }
}
export function start(b: Board): Book {
  const p = b.profile,
    g = p.style === 'Oil Painting',
    tech = b.settings.style === 'Industrial' || b.settings.style === 'Career'
  return {
    v: 1,
    projectId: b.projectId,
    docs: [],
    profiles: [],
    pending: [],
    failed: [],
    jobs: [],
    config: {
      style: g
        ? 60
        : tech
          ? 4
          : p.style === '3D Render'
            ? 40
            : p.style === 'Watercolor'
              ? 23
              : p.style === 'Technical Illustration'
                ? 50
                : 10,
      styleLock: p.locked,
      mode: 'Balanced',
      length: 'Standard',
      limit: 1400,
      palette: [p.palette, p.palette],
      target: 'Generic',
      params: {
        width: b.width,
        height: b.height,
        count: 1,
        seed: -1,
        guidance: 6,
        steps: 28,
        quality: 'auto',
        format: 'png'
      },
      global: {
        exclude: [
          'watermarks, added text, logos, distorted anatomy, duplicate subjects',
          '워터마크, 추가 문자, 로고, 인체 왜곡, 인물 복제'
        ]
      },
      details: {},
      refs: p.reference ? [{ id: p.reference, type: 'Style', primary: true }] : []
    }
  }
}
export const current = (d?: Doc) => d?.versions.find((v) => v.id === d.selected)
export const duo = (en: string, ko = en): Pair => [en, ko]
export function both(a: Pair[], sep = ', '): Pair {
  const side = (i: number) => [...new Set(a.map((v) => v[i]?.trim()).filter(Boolean))].join(sep)
  return [side(0), side(1)]
}
