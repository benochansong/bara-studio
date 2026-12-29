import { defaults as recoveryDefaults, policy } from '../../../shared/recovery/model'
import { initialRegion, regionSchema, primary, resolveLocale } from '../../../shared/i18n/model'
import { create } from 'zustand'
import { historyOptions, defaults as historyDefaults } from '../history/model'
import { z } from 'zod'

export const spaces = [
  'home',
  'script',
  'media',
  'edit',
  'motion',
  'captions',
  'grading',
  'audio',
  'director',
  'export'
] as const
export type Space = (typeof spaces)[number]
const panelDefaults = {
  left: true,
  right: true,
  preview: true,
  timeline: true,
  monitorMode: 'single' as 'single' | 'dual' | 'stacked',
  split: 50,
  leftWidth: 300,
  rightWidth: 300,
  height: 280
}
const layoutSchema = z.object({
  left: z.boolean(),
  right: z.boolean(),
  preview: z.boolean(),
  timeline: z.boolean(),
  monitorMode: z.enum(['single', 'dual', 'stacked']).default('single'),
  split: z.number().min(25).max(75).default(50),
  leftWidth: z.int().min(236).max(560),
  rightWidth: z.int().min(240).max(560),
  height: z.int().min(160).max(1080)
})
export const recoveryKeys = ['F3', 'F4', 'F5', 'F6', 'F7', 'F8'] as const
const recoveryKey = z.enum(recoveryKeys)
const bindings = z
  .strictObject({
    copy54: recoveryKey,
    checkpoint54: recoveryKey,
    versions54: recoveryKey,
    recovery54: recoveryKey
  })
  .refine((b) => new Set(Object.values(b)).size === 4)
const defaultBindings: z.infer<typeof bindings> = {
  copy54: 'F5',
  checkpoint54: 'F6',
  versions54: 'F7',
  recovery54: 'F8'
}
const preferencesSchema = z.object({
  region: regionSchema.catch(initialRegion),
  recoveryKeys: bindings.catch(defaultBindings),
  recovery: policy.default(recoveryDefaults),
  history: historyOptions.default(historyDefaults),
  lang: z.enum(['en', 'ko']),
  scale: z.number().min(0.8).max(1.5),
  restore: z.boolean(),
  startup: z.enum(spaces),
  tooltips: z.boolean(),
  performance: z.enum(['auto', 'performance', 'balanced', 'quality', 'custom']).default('custom'),
  overview53: z.boolean().default(false),
  margin53: z.int().min(16).max(640).default(80),
  vertical53: z.int().min(24).max(640).default(108),
  frameMB: z.int().min(8).max(512).default(128),
  audioMB: z.int().min(8).max(256).default(64),
  waveDetail: z.int().min(1).max(8).default(1),
  skipEffects: z.boolean().default(false),
  perfMonitor: z.enum(['hidden', 'minimal', 'standard', 'advanced']).default('hidden'),
  samplePeriod: z.int().min(500).max(5000).default(1500),
  quality: z.enum(['auto', 'full', 'threeQuarter', 'half', 'quarter', 'eighth']),
  drop: z.boolean().default(false),
  pitch: z.boolean().default(true),
  stillSeconds: z.int().min(1).max(3600).default(5),
  preRoll: z.number().min(0.1).max(60).default(2),
  postRoll: z.number().min(0.1).max(60).default(2),
  tolerance: z.int().min(4).max(20).default(8),
  follow: z.enum(['off', 'pageFollow', 'smoothFollow']).default('pageFollow'),
  thumbnails: z.enum(['off', 'thumbStart', 'thumbBoth', 'filmstrip']).default('thumbStart'),
  defaultWidth: z.union([z.literal(1920), z.literal(2560), z.literal(3840)]).default(1920),
  frameRate: z.union([z.literal(24), z.literal(25), z.literal(30), z.literal(50), z.literal(60)])
})
export type Preferences = z.infer<typeof preferencesSchema>
export const defaultPrefs: Preferences = {
  region: initialRegion,
  recoveryKeys: defaultBindings,
  recovery: recoveryDefaults,
  history: historyDefaults,
  lang: 'en',
  scale: 1,
  restore: true,
  startup: 'edit',
  tooltips: true,
  performance: 'custom',
  overview53: false,
  margin53: 80,
  vertical53: 108,
  frameMB: 128,
  audioMB: 64,
  waveDetail: 1,
  skipEffects: false,
  quality: 'full',
  perfMonitor: 'hidden',
  samplePeriod: 1500,
  drop: false,
  pitch: true,
  stillSeconds: 5,
  preRoll: 2,
  postRoll: 2,
  tolerance: 8,
  follow: 'pageFollow',
  thumbnails: 'thumbStart',
  defaultWidth: 1920,
  frameRate: 30
}
export function readSetting<T>(key: string, schema: z.ZodType<T>, fallback: T) {
  try {
    return schema.parse(JSON.parse(localStorage.getItem(key) ?? 'null'))
  } catch {
    return fallback
  }
}
export function readPreferences() {
  const p = readSetting('bara.preferences', preferencesSchema, defaultPrefs)
  try {
    const legacy = JSON.parse(localStorage.getItem('bara.preferences') ?? 'null')
    if (legacy && !regionSchema.safeParse(legacy.region).success) {
      const tag = resolveLocale(p.lang)
      return { ...p, region: { ...initialRegion, applicationLanguage: tag, regionalFormat: tag } }
    }
  } catch {
    /* The validated defaults also work without local storage. */
  }
  return {
    ...p,
    lang: primary(
      resolveLocale(
        p.region.applicationLanguage,
        typeof navigator === 'undefined' ? 'en-US' : navigator.language
      )
    )
  }
}
export const usePreferencesStore = create<Preferences>(readPreferences)
export const useLayoutStore = create(() =>
  usePreferencesStore.getState().restore
    ? readSetting('bara.layout', layoutSchema, panelDefaults)
    : panelDefaults
)
export const resetLayout = () => useLayoutStore.setState(panelDefaults)
export function persistSettings(onError: () => void) {
  const save = (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      onError()
    }
  }
  let timer: number | undefined
  const flush = () => {
    window.clearTimeout(timer)
    timer = undefined
    save('bara.layout', useLayoutStore.getState())
  }
  const settings = usePreferencesStore.subscribe((state, previous) => {
    // During window sync, preserve unrelated settings in the writing window.
    const changed = Object.keys(state).filter(
      (k) => state[k as keyof Preferences] !== previous[k as keyof Preferences]
    )
    if (changed.length && changed.every((k) => k === 'region' || k === 'lang')) {
      const latest = readSetting('bara.preferences', preferencesSchema, previous)
      if (latest.lang === state.lang && JSON.stringify(latest.region) === JSON.stringify(state.region)) return
      save('bara.preferences', { ...latest, region: state.region, lang: state.lang })
    } else save('bara.preferences', state)
  })
  const layout = useLayoutStore.subscribe((next, previous) => {
    if (
      next.left !== previous.left ||
      next.right !== previous.right ||
      next.preview !== previous.preview ||
      next.timeline !== previous.timeline
    ) {
      flush()
      return
    }
    window.clearTimeout(timer)
    timer = window.setTimeout(flush, 150)
  })
  const onPointerUp = () => {
    if (timer !== undefined) flush()
  }
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pagehide', flush)
  return () => {
    settings()
    layout()
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pagehide', flush)
    flush()
  }
}
