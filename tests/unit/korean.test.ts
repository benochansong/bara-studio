import { expect, test } from 'vitest'
import { analyze, directions } from '../../src/shared/korean/analyze'
import {
  bank,
  DictionaryIndex,
  merge,
  parseDictionary,
  serializeDictionary
} from '../../src/shared/korean/dictionary'
import { entry, defaults, options } from '../../src/shared/korean/model'
import { sino, native } from '../../src/shared/korean/numbers'
import { names, koreanProfile, g2p } from '../../src/shared/korean/prosody'
import {
  applyPronunciationPlan,
  createPronunciationPlan,
  cancelPronunciationPlan
} from '../../src/shared/korean/plan'
import { empty } from '../../src/shared/tts/model'
import { segment, request } from '../../src/shared/tts/script'
import readings from '../fixtures/readings.json'
import { examples } from '../fixtures/ko'
const voice = {
  provider: 'windows' as const,
  voice: 'test',
  locale: 'ko-KR',
  sampleRate: 22050,
  age: '',
  gender: '',
  model: 'test'
}
test.each(readings)('%s → %s', (text, spoken) => {
  const result = analyze(text)
  expect(result.spoken).toBe(spoken)
  expect(result.tokens.map((t) => t.original).join('')).toBe(text)
  for (const t of result.tokens) {
    expect(result.spoken.slice(t.from, t.to)).toBe(t.spoken)
    expect(text.slice(t.start, t.end)).toBe(t.original)
  }
})
test('large integer, signs and alternate forms', () => {
  expect(sino('10000000000000001')).toBe('일경 일')
  expect(native('1', false)).toBe('하나')
  expect(analyze('10', options.parse({ numbers: 'native' })).spoken).toBe('열')
  expect(analyze('01', options.parse({ numbers: 'digits' })).spoken).toBe('영일')
  expect(analyze('3번').tokens[0].alternatives).toContain('삼 번')
  expect(analyze('3번').tokens[0].review).toBe(true)
  expect(analyze('¥57').tokens[0].review).toBe(true)
  expect(analyze('1억 2,500만 원').tokens[0].value).toBe('125000000 원')
  expect(analyze('-8.25%').tokens[0].value).toBe('-8.25 %')
  expect(analyze('15kW').tokens[0].value).toBe('15 kW')
  expect(analyze('3mW 3MW 3Gb 3GB').spoken).toBe('삼 밀리와트 삼 메가와트 삼 기가비트 삼 기가바이트')
  expect(analyze('2027-02-30').tokens[0].review).toBe(true)
})
test('dictionary order, overrides and loop prevention', () => {
  const entries = [
    entry.parse({ original: 'BARA', spoken: '바라' }),
    entry.parse({ original: 'BARA STUDIO', spoken: 'AI' }),
    entry.parse({ original: 'AI', spoken: 'CPU' }),
    entry.parse({ original: 'AI', spoken: '에이', scope: 'voice', target: 'v' }),
    entry.parse({ original: 'AI', spoken: '고정', scope: 'sentence', target: 's' })
  ]
  const idx = new DictionaryIndex(entries)
  expect(analyze('BARA STUDIO는 AI로', undefined, idx).spoken).toBe('AI는 CPU로')
  expect(analyze('AI', undefined, idx, 's', 'v').spoken).toBe('고정')
  expect(analyze('AI', undefined, idx, '2', 'v').spoken).toBe('CPU')
  expect(analyze('MAIL', undefined, idx).spoken).not.toContain('CPU')
  expect(analyze('https://test.org/AI/3.5 test@AI.com', undefined, idx).spoken).toBe(
    'https://test.org/AI/3.5 test@AI.com'
  )
  const wrong = new DictionaryIndex([entry.parse({ original: '15kW', spoken: '오 킬로와트' })])
  expect(analyze('15kW', undefined, wrong).flags).toContain('error:value@0')
})
test.each(['csv', 'json', 'txt'])('dictionary parsing %s', (format) => {
  const list = [entry.parse({ original: 'BARA, Inc.', spoken: '바라', category: 'Brand' })]
  const round = parseDictionary(serializeDictionary(list, format), format)
  expect(round[0].original).toBe('BARA, Inc.')
  expect(merge(round, list).duplicates).toBe(1)
  expect(merge(round, [{ ...list[0], spoken: '바라사' }]).conflict).toBe(1)
  expect(() => parseDictionary('invalid', format)).toThrow()
  expect(() => entry.parse({ original: '<script>', spoken: 'x' })).toThrow()
})
test('review hints are separate from synthesis', () => {
  expect(g2p('국물 같이 신라 학교 읽는')).toBe('궁물 가치 실라 학꾜 잉는')
  const r = analyze('국물 15%', options.parse({ g2p: true }))
  expect(r.spoken).toBe('국물 십오 퍼센트')
  expect(directions(r, options.parse({ smart: true }), true)).toBe('국물 [[400ms]]십오 퍼센트')
  expect(directions(r, options.parse({ smart: true }), false)).toBe(r.spoken)
  expect(names).toHaveLength(30)
  expect(koreanProfile(12).rate).toBe(0.92)
  expect(new Set(bank.map((x) => x.original)).size).toBeGreaterThanOrEqual(600)
  for (const category of new Set(bank.map((x) => x.category)))
    expect(bank.filter((x) => x.category === category).length).toBeGreaterThanOrEqual(100)
})
test('original offsets including combining characters', () => {
  const x = '가나다'.normalize('NFD') + ' 3개 😄'
  const r = analyze(x)
  for (const t of r.tokens) expect(x.slice(t.start, t.end)).toBe(t.original)
  expect(r.spoken).toBe('가나다 세 개 😄')
})
test('plan is explicit, cancellable, and revision checked', () => {
  const d = segment(empty(voice), examples),
    cfg = defaults(),
    p = createPronunciationPlan('project', d, cfg)
  expect(d.segments).toHaveLength(15)
  expect(p.conflicts).toHaveLength(0)
  expect(() => applyPronunciationPlan('project', d, cancelPronunciationPlan(p))).toThrow()
  expect(() => applyPronunciationPlan('project', { ...d, original: '수정' }, p)).toThrow()
  const edited = applyPronunciationPlan('project', d, p)
  expect(edited.original).toBe(examples)
  expect(edited.segments[0].reading?.display).toBe(d.segments[0].text)
  expect(request(edited, edited.segments[8]).spoken).toContain('삼 번 장비를 이용해 세 번 반복')
  expect(d.segments[0].reading).toBeUndefined()
})

