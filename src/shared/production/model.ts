import { creator } from '../oneclick/model'
import { z } from 'zod'
import type { Project } from '../project'
import type { Settings as Writer } from '../script/model'
import type { Settings as Board } from '../storyboard/model'
export const labels = [
  ['Configuration', '제작 설정'],
  ['Research plan', '조사 계획'],
  ['Sources', '출처 수집'],
  ['Evidence', '근거 검토'],
  ['Script', '대본 작성'],
  ['Script review', '대본 검토'],
  ['Narration', '나레이션'],
  ['Speech timing', '음성 인식'],
  ['Segmentation', '장면 분할'],
  ['Storyboard', '스토리보드'],
  ['Visual prompts', '이미지 문안'],
  ['AI images', 'AI 이미지'],
  ['Stock media', '스톡 미디어'],
  ['Media review', '자료 검토'],
  ['Timeline', '타임라인'],
  ['Subtitles', '자막 동기화'],
  ['Motion & transitions', '모션과 전환'],
  ['Mix & master', '믹싱과 마스터링'],
  ['Quality review', '품질 검토'],
  ['Final export', '최종 출력']
] as const
export const parents = [
  [],
  [1],
  [2],
  [3],
  [1, 2],
  [4, 5],
  [6],
  [7],
  [5],
  [9],
  [10],
  [11],
  [10],
  [12, 13],
  [7, 10, 14],
  [8, 15],
  [15],
  [7, 15],
  [4, 6, 8, 14, 16, 17, 18],
  [19]
]
export const modes = ['Manual', 'Assisted', 'Semi Automatic', 'Automatic', 'Custom'] as const
export const research = ['None', 'Documents', 'Local', 'Official', 'Web', 'Custom'] as const
export const power = ['Auto', 'Low Memory', 'Balanced', 'Performance', 'Maximum Quality', 'Custom'] as const
export const kinds = [
  'Real Video',
  'AI Image',
  'Still Image',
  'Infographic',
  'Technical Diagram',
  'Text Animation'
] as const
export const names = [
  'YouTube Information',
  'Economic Analysis',
  'Career Guide',
  'Technology Documentary',
  'Self Development',
  'Educational Lecture',
  'Science Explained',
  'History Documentary',
  'YouTube Shorts',
  'Custom Production'
] as const
export const types: Writer['content'][] = [
  'Information',
  'Economy',
  'Career',
  'Documentary',
  'Growth',
  'Education',
  'Science',
  'History',
  'Shorts',
  'Custom'
]
export const styles: Board['style'][] = [
  'YouTube',
  'Economic',
  'Career',
  'Industrial',
  'Growth',
  'YouTube',
  'Science',
  'History',
  'Shorts',
  'Custom'
]
const str = z.string().max(500),
  id = str.min(1),
  time = z.int().nonnegative(),
  step = z.int().min(1).max(20),
  list = z.array(id).max(20000)
