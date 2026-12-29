import { resolveLocale } from '../../../shared/i18n/model'
type Params = Record<string, string | number>
const missing = new Set<string>()
export const missingTranslations = () => [...missing]
export const pseudo = (s: string) => '⟦' + s.replace(/[aeiou]/gi, '$&$&') + '⟧'
export const pseudoEnabled = () =>
  import.meta.env.DEV && typeof document !== 'undefined' && document.documentElement.dataset.pseudo === 'true'
export function message(
  lang: 'en' | 'ko',
  key: string,
  local: Record<string, string>,
  english: Record<string, string>,
  params: Params = {}
) {
  const value = (strings: Record<string, string>, id: string) =>
    Object.hasOwn(strings, id) && typeof strings[id] === 'string' && strings[id].trim()
      ? strings[id]
      : undefined
  const count = params.count
  const pick = (strings: Record<string, string>, tag: string) => {
    if (typeof count === 'number') {
      const variant = new Intl.PluralRules(resolveLocale(tag)).select(count)
      const part = value(strings, key + '_' + variant) ?? value(strings, key + '_other')
      if (part) return part
    }
    return value(strings, key)
  }
  const current = pick(local, lang)
  const note = (code: string) => {
    if (!import.meta.env.DEV || missing.has(code) || missing.size >= 250) return
    missing.add(code)
    if (!import.meta.env.TEST) console.warn('Missing translation', code)
  }
  if (!current) note(lang + '.' + key)
  const fallback = lang === 'ko' ? '표시할 정보 없음' : 'Unavailable'
  const text = current ?? pick(english, 'en') ?? fallback
  const out = text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
    if (!Object.hasOwn(params, name)) {
      note(key + '.' + name)
      return '—'
    }
    return String(params[name])
  })
  return pseudoEnabled() ? pseudo(out) : out
}
