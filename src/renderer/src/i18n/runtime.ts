import { primary, regionSchema, resolveLocale, direction, type Region } from '../../../shared/i18n/model'
import { usePreferencesStore as prefs } from '../stores/preferences'
import { formatter } from '../../../shared/i18n/format'
export const format = () => formatter(prefs.getState().region)
let system = typeof navigator === 'undefined' ? 'en-US' : navigator.language
let composing = false
let queued: Region | undefined
let finishing = false
export const imeActive = () => composing || finishing
export const systemLocale = () => system
export function applyRegion(next: Region) {
  if (composing) {
    queued = next
    return
  }
  const region = regionSchema.parse(next)
  const lang = primary(resolveLocale(region.applicationLanguage, system))
  if (prefs.getState().lang !== lang || JSON.stringify(region) !== JSON.stringify(prefs.getState().region))
    prefs.setState({ region, lang })
}
export function connectLocale() {
  let live = true
  function display() {
    const { lang } = prefs.getState()
    const tag = resolveLocale(lang)
    document.documentElement.lang = tag
    document.documentElement.dir = direction(tag)
    void window.studio
      ?.locale?.(lang)
      .then((v) => {
        if (live && v && system !== v) {
          system = v
          applyRegion(prefs.getState().region)
        }
      })
      .catch(() => {})
  }
  const overseas = (e: StorageEvent) => {
    if (e.key !== 'bara.preferences' || !e.newValue) return
    try {
      const incoming = regionSchema.safeParse(JSON.parse(e.newValue).region)
      if (incoming.success) applyRegion(incoming.data)
    } catch {
      /* Do not drop valid settings for a malformed event. */
    }
  }
  const start = () => {
    composing = true
  }
  const end = () => {
    if (!composing) return
    composing = false
    finishing = true
    queueMicrotask(() => {
      finishing = false
      if (live && queued && !composing) {
        const value = queued
        queued = undefined
        applyRegion(value)
      }
    })
  }
  const key = (e: KeyboardEvent) => {
    if (imeActive() || e.isComposing || e.keyCode === 229) e.stopImmediatePropagation()
  }
  const systemChanged = () => {
    system = navigator.language
    applyRegion(prefs.getState().region)
    display()
  }
  const off = prefs.subscribe((s, b) => {
    if (s.lang !== b.lang || s.region.applicationLanguage !== b.region.applicationLanguage) display()
  })
  window.addEventListener('storage', overseas)
  window.addEventListener('languagechange', systemChanged)
  window.addEventListener('compositionstart', start, { capture: true })
  window.addEventListener('compositionupdate', start, { capture: true })
  window.addEventListener('compositionend', end, { capture: true })
  window.addEventListener('focusout', end, { capture: true })
  window.addEventListener('keydown', key, { capture: true })
  window.addEventListener('keyup', key, { capture: true })
  display()
  return () => {
    live = false
    off()
    queued = undefined
    composing = false
    finishing = false
    window.removeEventListener('storage', overseas)
    window.removeEventListener('languagechange', systemChanged)
    window.removeEventListener('compositionstart', start, { capture: true })
    window.removeEventListener('compositionupdate', start, { capture: true })
    window.removeEventListener('compositionend', end, { capture: true })
    window.removeEventListener('focusout', end, { capture: true })
    window.removeEventListener('keydown', key, { capture: true })
    window.removeEventListener('keyup', key, { capture: true })
  }
}
