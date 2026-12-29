import { beat, section } from '../library/model'
import { z } from 'zod'
import { digest } from '../duck/model'
import type { Project } from '../project'
const key = z.string().min(1).max(255),
  n = z.int().min(0).max(1e9),
  duration = z.number().min(0).max(86400),
  bool = z.boolean()
export const masters = ['narration', 'video', 'music', 'fixed', 'custom'] as const
export const groups = ['paragraph', 'sentence', 'topic', 'keyword', 'pause', 'marker', 'duration'] as const
export const kinds = [
  'Intro',
  'Hook',
  'Opening',
  'Explanation',
  'Detail',
  'Comparison',
  'Ranking',
  'Statistics',
  'Highlight',
  'Summary',
  'Outro',
  'Call To Action'
] as const
export const names = [
  'YouTube Information',
  'Economic Analysis',
  'Documentary',
  'Ranking Video',
  'Educational Video',
  'Technology News',
  'Cinematic',
  'YouTube Shorts',
  'Interview',
  'Custom'
]
export const korean = [
  '정보 전달형 유튜브',
  '경제 분석형',
  '다큐멘터리형',
  '순위 소개형',
  '교육형',
  '기술 뉴스형',
  '시네마틱형',
  '쇼츠형',
  '인터뷰형',
  '사용자 지정'
]
export const anchors = [
  'keyword',
  'endKeyword',
  'scene',
  'endScene',
  'sentence',
  'endSentence',
  'word',
  'endWord',
  'marker'
] as const
export const events = [
  'scene',
  'title',
  'number',
  'keyword',
  'transition',
  'ranking',
  'graph',
  'info',
  'success',
  'warning',
  'outro'
] as const
const mapping = z.object({
  id: key,
  type: z.enum(kinds).optional(),
  start: n.optional(),
  locked: bool.optional(),
  assets: z.array(key).max(100),
  keyword: z.string().max(255).optional(),
  focus: duration.optional(),
  effect: z.enum(['success', 'warning']).optional(),
  musicDb: z.number().min(-36).max(0).optional(),
  label: z.string().max(255).optional()
})
export const settings = z
  .object({
    master: z.enum(masters),
    group: z.enum(groups),
    preset: z.int().min(0).max(9),
    target: duration,
    interval: z.number().min(0.2).max(600),
    pause: duration,
    pins: z.array(n).max(10000),
    links: z.array(mapping).max(20000),
    terms: z.string().max(8000),
    visual: bool,
    motion: bool,
    music: bool,
    effects: bool,
    markers: bool,
    camera: z.int().min(-1).max(39),
    imageMin: duration,
    imageMax: duration,
    transition: z.int().min(0).max(60),
    transitionTime: z.number().min(0).max(4),
    speed: z.enum(['original', 'natural', 'flexible', 'custom']),
    min: z.number().min(0.25).max(1),
    max: z.number().min(1).max(4),
    hold: duration,
    loop: bool,
    subtitle: z.enum(['new', 'timing', 'regenerate', 'off']),
    lang: key,
    track: key.optional(),
    lead: z.int().min(-5000).max(5000),
    tail: z.int().min(-5000).max(5000),
    highlight: bool,
    anchor: z.enum(anchors),
    offset: z.int().min(-60000).max(60000),
    template: z.int().min(1).max(80),
    counter: bool,
    chart: z.enum(['none', 'bar', 'line', 'pie']),
    values: z.array(z.number().min(0).max(1e12)).max(100),
    song: key.optional(),
    otherSong: key.optional(),
    sound: key.optional(),
    event: z.enum(events),
    sounds: z.array(z.object({ event: z.enum(events), id: key })).max(50),
    repeat: bool,
    duck: bool,
    fade: duration,
    musicFrom: duration,
    musicTo: duration,
    cross: duration,
    beat: z.number().min(0).max(1),
    beatMarkers: bool,
    sectionPace: bool.optional(),
    grid: z
      .object({
        id: key,
        modifiedAt: z.string().max(100),
        bpm: z.number().min(10).max(500).optional(),
        confidence: z.number().min(0).max(1),
        onsets: n,
        energy: z.number(),
        beats: z.array(beat).max(30000),
        sections: z.array(section).max(500)
      })
      .optional(),
    bpm: z.number().min(0).max(500),
    minGap: duration,
    maxSounds: z.int().min(1).max(8),
    volume: z.number().min(-60).max(0),
    useVideo: bool,
    narrationTrack: key,
    narrative: key.optional()
  })
  .refine((c) => c.imageMin <= c.imageMax && c.imageMax > 0 && (!c.bpm || c.bpm >= 10))
