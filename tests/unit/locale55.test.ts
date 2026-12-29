import { englishSpeech } from '../../src/shared/i18n/english'
import { modelLanguage } from '../../src/shared/i18n/model'
import { expect, test, vi } from 'vitest'
import { newProject, active } from '../../src/shared/project'
import { decode, encode } from '../../src/main/services/files'
import {
  languages,
  resolveLocale,
  direction,
  content,
  supported,
  regionSchema,
  initialRegion,
  templates
} from '../../src/shared/i18n/model'
import { formatter } from '../../src/shared/i18n/format'
import { reason, scrub } from '../../src/shared/i18n/issues'
import { message, missingTranslations, pseudo } from '../../src/renderer/src/i18n/message'
import { translate, translations } from '../../src/renderer/src/i18n'
import { readPreferences, defaultPrefs, usePreferencesStore } from '../../src/renderer/src/stores/preferences'
import { applyRegion, connectLocale, imeActive } from '../../src/renderer/src/i18n/runtime'
import { matches } from '../../src/renderer/src/i18n/search'
import { emptyBook, freshTrack, makeCue } from '../../src/shared/subtitles/model'
import { parseFile, serialize } from '../../src/shared/subtitles/formats'
import { diff, replay } from '../../src/shared/recovery/delta'

test('only released languages resolve, system is opt in and old choices survive', () => {
  expect(supported).toEqual(['en-US', 'ko-KR'])
  expect([
    resolveLocale('system', 'ko_KR'),
    resolveLocale('system', 'fr-FR'),
    resolveLocale('en-US', 'ko')
  ]).toEqual(['ko-KR', 'en-US', 'en-US'])
  expect(direction('ar')).toBe('rtl')
  expect(direction('ko')).toBe('ltr')
  expect(regionSchema.safeParse({ ...initialRegion, regionalFormat: 'fr' }).success).toBe(false)
  const settings = { ...defaultPrefs, lang: 'ko', region: undefined }
  vi.stubGlobal('localStorage', { getItem: () => JSON.stringify(settings) })
  try {
    expect(readPreferences().region.applicationLanguage).toBe('ko-KR')
  } finally {
    vi.unstubAllGlobals()
  }
})
test('registry fallback, plurals, interpolation and pseudo labels', () => {
  expect(Object.keys(translations.ko).sort()).toEqual(Object.keys(translations.en).sort())
  expect(translate('ko')('locSelected', { count: 3 })).toBe('클립 3개 선택됨')
  expect(translate('en')('locSelected', { count: 1 })).toBe('1 clip selected')
  expect(translate('en')('locSelected', { count: 0 })).toBe('0 clips selected')
  expect(message('ko', 'g', {}, { g: '{{file}}' }, { file: '<>$&한글{{g}}' })).toBe('<>$&한글{{g}}')
  expect(message('ko', 'missing', {}, {})).toBe('표시할 정보 없음')
  expect(message('en', 'constructor', {}, {})).toBe('Unavailable')
  expect(message('en', 'x', { x: '{{gone}}' }, {})).toBe('—')
  expect(missingTranslations()).toContain('ko.missing')
  expect(pseudo('Reset').length).toBeGreaterThan(5)
})
test('region controls display without altering numeric values or currency', () => {
  const f = formatter({ ...initialRegion, date: 'iso', time: '24' })
  const date = new Date(2026, 11, 28, 17, 30)
  expect(f.dateTime(date)).toBe('2026-12-28 17:30:00')
  expect(f.dateTime('bad')).toBe('—')
  expect(f.number(1000000)).toBe('1,000,000')
  expect(f.currency(1250.5, 'USD')).toBe('$1,250.50')
  const k = formatter({ ...initialRegion, regionalFormat: 'ko-KR', date: 'long' })
  expect(k.dateTime(date, 'date')).toBe('2026년 12월 28일')
  expect(k.currency(1250000, 'KRW')).toBe('₩1,250,000')
  expect(k.percent(0.422)).toBe('42.2%')
  expect(k.bytes(1536)).toBe('1.5 KiB')
  expect(formatter({ ...initialRegion, number: 'plain' }).number(1000.25001)).toBe('1000.25001')
})
test.each([
  ['Opacity', '불투명도'],
  ['Scale', '크기'],
  ['Rotation', '회전'],
  ['Transition', '전환 효과'],
  ['Subtitle', '자막'],
  ['Rendering', '렌더링'],
  ['Keyframe', '키프레임']
])('%s is searchable in both languages', (en, ko) => {
  expect(matches(en, ko)).toBe(true)
  expect(matches(ko.normalize('NFD'), en)).toBe(true)
  expect(matches('no such item', en)).toBe(false)
})
test('diagnostics keep codes and suppress common secrets', () => {
  expect(reason('rInvalid')).toBe('Recovery')
  expect(reason('auth')).toBe('Auth')
  expect(
    scrub(
      'https://user:pass@host.com/a?token=abc\nAuthorization: Bearer secret\napi_key=abcd\nC:\\Users\\Someone\\file'
    )
  ).not.toMatch(/pass|secret|abc|Someone/)
})
test('explicit project settings, template recommendations and recovery deltas survive', () => {
  const p = newProject('원문 & English')
  const saved = encode(p)
  const b = templates(languages('ko-KR'))
  expect(b).toHaveLength(5)
  expect(b[2].recommended).toBe('ko-KR')
  expect(b[4].content).toMatchObject({
    scriptLanguage: 'ko-KR',
    subtitleLanguage: 'en-US',
    secondarySubtitleLanguage: 'ko-KR'
  })
  const next = { ...p, contentLanguages: b[2].content }
  expect(content(decode(encode(next)))).toEqual(b[2].content)
  expect(encode(p)).toBe(saved)
  const change = diff(p, next)
  expect(change).toBeTruthy()
  expect(replay(p, change!)).toEqual(next)
})

