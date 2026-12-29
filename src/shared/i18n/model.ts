import { z } from 'zod'
import type { Project } from '../project'
export const supported = ['en-US', 'ko-KR'] as const
export const locale = z.enum(supported)
export type Locale = z.infer<typeof locale>
export const proposed = [
  'ja-JP',
  'zh-Hans',
  'zh-Hant',
  'es-ES',
  'fr-FR',
  'de-DE',
  'pt-BR',
  'id-ID',
  'hi-IN',
  'ar',
  'vi-VN',
  'th-TH'
] as const
export const direction = (tag: string) => (/^(ar|fa|he|ur)(-|$)/i.test(tag) ? 'rtl' : 'ltr')
export const primary = (code?: string) =>
  /^ko(?:[-_]|$)/i.test(code ?? '') ? ('ko' as const) : ('en' as const)
export const resolveLocale = (v: string, system = 'en-US'): Locale =>
  primary(v === 'system' ? system : v) === 'ko' ? 'ko-KR' : 'en-US'
export const contentSchema = z.strictObject({
  projectLanguage: locale,
  scriptLanguage: locale,
  researchLanguage: locale,
  narrationLanguage: locale,
  subtitleLanguage: locale,
  secondarySubtitleLanguage: locale.nullable(),
  graphicsLanguage: locale,
  thumbnailLanguage: locale,
  metadataLanguage: locale
})
export type ContentLanguageSettings = z.infer<typeof contentSchema>
export function languages(tag: Locale, second: Locale | null = null): ContentLanguageSettings {
  return {
    projectLanguage: tag,
    scriptLanguage: tag,
    researchLanguage: tag,
    narrationLanguage: tag,
    subtitleLanguage: tag,
    secondarySubtitleLanguage: second,
    graphicsLanguage: tag,
    thumbnailLanguage: tag,
    metadataLanguage: tag
  }
}
export const contentKeys = Object.keys(contentSchema.shape) as (keyof ContentLanguageSettings)[]
export function content(p: Project): ContentLanguageSettings {
  if (p.contentLanguages) return p.contentLanguages
  const s = p.sequences.find((x) => x.id === p.activeSequenceId) ?? p.sequences[0]
  const subs = s?.captions?.tracks ?? []
  const known = (v?: string) => (v && /^(en|ko)(-|$)/i.test(v) ? resolveLocale(v) : undefined)
  const script = known(p.ai?.writer?.draft.settings.language)
  const voice = known(s?.narration?.speakers[0]?.settings.locale)
  const captions = known(subs[0]?.languageCode)
  const inferred =
    script ??
    known(p.ai?.production?.config.language) ??
    voice ??
    captions ??
    known(p.ai?.storyboard?.settings.lang) ??
    (p.scriptScenes.some((x) => /[가-힣]/.test(x.script)) ? 'ko-KR' : 'en-US')
  const defaults = languages(inferred, known(subs[1]?.languageCode) ?? null)
  return {
    ...defaults,
    scriptLanguage: script ?? inferred,
    subtitleLanguage: captions ?? inferred,
    narrationLanguage: voice ?? inferred,
    researchLanguage: known(p.ai?.research?.studies[0]?.language) ?? inferred
  }
}
const preset = z.strictObject({
  name: z.string().trim().min(1).max(64),
  recommended: locale,
  content: contentSchema
})
export const regionSchema = z.strictObject({
  applicationLanguage: z.union([locale, z.literal('system')]),
  regionalFormat: locale,
  date: z.enum(['short', 'long', 'iso']),
  time: z.enum(['auto', '12', '24']),
  number: z.enum(['group', 'plain']),
  defaults: contentSchema,
  presets: z.array(preset).max(40)
})
export type Region = z.infer<typeof regionSchema>
export const initialRegion: Region = {
  applicationLanguage: 'en-US',
  regionalFormat: 'en-US',
  date: 'short',
  time: 'auto',
  number: 'group',
  defaults: languages('en-US', 'ko-KR'),
  presets: []
}
export const presetKeys = [
  'koreanChannel',
  'englishChannel',
  'globalChannel',
  'documentaryChannel',
  'bilingualChannel'
] as const
export function templates(current: ContentLanguageSettings) {
  const ko = languages('ko-KR'),
    en = languages('en-US')
  const data = [
    ko,
    en,
    languages('en-US', 'ko-KR'),
    languages('ko-KR', 'en-US'),
    { ...current, subtitleLanguage: en.subtitleLanguage, secondarySubtitleLanguage: ko.subtitleLanguage }
  ]
  return presetKeys.map((name, i) => ({
    name,
    recommended: i === 1 ? en.projectLanguage : ko.projectLanguage,
    content: data[i]
  }))
}
export const systemTag = (languages: readonly string[]) => languages[0] || 'en-US'

export function modelLanguage(list: readonly string[] | undefined, lang: 'en' | 'ko') {
  if (!list?.length) return 'unknown'
  const codes = list.map((tag) => tag.trim().toLowerCase().split(/[-_]/)[0])
  if (codes.some((s) => ['*', 'multilingual', 'auto'].includes(s))) return 'unknown'
  return codes.some((s) =>
    (lang === 'en' ? ['en', 'eng', 'english'] : ['ko', 'kor', 'korean', '한국어']).includes(s)
  )
    ? 'supported'
    : 'unsupported'
}
