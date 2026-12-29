import { z } from 'zod'
import type { MediaAsset } from '../project'
const str = z.string().max(512),
  text = z.string().max(4000),
  tags = z.array(z.string().max(128)).max(128),
  sec = z.number().nonnegative().max(1e8)
export const kinds = ['Music', 'Sound Effects', 'Ambience', 'Voice', 'Foley', 'Other'] as const
export type Kind = (typeof kinds)[number]
export const providers = ['Local', 'Folder', 'Generated', 'Project'] as const
export const statuses = [
  'Unknown',
  'Needs Review',
  'User Created',
  'Generated Locally',
  'Verified Permission',
  'Attribution Required',
  'Commercial License',
  'Restricted'
] as const
export const terms = ['Unknown', 'Allowed', 'Denied'] as const
export const rights = z.strictObject({
  status: z.enum(statuses),
  creator: str,
  source: str,
  url: text,
  license: str,
  link: text,
  credit: z.boolean(),
  attribution: text,
  commercial: z.enum(terms),
  modification: z.enum(terms),
  downloaded: str,
  expires: str,
  evidence: text,
  notes: text
})
export type Rights = z.infer<typeof rights>
export function unknown(): Rights {
  return {
    status: 'Unknown',
    creator: '',
    source: '',
    url: '',
    license: '',
    link: '',
    credit: false,
    attribution: '',
    commercial: 'Unknown',
    modification: 'Unknown',
    downloaded: '',
    expires: '',
    notes: '',
    evidence: ''
  }
}
export const beat = z.strictObject({ at: sec, strong: z.boolean(), confidence: z.number().min(0).max(1) })
export type Beat = z.infer<typeof beat>
export const section = z
  .strictObject({ name: str, start: sec, end: sec, manual: z.boolean().optional() })
  .refine((v) => v.start < v.end)
export type Section = z.infer<typeof section>
export const loop = z.tuple([sec, sec]).refine(([a, b]) => a < b)
export const annotation = z.strictObject({
  kind: z.enum(kinds),
  title: str,
  description: text,
  category: str,
  subcategory: str,
  genre: tags,
  mood: tags,
  instruments: tags,
  scene: tags,
  tags,
  rating: z.int().min(0).max(5),
  favorite: z.boolean(),
  rights,
  bpm: z.number().min(10).max(500).optional(),
  locked: z.boolean(),
  beats: z.array(beat).max(30000).optional(),
  sections: z.array(section).max(500).optional(),
  loop: loop.optional(),
  key: str.optional()
})
export type Note = z.infer<typeof annotation>
export function note(kind: Kind = 'Other'): Note {
  return {
    kind,
    title: '',
    description: '',
    category: '',
    subcategory: '',
    genre: [],
    mood: [],
    instruments: [],
    scene: [],
    tags: [],
    rating: 0,
    favorite: false,
    rights: unknown(),
    locked: false
  }
}
export const libraryStamp = z.strictObject({
  projectOverride: z.boolean().optional(),
  version: z.literal(1),
  id: str,
  hash: str,
  provider: z.enum(providers),
  note: annotation
})
export const sourceFields = z.strictObject({
  artist: str,
  album: str,
  composer: str,
  title: str,
  genre: str,
  comments: text,
  copyright: text,
  artwork: z.boolean(),
  layout: str
})
export type Fields = z.infer<typeof sourceFields>
export const blank: Fields = {
  artist: '',
  album: '',
  composer: '',
  title: '',
  genre: '',
  comments: '',
  copyright: '',
  artwork: false,
  layout: ''
}
export type Analysis = {
  version: 1
  start: number
  duration: number
  peak: number
  rms: number
  peakTime: number
  energy: number
  dynamic: number
  lufs?: number
  truePeak?: number
  key?: string
  keyConfidence: number
  bpm?: number
  confidence: number
  alternatives: number[]
  interval?: number
  beats: Beat[]
  onsets: Beat[]
  sections: Section[]
  silence: [number, number][]
  suggested?: [number, number]
  wave: number[]
}
export type Summary = Pick<
  Analysis,
  | 'start'
  | 'duration'
  | 'peak'
  | 'rms'
  | 'peakTime'
  | 'bpm'
  | 'confidence'
  | 'key'
  | 'keyConfidence'
  | 'energy'
  | 'lufs'
  | 'truePeak'
  | 'suggested'
  | 'wave'
