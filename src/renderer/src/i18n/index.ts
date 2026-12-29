import en3 from './locales/en-US/scene3d.json'
import ko3 from './locales/ko-KR/scene3d.json'
import enCanvas from './locales/en-US/canvas.json'
import koCanvas from './locales/ko-KR/canvas.json'
import enaccessibility from './locales/en-US/accessibility.json'
import koaccessibility from './locales/ko-KR/accessibility.json'
import enguidance from './locales/en-US/guidance.json'
import koguidance from './locales/ko-KR/guidance.json'
import en from './en.json'
import ko from './ko.json'
import { usePreferencesStore } from '../stores/preferences'
import enRecovery from './locales/en-US/recovery.json'
import koRecovery from './locales/ko-KR/recovery.json'
import enRegion from './locales/en-US/region.json'
import koRegion from './locales/ko-KR/region.json'
import { message } from './message'
export const translations = {
  en: { ...en, ...enRecovery, ...enRegion, ...enguidance, ...enaccessibility, ...enCanvas, ...en3 },
  ko: { ...ko, ...koRecovery, ...koRegion, ...koguidance, ...koaccessibility, ...koCanvas, ...ko3 }
}
type Id = keyof typeof translations.en
export type Key = Id | (Id extends infer I ? (I extends `${infer Part}_other` ? Part : never) : never)
export type T = (key: Key, params?: Record<string, string | number>) => string
export function translate(lang: 'en' | 'ko'): T {
  return (key, params) => message(lang, key, translations[lang], translations.en, params)
}
export function useT() {
  usePreferencesStore((s) => s.region)
  return translate(usePreferencesStore((s) => s.lang))
}