test('quotes, parentheses, automated value checks and pause isolation', async () => {
  const { sentences } = await import('../../src/shared/korean/segment')
  const { validateNumbers } = await import('../../src/shared/korean/quality')
  expect(sentences('“먼저 봅니다. 다음은요?”라고 물었다. 대답했다.')).toHaveLength(2)
  expect(sentences('자료 (예시입니다. 계속됩니다.) 참조. 끝.')).toHaveLength(2)
  expect(validateNumbers('월급 750만 원', '월급 오백만 원', options.parse({}))).toContain('error:value@3')
  const d = segment(empty(voice), 'BARA STUDIO입니다. BARA STUDIO입니다.')
  const q = createPronunciationPlan('bench', d, defaults())
  q.rows[0].reading.tokens[0].before = 500
  expect(q.rows[1].reading.tokens[0].before).toBeUndefined()
})

test('G2P hints operate on syllables, preserving non-Hangul boundaries', () => {
  expect(g2p('꽃이 좋다 설날 밥물 닫히다 먹는 값이 옷이 앞문 국립')).toBe(
    '꼬치 조타 설랄 밤물 다치다 멍는 갑씨 오시 암문 궁닙'
  )
  expect(g2p('밭이 닭을 칼날 약물 축하 입학 부엌 책상')).toBe('바치 달글 칼랄 양물 추카 이팍 부억 책쌍')
  expect(g2p('AI 1.2% 국 물 😀')).toBe('AI 1.2% 국 물 😀')
})
test('locked readings preserve traceability and alternatives across analysis', () => {
  const ai = entry.parse({
    original: 'AI',
    spoken: '인공지능',
    alternatives: ['에이아이'],
    scope: 'sentence',
    target: 's'
  })
  const idx = new DictionaryIndex([ai])
  const before = analyze('AI와', undefined, idx, 's')
  const after = analyze('AI와', undefined, idx, 's', '', before)
  expect(after.tokens[0].entry).toBe(ai.id)
  expect(after.tokens[0].alternatives).toEqual(['에이아이'])
  expect(after.spoken).toBe(before.spoken)
})

test('dictionary scope tracks edits, renames and removals with provider and token export', async () => {
  const { serializePronunciationPlan } = await import('../../src/shared/korean/plan')
  const d = segment(empty(voice), 'AI 수업입니다. GPU 수업입니다. 나머지는 그대로입니다.')
  const cfg = defaults()
  const ai = entry.parse({ original: 'AI', spoken: '인공지능', scope: 'sentence', target: d.segments[0].id })
  cfg.entries = [ai]
  const first = applyPronunciationPlan('p', d, createPronunciationPlan('p', d, cfg))
  const next = { ...cfg, entries: [{ ...ai, spoken: '에이아이' }] }
  const plan = createPronunciationPlan('p', first, next, [], undefined, cfg.entries)
  expect(plan.rows.map((x) => x.reading.spoken)).toEqual(['에이아이 수업입니다.'])
  const serialized = JSON.parse(serializePronunciationPlan(plan))
  expect(serialized.normalizedSegments[0]).toMatchObject({
    providerId: 'windows',
    voiceId: 'test',
    targetLanguage: 'ko-KR'
  })
  expect(serialized.normalizedSegments[0].tokenMappings[0].entry).toBe(ai.id)
  const rename = { ...cfg, entries: [{ ...ai, scope: 'project' as const, original: 'GPU' }] }
  expect(createPronunciationPlan('p', first, rename, [], undefined, cfg.entries).rows).toHaveLength(2)
  const removed = createPronunciationPlan('p', first, defaults(), [], undefined, cfg.entries)
  expect(removed.rows.map((x) => x.reading.spoken)).toEqual(['에이아이 수업입니다.'])
  expect(createPronunciationPlan('p', first, cfg, [], undefined, cfg.entries).rows).toHaveLength(0)
})
