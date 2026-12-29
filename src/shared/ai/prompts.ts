import { z } from 'zod'
import { body, id, format } from './tasks'
export const template = z.strictObject({
  id,
  name: id,
  description: z.string().max(1000).default(''),
  category: id,
  language: z.enum(['auto', 'ko', 'en']).default('auto'),
  system: body,
  prompt: body.trim().min(1),
  format,
  tags: z.array(id).max(50),
  version: z.int().positive(),
  created: z.int(),
  updated: z.int()
})
export type Template = z.infer<typeof template>
export const roles = [
  'YouTube script writer',
  'Documentary writer',
  'Research assistant',
  'Fact review assistant',
  'Video director',
  'Motion graphics planner',
  'Visual prompt writer',
  'Subtitle editor',
  'Narration editor',
  'Translation assistant'
]
export const roleNames =
  '유튜브 대본 작가|다큐멘터리 작가|자료 조사 보조|사실 검토 보조|영상 감독|모션 그래픽 기획|시각 프롬프트 작가|자막 편집자|나레이션 편집자|번역 보조'.split(
    '|'
  )
export function system(i: number) {
  return (
    'You are a ' +
    roles[i] +
    '. Keep narration aligned to scenes. Separate supplied sources from inference. Mark claims in need of verification. Never invent statistics, money, dates or citations. Write natural spoken Korean when requested. Follow the requested output format.'
  )
}
export const categories =
  'Script writing|YouTube intro|YouTube outro|Documentary|Economic analysis|Technology news|Ranking video|Educational content|Storyboard|Scene planning|Image prompt|Narration|Translation|Keywords|Thumbnail|Custom'.split(
    '|'
  )
export const categoriesKo =
  '대본 작성|유튜브 도입|유튜브 마무리|다큐멘터리|경제 분석|기술 뉴스|순위 영상|교육 콘텐츠|스토리보드|장면 기획|이미지 프롬프트|나레이션|번역|키워드|썸네일|직접 작성'.split(
    '|'
  )
export const builtins = categories.slice(0, -1).map((name, i) =>
  template.parse({
    id: 'builtin-' + i,
    name,
    category: name,
    system: system([0, 0, 0, 1, 3, 3, 0, 0, 4, 4, 6, 8, 9, 2, 5][i]),
    prompt:
      name +
      ' for {{audience}} in {{language}}. ' +
      (i >= 11 && i <= 13 ? 'Source text\n{{script}}' : 'Topic\n{{topic}}'),
    format: 'text',
    version: 1,
    created: 0,
    updated: 0,
    tags: []
  })
)
const variable = /{{\s*([a-zA-Z]\w{0,63})\s*}}/g
export function variables(s: string) {
  return [...new Set(Array.from(s.matchAll(variable), (m) => m[1]))]
}
export function expand(s: string, values: Record<string, string>) {
  let size = 0
  if (s.replace(variable, '').match(/{{|}}/)) throw Error('variable')
  return s.replace(variable, (_, key: string) => {
    const v = Object.hasOwn(values, key) ? values[key] : undefined
    if (typeof v !== 'string' || !v.trim() || (size += v.length) > 200000) throw Error('variable')
    return v
  })
}
export function saveVersion(all: Template[], t: Template, copy = false) {
  const last = all.find((x) => x.id === t.id)
  const now = Date.now()
  const next = template.parse({
    ...t,
    id: copy || t.id.startsWith('builtin-') ? crypto.randomUUID() : t.id,
    created: copy ? now : (last?.created ?? now),
    updated: now,
    version: copy ? 1 : (last?.version ?? 0) + 1
  })
  return [next, ...all]
}
