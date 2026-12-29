import { z } from 'zod'
export const tasks = {
  CHAT: '대화',
  EMBEDDING: '임베딩',
  SCRIPT_GENERATION: '대본 생성',
  SCRIPT_REWRITE: '대본 수정',
  SCRIPT_EXPANSION: '대본 확장',
  SCRIPT_SUMMARY: '대본 요약',
  SCRIPT_ANALYSIS: '대본 분석',
  RESEARCH: '자료 조사',
  SOURCE_EXTRACTION: '출처 정보 추출',
  FACT_CHECK_REVIEW: '사실 검토 지원',
  KEYWORD_EXTRACTION: '핵심 키워드 추출',
  TOPIC_GENERATION: '영상 주제 추천',
  TITLE_GENERATION: '유튜브 제목 생성',
  DESCRIPTION_GENERATION: '영상 설명 생성',
  CHAPTER_GENERATION: '챕터 생성',
  SCENE_SEGMENTATION: '장면 분할',
  SCENE_PLANNING: '장면 기획',
  STORYBOARD_GENERATION: '스토리보드 생성',
  VISUAL_PROMPT_GENERATION: '이미지 생성 프롬프트 작성',
  IMAGE_GENERATION: '이미지 생성',
  MEDIA_SEARCH: '관련 미디어 검색',
  MEDIA_ANALYSIS: '미디어 분석',
  NARRATION_GENERATION: '나레이션 생성',
  PRONUNCIATION_REVIEW: '발음 교정 지원',
  SPEECH_RECOGNITION: '음성 인식',
  SUBTITLE_GENERATION: '자막 생성',
  TRANSLATION: '번역',
  TIMELINE_PLANNING: '타임라인 구성',
  THUMBNAIL_PLANNING: '썸네일 기획',
  YOUTUBE_METADATA: '유튜브 메타데이터 생성'
} as const
export const task = z.enum(Object.keys(tasks) as [keyof typeof tasks, ...(keyof typeof tasks)[]])
export type Task = z.infer<typeof task>
export type Capability =
  | 'text'
  | 'chat'
  | 'script'
  | 'summary'
  | 'translation'
  | 'keywords'
  | 'classification'
  | 'structured'
  | 'json'
  | 'embedding'
  | 'vision'
  | 'image'
  | 'asr'
  | 'tts'
  | 'longContext'
  | 'stream'
  | 'tools'
  | 'local'
  | 'research'
  | 'mediaSearch'
const needs: Partial<Record<Task, Capability>> = {
  CHAT: 'chat',
  EMBEDDING: 'embedding',
  SCRIPT_GENERATION: 'script',
  SCRIPT_SUMMARY: 'summary',
  TRANSLATION: 'translation',
  KEYWORD_EXTRACTION: 'keywords',
  RESEARCH: 'research',
  MEDIA_SEARCH: 'mediaSearch',
  MEDIA_ANALYSIS: 'vision',
  IMAGE_GENERATION: 'image',
  NARRATION_GENERATION: 'tts',
  SPEECH_RECOGNITION: 'asr',
  SUBTITLE_GENERATION: 'asr'
}
export function contract(t: Task) {
  const capability = needs[t] ?? 'text'
  const input = capability === 'asr' ? 'audio' : capability === 'vision' ? 'image' : 'text'
  const output =
    capability === 'tts'
      ? 'audio'
      : capability === 'image'
        ? 'image'
        : capability === 'asr'
          ? 'transcript'
          : 'text'
  return {
    capability,
    input,
    output,
    external: input === 'text' && output === 'text',
    language: 'auto',
    requiresReview: true,
    live: capability === 'research' || capability === 'mediaSearch'
  } as const
}
export const id = z
  .string()
  .trim()
  .min(1)
  .max(256)
  .refine((s) => !/[\x00-\x1f]/.test(s) && !['__proto__', 'prototype', 'constructor'].includes(s))
export const body = z.string().max(200000)
export const format = z.enum([
  'text',
  'json',
  'script',
  'paragraph',
  'scene',
  'storyboard',
  'keywords',
  'research',
  'media',
  'visual',
  'narration',
  'subtitle',
  'timeline',
  'outline',
  'analysis',
  'terms',
  'thumbnail',
  'metadata',
  'scriptThree',
  'scriptFive',
  'scriptChoices',
  'scriptIdeas',
  'scriptPlanOne',
  'scriptPlanFive',
  'scriptPlan',
  'scriptPassage',
  'researchLines',
  'scriptEdit',
  'sceneHints',
  'artwork',
  'artTranslation'
])
export const privacy = z.enum(['localOnly', 'localFirst', 'cloudAllowed', 'manual'])
export const mode = z.enum([
  'manual',
  'auto',
  'localFirst',
  'localOnly',
  'performance',
  'quality',
  'saving',
  'custom'
])
export const priority = z.enum(['interactive', 'high', 'normal', 'background', 'low'])
export const options = z.strictObject({
  language: z.enum(['ko', 'en', 'auto']).default('auto'),
  local: z
    .strictObject({
      topK: z.int().min(0).max(1000),
      repeatPenalty: z.number().min(0).max(3),
      repeatLast: z.int().min(-1).max(65536),
      stop: z.array(z.string().min(1).max(128)).max(12),
      keep: z.int().min(0).max(86400)
    })
    .optional(),
  temperature: z.number().min(0).max(2).default(0.6),
  topP: z.number().min(0.01).max(1).default(0.9),
  maxOutputTokens: z.int().min(1).max(131072).default(3072),
  seed: z.int().min(0).max(2147483647).optional(),
  stream: z.boolean().default(true),
  timeout: z.int().min(1).max(3600).default(180),
  contextLimit: z.int().min(512).max(1048576).default(8192)
})
export const ref = z.strictObject({ provider: id, model: id })
export type Ref = z.infer<typeof ref>
export const route = z.strictObject({
  task,
  model: ref.optional(),
  template: id.optional(),
  options: options.optional()
})
export const request = z.strictObject({
  id: z.uuid(),
  projectId: id,
  sequenceId: id,
  session: id,
  sourceRevision: z.int().nonnegative(),
  task,
  model: ref.optional(),
  messages: z
    .array(z.strictObject({ role: z.enum(['user', 'assistant']), content: body }))
    .max(100)
    .optional(),
  attachment: z.uuid().optional(),
  system: body,
  prompt: body.trim().min(1),
  context: z.array(z.strictObject({ label: id, text: body, important: z.boolean() })).max(64),
  sourceIds: z.array(id).max(2000),
  assetIds: z.array(id).max(5000),
  template: id.optional(),
  format,
  options,
  priority,
  policy: z.enum(['use', 'refresh', 'none', 'project', 'session']),
  created: z.int().nonnegative()
})
export type AIRequest = z.infer<typeof request>
export type Input =
  | { kind: 'text'; data: AIRequest }
  | { kind: 'speech'; data: import('../speech/ipc').Payload }
  | { kind: 'voice'; data: import('../tts/model').Input }
  | { kind: 'image'; assetId: string }