test('legacy tracks keep their own languages and frame accurate SRT and WebVTT', () => {
  const p = newProject(),
    s = active(p)
  const b = emptyBook(s)
  s.captions = b
  b.tracks.push(freshTrack(s.id, 2, 'en'))
  for (const [i, t] of b.tracks.entries()) {
    const line = i ? 'A word stays together' : '한글 어절을 보존합니다'
    t.cues = [makeCue(t.id, line, 97, 271)]
    for (const format of ['srt', 'vtt'] as const) {
      const out = serialize(t, format, p.settings.frameRate)
      const parsed = parseFile(out, format, t, p.settings.frameRate)
      expect(parsed.errors).toEqual([])
      expect(parsed.track.cues[0]).toMatchObject({ text: line, startFrame: 97, endFrame: 271 })
    }
  }
  expect(content(p)).toMatchObject({ subtitleLanguage: 'ko-KR', secondarySubtitleLanguage: 'en-US' })
})
test('switches defer through IME composition and release global handlers', async () => {
  const win = Object.assign(new EventTarget(), { studio: { locale: vi.fn(async () => 'en-US') } })
  vi.stubGlobal('window', win)
  const html = { lang: '', dir: '', dataset: {} }
  vi.stubGlobal('document', { documentElement: html })
  const off = connectLocale()
  const hotkey = vi.fn()
  win.addEventListener('keydown', hotkey)
  try {
    win.dispatchEvent(new Event('compositionstart'))
    win.dispatchEvent(new Event('compositionupdate'))
    win.dispatchEvent(new Event('keydown'))
    applyRegion({ ...initialRegion, applicationLanguage: 'ko-KR' })
    expect(imeActive()).toBe(true)
    expect(html.lang).toBe('en-US')
    expect(hotkey).not.toHaveBeenCalled()
    win.dispatchEvent(new Event('compositionend'))
    await Promise.resolve()
    expect(html.lang).toBe('ko-KR')
    expect(html.dir).toBe('ltr')
    expect(usePreferencesStore.getState().lang).toBe('ko')
    expect(win.studio.locale).toHaveBeenLastCalledWith('ko')
    off()
    win.dispatchEvent(new Event('compositionstart'))
    expect(imeActive()).toBe(false)
  } finally {
    off()
    vi.unstubAllGlobals()
    applyRegion(initialRegion)
  }
})

test('model language is checked without claiming unreported features', () => {
  expect(modelLanguage(['en-GB'], 'ko')).toBe('unsupported')
  expect(modelLanguage(['ko-KR'], 'ko')).toBe('supported')
  expect(modelLanguage(undefined, 'ko')).toBe('unknown')
})
test('English voice preparation keeps pauses, uses currency units and custom pronunciations', () => {
  expect(englishSpeech('AI $1,250.50 3.25% [[500ms]]', 'en-US')).toBe(
    'A I one thousand two hundred fifty dollars and fifty cents three point two five percent [[500ms]]'
  )
  expect(englishSpeech('2026-12-28 GPU £1.01', 'en-GB')).toBe(
    'the twenty-eighth of December, two thousand twenty-six G P U one pound and one penny'
  )
  expect(englishSpeech('BARA 2026-02-31', 'en-US', [{ source: 'BARA', spoken: 'Bah rah' }])).toBe(
    'Bah rah 2026-02-31'
  )
})