export type Config = z.infer<typeof settings>
export function preset(i = 0): Config {
  return {
    preset: i,
    master: i === 6 ? 'music' : i === 8 ? 'video' : 'narration',
    group: groups[[0, 2, 0, 3, 1, 2, 4, 1, 4, 0][i]],
    target: 180,
    interval: [6, 7, 10, 4, 9, 4, 10, 2, 8, 6][i],
    pause: 0.8,
    links: [],
    pins: [],
    terms: '',
    visual: true,
    motion: ![2, 8].includes(i),
    music: true,
    effects: [3, 5, 7].includes(i),
    markers: true,
    camera: [0, 2, 16, 10, -1, 12, 11, 10, -1, 0][i],
    imageMin: [4, 5, 6, 3, 8, 3, 6, 1.5, 4, 4][i],
    imageMax: [7, 8, 10, 5, 15, 5, 12, 3, 8, 7][i],
    transition: [1, 1, 5, 15, 0, 11, 8, 0, 0, 1][i],
    transitionTime: i === 2 ? 0.6 : i === 7 ? 0.2 : 0.4,
    speed: i === 8 ? 'original' : 'natural',
    min: 0.9,
    max: 1.1,
    hold: 0,
    loop: false,
    subtitle: i === 6 ? 'off' : 'new',
    lang: 'ko',
    lead: i === 4 ? 140 : 80,
    tail: i === 4 ? 250 : 120,
    highlight: [1, 3, 5, 7].includes(i),
    anchor: 'keyword',
    offset: 0,
    template: [1, 21, 6, 34, 21, 11, 1, 72, 41, 1][i],
    counter: i === 1 || i === 3,
    chart: 'none',
    values: [],
    event: i === 3 ? 'ranking' : 'keyword',
    sounds: [],
    repeat: false,
    duck: true,
    fade: 1,
    musicFrom: 0,
    musicTo: 0,
    cross: 0,
    beat: i === 6 ? 0.8 : 0,
    beatMarkers: false,
    bpm: 0,
    minGap: 1,
    maxSounds: 1,
    volume: -18,
    useVideo: false,
    narrationTrack: 'A1'
  }
}
export const methods = [
  'tts',
  'word',
  'transcript',
  'approved',
  'manual',
  'estimated',
  'clip',
  'caption'
] as const
const scene = z.object({
  id: key,
  type: z.enum(kinds),
  start: n,
  end: n,
  lines: z.array(key),
  audio: z.array(key),
  transcript: z.array(key),
  visual: z.array(key),
  subtitles: z.array(key),
  animations: z.array(key),
  effects: z.array(key),
  sources: z.array(z.enum(methods)),
  locked: bool,
  manual: bool,
  revision: key,
  confidence: z.number().min(0).max(1).optional()
})
export type Scene = z.infer<typeof scene>
const item = z.object({
  id: key,
  scene: key,
  hash: key,
  kind: z.enum(['clip', 'cue', 'marker', 'transition', 'mix'])
})
export type Item = z.infer<typeof item>
export const state = z.object({
  v: z.literal(1),
  id: key,
  config: settings,
  saved: z.array(z.object({ name: key, config: settings })).max(40),
  scenes: z.array(scene).max(20000),
  owned: z.array(item).max(100000),
  duration: n,
  applied: z.iso.datetime()
})
export type State = z.infer<typeof state>
export type Scope = {
  mode: 'all' | 'selected' | 'range' | 'ripple' | 'preserve'
  ids: string[]
  exclude: string[]
  range?: [number, number]
  only?: 'subtitle' | 'motion' | 'music'
}
export const all: Scope = { mode: 'all', ids: [], exclude: [] }
export const codes = [
  'gap',
  'missing',
  'offline',
  'speed',
  'hold',
  'locked',
  'edited',
  'overlap',
  'target',
  'audio',
  'timing',
  'caption',
  'short',
  'still',
  'reuse',
  'transition',
  'graphic',
  'sound',
  'music',
  'duck',
  'beat',
  'estimate',
  'stale',
  'manual',
  'crop',
  'muted',
  'mismatch',
  'level',
  'pin',
  'clipping',
  'relink',
  'marker',
  'protected',
  'range'
] as const
export type Issue = {
  level: 'critical' | 'warning' | 'info'
  code: (typeof codes)[number]
  at: number
  detail: string
  scene?: string
}
export type Op = {
  id: string
  scene: string
  type: string
  track: string
  at: number
  length: number
  before?: number
  prior?: number
  rate?: number
  reason?: string
}
export type Plan = {
  id: string
  projectId: string
  sequenceId: string
  revision: string
  created: string
  old: number
  target: number
  end: number
  scenes: Scene[]
  issues: Issue[]
  ops: Op[]
  result: Project
  seal: string
  missing: number
  elapsed: number
}
export const stable = (...a: unknown[]) => 'as-' + digest(a).replaceAll('/', '-')
export type Link = Config['links'][number]
export type Line = {
  id: string
  text: string
  spoken: string
  display: string
  start: number
  end: number
  paragraph: number
  clip?: string
  track?: string
  source: (typeof methods)[number]
  speaker?: string
  words: { text: string; start: number; end: number; confidence?: number }[]
  transcript: string[]
}
export type Block = { scene: Scene; lines: Line[]; link?: Link }
export type Log = (
  code: Issue['code'],
  at: number,
  detail?: string,
  level?: Issue['level'],
  scene?: string
) => void