>
export type Item = {
  id: string
  asset: MediaAsset
  provider: (typeof providers)[number]
  folder?: string
  hash: string
  meta: Fields
  note: Note
  uses: number
  last?: string
  offline: boolean
  thumbnail?: { wave: number[]; peakTime: number }
  summary?: Summary
  updated: string
  recipe?: Recipe
}
export function summary(a: Analysis): Summary {
  const {
    start,
    duration,
    peak,
    rms,
    peakTime,
    bpm,
    confidence,
    key,
    keyConfidence,
    energy,
    lufs,
    truePeak,
    suggested
  } = a
  return {
    start,
    duration,
    peak,
    rms,
    peakTime,
    bpm,
    confidence,
    key,
    keyConfidence,
    energy,
    lufs,
    truePeak,
    suggested,
    wave: Array.from({ length: 64 }, (_, i) => Math.max(0, ...a.wave.slice(i * 16, i * 16 + 16)))
  }
}
export const nameOf = (a: Item) => a.note.title || a.meta.title || a.asset.name
export const seconds = (a: Item) => a.asset.metadata.duration ?? 0
export const tempo = (a: Item) => a.note.bpm ?? a.summary?.bpm
export const stamp = (a: Item) => ({
  version: 1 as const,
  id: a.id,
  hash: a.hash,
  provider: a.provider,
  note: a.note
})
export function projectItem(asset: MediaAsset, offline = false): Item {
  const link = asset.audioLibrary
  const n = note()
  n.tags = asset.tags
  n.favorite = asset.favorite
  n.description = asset.notes
  Object.assign(n.rights, {
    creator: asset.source.creator,
    url: asset.source.url,
    license: asset.license,
    attribution: asset.attribution
  })
  return {
    id: 'p/' + asset.id,
    provider: 'Project',
    asset,
    hash: link?.hash ?? '',
    meta: blank,
    note: link?.note ?? n,
    uses: 0,
    offline,
    updated: asset.modifiedAt
  }
}
export const folderOptions = z.strictObject({
  recursive: z.boolean(),
  extensions: tags,
  duplicates: z.enum(['skip', 'separate', 'merge']),
  metadata: z.boolean(),
  wave: z.boolean(),
  bpm: z.boolean(),
  copy: z.boolean(),
  watch: z.boolean(),
  kind: z.enum(kinds)
})
export type Options = z.infer<typeof folderOptions>
export const formats = ['wav', 'mp3', 'aac', 'm4a', 'flac', 'ogg', 'opus', 'aiff', 'aif', 'wma']
export const initial: Options = {
  recursive: true,
  extensions: formats,
  duplicates: 'skip',
  metadata: true,
  wave: false,
  bpm: false,
  copy: false,
  watch: false,
  kind: 'Other'
}
export type Folder = { id: string; path: string; options: Options }
export const criteria = z.strictObject({
  query: str,
  kind: str,
  seconds: z.tuple([sec, sec]),
  tempo: z.tuple([sec, sec]),
  rating: z.int().min(0).max(5),
  energy: z.tuple([sec, sec]),
  hz: sec,
  channels: sec,
  key: str,
  status: str,
  loop: z.boolean(),
  used: z.boolean(),
  favorite: z.boolean(),
  analyzed: str,
  mood: tags,
  genre: tags,
  instruments: tags
})
export type Filter = z.infer<typeof criteria>
export const all: Filter = {
  query: '',
  kind: '',
  seconds: [0, 0],
  tempo: [0, 0],
  rating: 0,
  energy: [0, 100],
  hz: 0,
  channels: 0,
  key: '',
  status: '',
  loop: false,
  used: false,
  favorite: false,
  analyzed: '',
  mood: [],
  genre: [],
  instruments: []
}
export const collection = z.strictObject({
  id: str,
  name: str.min(1),
  ids: z.array(str).max(50000),
  filter: criteria.optional()
})
export type Collection = z.infer<typeof collection>
export const preferences = z.strictObject({
  auto: z.boolean(),
  policy: z.enum(['pause', 'along', 'dim']),
  synonyms: z.array(z.tuple([str, str])).max(500),
  moods: tags,
  limit: z.int().min(8).max(2048)
})
export type Prefs = z.infer<typeof preferences>
export type Catalog = {
  version: 1
  items: Item[]
  folders: Folder[]
  collections: Collection[]
  prefs: Prefs
}
export const empty: Catalog = {
  version: 1,
  items: [],
  folders: [],
  collections: [],
  prefs: { auto: false, policy: 'pause', synonyms: [], moods: [], limit: 256 }
}
export const waves = [
  'Preset',
  'Sine',
  'Square',
  'Triangle',
  'Saw',
  'White',
  'Pink',
  'Filtered',
  'Sweep',
  'FM'
] as const
const pct = z.number().min(0).max(1)
export const recipe = z.strictObject({
  index: z.int().min(0).max(89),
  seed: z.int().min(0).max(2147483647),
  duration: z.number().min(0.03).max(180),
  start: z.number().min(10).max(20000),
  end: z.number().min(10).max(20000),
  volume: pct,
  attack: sec,
  decay: sec,
  sustain: pct,
  release: sec,
  filter: z.number().min(20).max(22000),
  resonance: pct,
  width: pct,
  movement: pct,
  density: pct,
  intensity: pct,
  wave: z.enum(waves),
  tempo: z.number().min(30).max(240),
  minor: z.boolean(),
  drums: z.int().min(0).max(4),
  bass: z.int().min(0).max(4),
  chords: z.int().min(0).max(4),
  pad: pct,
  melody: pct,
  intro: sec,
  outro: sec,
  loop: z.boolean()
})
export type Recipe = z.infer<typeof recipe>
export const creditColumns = [
  'title',
  'creator',
  'source',
  'url',
  'license',
  'link',
  'status',
  'credit',
  'attribution',
  'commercial',
  'modification',
  'expires',
  'downloaded',
  'evidence',
  'notes'
] as const
