import { test, expect } from 'vitest'
import { active, newProject, mediaSchema, projectSchema } from '../../src/shared/project'
import {
  normalize,
  splitScript,
  segment,
  request,
  timing,
  changed,
  estimateNarrationCost,
  presets,
  preset
} from '../../src/shared/tts/script'
import { empty, current, narration, type Voice } from '../../src/shared/tts/model'
import { createNarrationPlan, applyNarrationPlan, cancelNarrationPlan } from '../../src/shared/tts/plan'
import { query } from '../../src/shared/tts/ipc'
import { bounds } from '../../src/shared/audio/clock'
import { analyzePCM, pcm, filters } from '../../src/main/tts/audio'
import { key, TTSEngine } from '../../src/main/tts/engine'
import { parts } from '../../src/main/tts/provider'
import { Azure } from '../../src/main/tts/providers'
const voice: Voice = {
  provider: 'windows',
  voice: 'test',
  locale: 'ko-KR',
  model: 'SAPI-test',
  sampleRate: 22050,
  age: '',
  gender: ''
}
function pair() {
  const d = segment(empty(voice), 'AI 기술입니다. 다음 문장입니다.')
  const quality = { ...analyzePCM(Buffer.alloc(48003 * 3, 10)), leading: 120, trailing: 220 }
  for (const s of d.segments) {
    s.active = s.id
    s.takes.push({
      ...request(d, s),
      id: s.id,
      hz: 22050,
      asset: s.id,
      raw: s.id,
      quality,
      rawQuality: quality,
      created: new Date().toISOString(),
      cache: false,
      cost: 0,
      ms: 1
    })
  }
  return d
}
for (const [a, b] of [
  ['2027년', '이천이십칠 년'],
  ['25.5%', '이십오 점 오 퍼센트'],
  ['100,000,000원', '일억 원'],
  ['1억 2,500만 원', '일억 이천오백만 원'],
  ['10위', '십 위'],
  ['AI CPU GPU', '에이아이 씨피유 지피유'],
  ['BARA STUDIO', '바라 스튜디오']
])
  test(a, () => {
    expect(normalize(a, 'ko')).toBe(b)
    expect(normalize(a, 'en-US')).toBe(a)
  })
test('Unicode, bounded chunks and decimals', () => {
  const x = '“평균 25.5%입니다.” 1억 2,500만 원.\n\nAI 기반 산업, BARA STUDIO.\n' + 'é'.repeat(60)
  const a = splitScript(x, 37)
  expect(a).toHaveLength(7)
  expect(a.every((s) => s.text.length <= 37 && !s.text.startsWith('́'))).toBe(true)
  expect(a[2].chapter).toBe(1)
  expect(a[1].text).toBe('1억 2,500만 원.')
  expect(splitScript('줄입니다. '.repeat(1000))).toHaveLength(1000)
})
test('strict IPC and safe prompt', () => {
  const d = pair()
  expect(
    query.safeParse({
      op: 'generate',
      input: request(d, d.segments[0]),
      preview: false,
      force: false,
      ko: true,
      path: 'bad'
    }).success
  ).toBe(false)
  expect(parts('<audio/>[[500ms]]', 0)).toEqual([{ text: '<audio/>' }, { ms: 500 }])
})
test('local availability and missing API key', async () => {
  const e = new TTSEngine('test', 'test'),
    p = e.providers.get('windows')!
  expect(p.checkAvailability()).toBe(false)
  expect(p.getCapabilities().emotion).toBe(false)
  expect(p.listVoices()).toEqual([])
  const d = pair(),
    r = request(d, d.segments[0])
  await expect(e.generate(r)).rejects.toThrow('voice')
  const azure = new Azure('region', '', 1, 1, async () => false)
  await expect(azure.initialize()).rejects.toThrow('credentials')
  e.register(azure)
  expect(e.providers.size).toBe(2)
  e.close()
})
test('reject silence, invalid file, actual DSP', () => {
  expect(() => analyzePCM(Buffer.alloc(48000 * 3))).toThrow('silent')
  expect(() => pcm(Buffer.alloc(120))).toThrow()
  const d = pair(),
    v = d.speakers[0].settings
  expect(filters({ ...v, pitch: -4, rate: 2 }).join()).toContain('atempo')
  expect(filters({ ...v, rate: 2, native: true })).toHaveLength(0)
  expect(presets).toHaveLength(30)
  expect(preset(5).rate).toBe(1.02)
})
test('cache key and estimates', () => {
  const d = pair(),
    r = request(d, d.segments[0])
  expect(estimateNarrationCost([r]).cost).toBe(0)
  const cloud = { ...r, settings: { ...r.settings, provider: 'azure' as const } }
  expect(estimateNarrationCost([cloud]).cost).toBeNull()
  expect(estimateNarrationCost([cloud], 10).cost).toBe((r.spoken.length * 10) / 1e6)
  for (const k of [
    { spoken: 'a' },
    { cacheSalt: 'dictionary' },
    { settings: { ...r.settings, pitch: 1 } },
    cloud
  ])
    expect(key({ ...r, ...k })).not.toBe(key(r))
})
test('partial regeneration and lock', () => {
  const d = pair(),
    s = d.segments[1]
  s.locked = true
  expect(() => segment(d, '변경입니다.')).toThrow('locked')
  const newer = segment(d, '변경입니다. 다음 문장입니다.')
  expect(newer.segments.map((s) => changed(newer, s))).toEqual([true, false])
  expect(current(newer.segments[1])).toBe(current(s))
  expect(narration.parse(d).segments).toHaveLength(2)
})
test('sample clock, original captions, stale plan, conflicts, compatibility', () => {
  const p = newProject(),
    d = pair()
  expect(active(projectSchema.parse(p)).narration).toBeUndefined()
  for (const s of d.segments)
    p.mediaAssets.push(
      mediaSchema.parse({
        id: s.id,
        type: 'audio',
        bytes: 300000,
        name: 'a',
        originalName: 'a',
        folderId: null,
        absolutePath: 'a.wav',
        relativePath: 'a.wav',
        modifiedAt: new Date().toISOString()
      })
    )
  const q = createNarrationPlan(p, d, { origin: 0, strategy: 'A1', captions: 'original', duck: true })
  expect(timing(d)[1].gap).toBe(350 * 48 - 340)
  expect(() => applyNarrationPlan(p, cancelNarrationPlan(q))).toThrow('stale')
  const next = projectSchema.parse(applyNarrationPlan(p, q)),
    s = active(next)
  const c = s.tracks.find((t) => t.id === 'A1')!.clips[1]
  if (c.type !== 'audio') throw Error()
  expect(bounds(c, p.settings).start).toBe(timing(d)[1].start)
  expect(s.captions!.tracks[0].cues[0].text).toBe(d.segments[0].text)
  expect(s.autoMix?.voiceRegions.length).toBe(2)
  expect(() => applyNarrationPlan(next, q)).toThrow('stale')
  expect(() => applyNarrationPlan(next, createNarrationPlan(next, d, q.options))).toThrow('conflict')
  const moved = applyNarrationPlan(
    next,
    createNarrationPlan(next, s.narration!, { ...q.options, strategy: 'replace' })
  )
  expect(active(moved).captions!.tracks[0].cues.length).toBe(2)
})