const setting = z.strictObject({
  topic: id.trim().min(1),
  preset: z.int().min(0).max(9),
  target: z.int().min(15).max(3600),
  audience: str,
  language: z.enum(['ko', 'en']),
  voice: str,
  look: str,
  ratio: z
    .array(z.int().min(0).max(100))
    .length(6)
    .refine((x) => x.reduce((s, v) => s + v, 0) === 100),
  research: z.enum(research),
  references: str,
  mode: z.enum(modes),
  auto: z.array(step).max(20),
  profile: z.enum(power),
  local: z.boolean(),
  music: z.boolean(),
  effects: z.boolean(),
  portrait: z.boolean(),
  height: z.enum(['720', '1080', '2160']),
  budget: z.number().nonnegative().max(1e6).nullable(),
  model: str,
  channel: str,
  pace: z.number().min(0.1).max(5),
  motion: z.number().min(0).max(1),
  transition: z.number().min(0).max(1),
  graphics: z.number().min(0).max(1),
  caption: z.enum(['Standard', 'Keywords', 'Words']),
  format: z.enum(['mp4', 'mov', 'webm'])
})
export type Config = z.infer<typeof setting>
export function defaults(i = 0, topic = ''): Config {
  return {
    preset: i,
    topic,
    target: [600, 900, 900, 1200, 540, 600, 600, 1200, 60, 180][i],
    language: 'ko',
    audience: '',
    voice: [
      'Friendly',
      'Professional',
      'Professional',
      'Documentary',
      'Warm',
      'Teacher',
      'Clear',
      'Documentary',
      'Dynamic',
      'Natural'
    ][i],
    look: [
      'Documentary',
      'Charts',
      'On location',
      'Cinematic',
      'Oil Painting',
      'Diagrams',
      'Technical Illustration',
      'Archives',
      'Portrait',
      'Natural'
    ][i],
    ratio:
      i === 4
        ? [10, 70, 15, 0, 0, 5]
        : i === 2
          ? [55, 5, 10, 20, 5, 5]
          : i === 1
            ? [20, 10, 10, 40, 10, 10]
            : [40, 30, 10, 10, 6, 4],
    research: [1, 2, 3, 6, 7].includes(i) ? 'Official' : 'Local',
    references: '',
    mode: 'Semi Automatic',
    auto: [9, 10, 11, 13],
    profile: 'Auto',
    local: true,
    music: false,
    effects: false,
    portrait: i === 8,
    height: '1080',
    budget: null,
    model: '',
    channel: '',
    pace: i === 8 ? 1.8 : i === 5 ? 0.8 : 1,
    motion: i === 4 ? 0.35 : 0.5,
    transition: i === 8 ? 0.7 : 0.2,
    graphics: i === 1 ? 0.9 : 0.4,
    caption: i === 8 ? 'Words' : i === 5 ? 'Keywords' : 'Standard',
    format: 'mp4'
  }
}
export function dimensions(k: Config) {
  const h = Number(k.height),
    w = (h * 16) / 9
  return k.portrait ? { width: h, height: w } : { width: w, height: h }
}
const statuses = [
  'Draft',
  'Ready',
  'Waiting for Dependency',
  'Waiting for Approval',
  'Running',
  'Paused',
  'Completed',
  'Partially Completed',
  'Failed',
  'Blocked',
  'Cancelled',
  'Needs Rebuild'
] as const
const stage = z.strictObject({
  id: step,
  status: z.enum(statuses),
  inputs: list,
  outputs: list,
  inputRevision: str,
  outputRevision: str,
  attempts: time,
  start: time,
  end: time,
  elapsed: time,
  approved: z.boolean(),
  error: str,
  progress: z.number().min(0).max(1)
})
export type Stage = z.infer<typeof stage>
const point = z.strictObject({
  id: z.uuid(),
  at: time,
  step,
  input: id,
  output: id,
  done: z.array(step),
  pending: z.array(step),
  refs: list,
  files: list,
  cost: z.number().nonnegative().nullable(),
  warnings: list
})
export const production = z.strictObject({
  creator: creator.optional(),
  v: z.literal(1),
  id: z.uuid(),
  project: id,
  sequence: id,
  name: id,
  config: setting,
  created: time,
  updated: time,
  rev: time,
  stages: z
    .array(stage)
    .max(20)
    .refine((x) => x.every((v, i) => v.id === i + 1)),
  checkpoints: z.array(point).max(60),
  state: z.enum(['Draft', 'Running', 'Paused', 'Cancelled', 'Review', 'Completed']),
  saved: z.array(z.strictObject({ id: z.uuid(), name: id, config: setting })).max(50),
  accepted: z.record(z.string().regex(/^([1-9]|1[0-9]|20)$/), id),
  issues: list,
  log: z.array(str).max(100),
  exported: z.strictObject({ file: id, revision: id, frames: time, at: time }).optional()
})
export type Plan = z.infer<typeof production>
export function create(p: Project, k: Config, old?: Plan): Plan {
  const now = Date.now()
  return production.parse({
    v: 1,
    id: crypto.randomUUID(),
    project: p.id,
    sequence: p.activeSequenceId,
    name: p.name,
    config: k,
    created: now,
    updated: now,
    rev: 1,
    stages: [],
    checkpoints: [],
    state: 'Draft',
    saved: old?.saved ?? [],
    accepted: {},
    issues: [],
    log: []
  })
}
