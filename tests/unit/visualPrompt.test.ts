import { test, expect } from 'vitest'
import { newProject, mediaSchema } from '../../src/shared/project'
import { encode, decode } from '../../src/main/services/files'
import { analyze } from '../../src/shared/storyboard/source'
import { generate as story } from '../../src/shared/storyboard/generate'
import { defaults, type Settings } from '../../src/shared/storyboard/model'
import { duo, draft, start, current, models, library } from '../../src/shared/visualPrompt/model'
import { sources, framing, ratio, sourceKey } from '../../src/shared/visualPrompt/direction'
import {
  copy,
  create,
  actor,
  impact,
  sheet,
  update,
  remove,
  references
} from '../../src/shared/visualPrompt/profiles'
import { lighting, shotTypes, weather } from '../../src/shared/visualPrompt/presets'
import { styles } from '../../src/shared/visualPrompt/styles'
import {
  approve,
  compile,
  generate,
  restore,
  revise,
  brief,
  artwork
} from '../../src/shared/visualPrompt/compiler'
import { choose, batch, budget } from '../../src/shared/visualPrompt/batch'
import { adapt, job, storePlan } from '../../src/shared/visualPrompt/adapter'
import { check, validate } from '../../src/shared/visualPrompt/validate'
import { options, exportFile, read, readProfile, writeProfile } from '../../src/shared/visualPrompt/files'
import { fixture } from '../fixtures/ai'
import { settings } from '../../src/shared/ai/config'
const line = '아파트 거실 책상 앞에 앉은 남자가 노트에 생각을 적습니다.'
function setup(n = 4, multi = false) {
  const p = newProject(),
    k: Settings = { ...defaults('Growth', n * 7, 'ko'), mode: 'Sentence', input: 'Direct' },
    b = story(
      p,
      k,
      analyze(
        p,
        k,
        '# 일상\n' + Array.from({ length: n }, (_, i) => '오늘 ' + (i + 1) + '번째 ' + line).join(' ')
      )
    )
  for (const [i, s] of b.scenes.entries()) {
    const h = s.shots[0]
    h.visual = 'AI Image'
    const frames = s.end - s.start
    s.shots = multi
      ? [
          { ...h, frames: Math.floor(frames / 2) },
          { ...h, frames: Math.ceil(frames / 2), id: 'alt' + i }
        ]
      : [{ ...h, frames }]
  }
  const rows = sources(b),
    v = rows[0],
    book = start(b)
  const h = create('Character', duo('a Korean man', '한국인 남성'), {
    age: duo('48 years old', '48세'),
    hair: duo('short black hair', '짧은 검은 머리'),
    features: duo('black-framed glasses', '검은 테 안경')
  })
  h.locks = ['age', 'hair', 'features']
  const c = create(
      'Costume',
      duo('home outfit', '실내복'),
      { upper: duo('navy sweater', '남색 스웨터'), lower: duo('beige cotton trousers', '베이지색 면바지') },
      h.id
    ),
    loc = create('Location', duo('a living room', '거실')),
    item = create('Object', duo('wooden desk', '나무 책상'))
  h.outfit = c.id
  book.profiles = [h, c, loc, item]
  Object.assign(book.config, {
    style: 60,
    styleLock: true,
    palette: duo('warm amber', '따뜻한 호박색'),
    length: 'Detailed'
  })
  const base = draft(b, v.s.id, v.h.id)
  base.link = { ...base.link, cast: [actor(h.id)], location: loc.id, objects: [item.id] }
  const d = generate(b, book, base, v),
    a = current(d)!
  book.docs = [d]
  p.ai = { v: 1, routes: [], versions: [], storyboard: b, visualPrompts: book }
  const codes = () => check(book, d, v, p).map((x) => x.code)
  return { p, b, book, h, c, loc, item, d, base, a, v, rows, codes }
}
const media = (id: string) =>
  mediaSchema.parse({
    id,
    type: 'image',
    absolutePath: '테스트.png',
    relativePath: '테스트.png',
    bytes: 1,
    folderId: null,
    modifiedAt: new Date().toISOString(),
    name: '여수.png',
    originalName: '여수.png'
  })
const answer = {
  subjectEn: 'A man',
  subjectKo: '남자',
  actionEn: 'writing',
  actionKo: '작성',
  settingEn: 'a desk',
  settingKo: '책상'
}
test('Require a human bilingual check for model drafts', () => {
  const { b, book, base, v } = setup()
  const d = generate(b, book, base, v, 'Camera', 0, { model: 'fixture', data: answer })
  expect(() => approve(book, d, v)).toThrow('stale')
  expect(() =>
    generate(b, book, base, v, 'Camera', 0, { model: 'fixture', data: { ...answer, actionKo: 'writing' } })
  ).toThrow('language')
})
const tests: Record<string, (s: ReturnType<typeof setup>) => unknown> = {
  '01 script to storyboard': ({ rows }) => expect(rows[0].body).toContain(line),
  '02 shot identity': ({ v, d }) => expect([d.shot, d.scene]).toEqual([v.h.id, v.s.id]),
  '03 strict records': ({ book, d }) =>
    expect(library.safeParse({ ...book, docs: [d, d] }).success).toBe(false),
  '04 English': ({ a }) => expect(a.en).toContain('black-framed glasses'),
  '05 Korean': ({ a }) => expect(a.ko).toContain('검은 테 안경'),
  '06 bilingual discrepancy': ({ a, codes }) => {
    a.ko = a.ko.replace('거실', '학교')
    expect(codes()).toContain('language')
  },
  '07 character': ({ h, book }) => {
    expect(readProfile(writeProfile(h))).toEqual(h)
    expect(sheet(book, h, false).length).toBeGreaterThan(3)
  },
  '08 independent copy': ({ h }) => {
    const x = copy(h)
    expect(x.id).not.toBe(h.id)
    expect(x.traits).not.toBe(h.traits)
  },
  '09 lock': ({ book, h }) => expect(() => update(book, { ...h, traits: {} })).toThrow('locked'),
  '10 age': ({ a, codes }) => {
    a.en = a.en.replace('48', '25')
    expect(codes()).toContain('appearance')
  },
  '11 hair': ({ a, codes }) => {
    a.ko = a.ko.replace('짧은', '긴')
    expect(codes()).toContain('appearance')
  },
  '12 outfit': ({ a }) => {
    expect(a.en).toContain('navy sweater')
    expect(a.ko).toContain('베이지색 면바지')
  },
  '13 costume discrepancy': ({ a, codes }) => {
    a.en = a.en.replace('navy', 'white')
    expect(codes()).toContain('costume')
  },
  '14 multiple characters': ({ base, b, v, book, h }) => {
    const x = copy(h)
    x.outfit = ''
    book.profiles.push(x)
    base.link.cast.push(actor(x.id, 1))
    expect(current(generate(b, book, base, v))!.en).toContain('2 featured people')
  },
  '15 reference': ({ book, d, p, codes, h }) => {
    p.mediaAssets = [media('ref')]
    h.refs = [{ id: 'ref', type: 'Face', primary: true }]
    expect(references(book, d).assets).toEqual(['ref'])
    expect(codes()).not.toContain('reference')
  },
  '16 absent file': ({ book, d, v, codes, p }) => {
    d.link.refs = [{ id: 'no', type: 'Color', primary: true }]
    expect(codes()).toContain('reference')
    expect(job(book, d, v, check(book, d, v, p), true).approvalStatus).toBe('Missing Reference')
  },
  '17 location': ({ a }) => expect(a.en).toContain('living room'),
  '18 continuity': ({ a, codes }) => {
    a.en = a.en.replace('living room', 'lake')
    expect(codes()).toContain('place')
  },
  '19 object links': ({ item, book, d }) => {
    expect(impact(book).get(item.id)?.has(d.shot)).toBe(true)
    expect(() => remove(book, item)).toThrow('linked')
  },
  '20 oil': ({ a }) => {
    expect(styles.length).toBe(67)
    expect(a.en).toContain('brushwork')
  },
  '21 photography': ({ b, book, base, v }) => {
    book.config.style = 0
    expect(current(generate(b, book, base, v))!.en).toContain('Photorealistic')
  },
  '22 3D': ({ b, book, base, v }) => {
    book.config.style = 49
    expect(current(generate(b, book, base, v))!.en).toContain('3D')
  },
  '23 locked style': ({ b, book, base, v, d }) =>
    expect(generate(b, book, base, v, 'Style', 3).intent.style).toEqual(d.intent.style),
  '24 light': ({ b, book, base, v }) => {
    book.config.global.light = lighting[1]
    expect(generate(b, book, base, v).intent.light).toEqual(lighting[1])
  },
  '25 weather time': ({ a, d, codes }) => {
    d.intent.time = duo('night')
    d.intent.light = duo('daylight')
    d.intent.weather = weather[2]
    a.en += ' sunny'
    expect(codes()).toEqual(expect.arrayContaining(['light', 'weather']))
  },
  '26 focal length': ({ b, book, base, v }) => {
    book.config.global.shot = duo('Wide')
    expect(generate(b, book, base, v).intent.lens?.[0]).toBe('24mm')
  },
  '27 camera': ({ b, book, base, v }) => {
    book.config.global.shot = shotTypes[3]
    expect(generate(b, book, base, v).intent.shot).toEqual(shotTypes[3])
  },
  '28 subtitles': ({ a }) => expect(a.ko).toContain('자막'),
  '29 head to toe': () => expect(framing('16:9', 'Full').margin[0]).toContain('head to toe'),
  '30 landscape': () => expect(ratio(1920, 1080)).toBe('16:9'),
  '31 vertical': () => expect(framing(ratio(1080, 1920), 'Wide').margin[1]).toContain('25%'),
  '32 colors': ({ a }) => expect(a.en).toContain('warm amber'),
  '33 negative': ({ a }) => expect(a.negative).toContain('logos'),
  '34 conflict': ({ a, codes }) => {
    a.negative = 'black hair'
    expect(codes()).toContain('negative')
  },
  '35 adapters': ({ book, d }) => {
    for (const target of models) {
      book.config.target = target
      expect(adapt(book, d).positivePrompt).toContain('48 years old')
    }
  },
  '36 strip unsupported': ({ book, d }) => {
    book.config.target = 'Gemini'
    book.config.params.seed = 5
    expect(adapt(book, d).seed).toBeUndefined()
    expect(adapt(book, d).negativePrompt).toBeUndefined()
  },
  '37 essential fields retained': ({ book, d }) => {
    const c = compile(book, d, d.intent, 80)
    expect(c.excess).toBeGreaterThan(0)
    expect(c.value.en).toContain('glasses')
  },
  '38 duplicate': ({ p, rows, book, d }) => {
    book.docs.push({ ...d, shot: rows[1].h.id })
    expect(validate(book, rows, p).some((x) => x.code === 'repeat')).toBe(true)
  },
  '39 affected only': ({ book, d, rows, v }) => {
    d.intent.light = lighting[0]
    d.manual.push('light')
    expect(choose(book, rows, [], { scope: 'Changed', shot: d.shot, ids: [] })).toEqual([v])
  },
  '40 user edit': ({ book, d, v, b }) =>
    expect(current(generate(b, book, revise(book, d, v, 'en', 'manual'), v))!.en).toBe('manual'),
  '41 locked text': ({ book, d, v }) => {
    d.locks = ['ko']
    expect(() => revise(book, d, v, 'ko', '변경')).toThrow('locked')
  },
  '42 batch': async ({ b, book, rows }) => expect((await batch(b, book, rows)).count).toBe(4),
  '43 retry': async ({ b, book, rows }) => {
    const r = await batch(b, book, rows, { model: 'fixture', infer: async () => '{' })
    expect(r.failed).toBe(4)
    expect(
      (await batch(b, r.book, choose(r.book, rows, [], { scope: 'Failed', shot: '', ids: [] }))).book.failed
    ).toEqual([])
  },
  '44 stop': async ({ b, book, rows }) =>
    expect((await batch(b, book, rows, { stop: () => true })).book.pending).toHaveLength(4),
  '45 resume': async ({ b, book, rows }) => {
    let n = 0
    const x = await batch(b, book, rows, { stop: () => n === 2, step: (i) => (n = i) })
    expect((await batch(b, x.book, rows.slice(2))).book.pending).toHaveLength(0)
  },
  '46 invalidation': async ({ book, b, v }) => {
    const opts = { model: 'fixture', cache: new Map(), infer: async () => JSON.stringify(answer) }
    await batch(b, book, [v], opts)
    expect((await batch(b, book, [v], opts)).requests).toBe(0)
    book.config.style = 11
    expect((await batch(b, book, [v], opts)).requests).toBe(1)
  },
  '47 version': ({ book, d, v, a }) =>
    expect(current(revise(book, d, v, 'ko', '새 문장'))?.parent).toBe(a.id),
  '48 recovery': ({ book, d, v, a }) =>
    expect(current(restore(book, revise(book, d, v, 'ko', '다른 문장'), v, a.id))?.ko).toBe(a.ko),
  '49 immutable history, UI undo covered separately': ({ book, d, v, a }) => {
    const next = revise(book, d, v, 'en', 'change')
    expect(next.versions).toHaveLength(2)
    expect(current(d)).toBe(a)
  },
  '50 persistence': ({ p, book }) => expect(decode(encode(p)).ai?.visualPrompts).toEqual(book),
  '51 TXT': ({ book, b, rows, a }) =>
    expect(exportFile(book, b, rows, { ...options, format: 'TXT' }).text).toContain(a.ko),
  '52 CSV': ({ book, b, rows, v }) => {
    v.s.title = '=SUM(A1)'
    expect(exportFile(book, b, rows, { ...options, format: 'CSV' }).text).toContain("'=SUM")
  },
  '53 JSON': ({ book, b, rows }) =>
    expect(JSON.parse(exportFile(book, b, rows).text).schema).toBe('bara-visual-1'),
  '54 re-import': ({ book, b, rows }) => expect(read(exportFile(book, b, rows).text, b)).toEqual(book),
  '55 Korean file': ({ p }) => {
    p.mediaAssets = [media('id')]
    expect(decode(encode(p)).mediaAssets[0].name).toBe('여수.png')
  },
  '56 plan': ({ book, d, v }) => {
    const j = job(book, approve(book, d, v), v, [], true)
    expect(j.approvalStatus).toBe('Ready')
    expect(storePlan(book, [j], true).jobs[0].approved).toBe(true)
  },
  '57 costs': ({ book, b, rows }) =>
    expect(budget(b, book, rows, settings.parse({}), fixture)).toMatchObject({
      cost: 0,
      requests: 4,
      imageCost: null
    }),
  '58 external references': ({ book, d, v }) => {
    book.config.target = 'Gemini'
    d.link.refs = [{ id: 'face', type: 'Face', primary: true }]
    const j = job(book, d, v, [], true)
    expect(j.approvalStatus).toBe('Needs Review')
    expect(JSON.stringify(brief(v, d))).not.toContain('"face"')
  },
  '59 local only': ({ book, b, rows }) =>
    expect(() => budget(b, book, rows, settings.parse({}), { ...fixture, local: false })).toThrow('privacy'),
  '62 storyboard digest': ({ book, d, v }) =>
    expect(sourceKey(book, d, { ...v, digest: 'changed' })).not.toBe(current(d)?.source),
  '63 schema invalid output': () => expect(artwork.safeParse({ subjectEn: 'missing' }).success).toBe(false),
  '64 script': ({ b }) => expect(b.lines[0].text).toContain(line),
  '65 library links only': ({ d, book }) => {
    d.link.refs = [{ id: 'file', type: 'Style', primary: true }]
    expect(JSON.stringify(book)).not.toContain('base64')
  }
}
for (const [name, run] of Object.entries(tests))
  test(name, async () => {
    await run(setup())
  })
test('60 scale 150 scenes / 300 shots / 500 versions', async () => {
  const { p, b, book, rows } = setup(150, true),
    t = performance.now()
  expect(rows).toHaveLength(300)
  p.mediaAssets = Array.from({ length: 100 }, (_, i) => media('ref' + i))
  for (const kind of ['Character', 'Location'] as const)
    for (let i = 1; i < (kind === 'Character' ? 20 : 50); i++) book.profiles.push(create(kind, duo(kind + i)))
  book.docs = []
  const first = await batch(b, book, rows)
  for (const [i, d] of first.book.docs.entries())
    d.link.refs = [{ id: 'ref' + (i % 100), type: 'Character', primary: true }]
  const result = await batch(b, first.book, rows.slice(0, 200))
  const warnings = validate(result.book, rows, p)
  expect(warnings.find((x) => x.code === 'reference')).toBeUndefined()
  expect(result.book.docs.flatMap((d) => d.versions)).toHaveLength(500)
  p.ai!.visualPrompts = result.book
  const saved = encode(p)
  expect(decode(saved).ai?.visualPrompts?.docs).toHaveLength(300)
  console.log('scale150', Math.round(performance.now() - t), Buffer.byteLength(saved))
}, 60000)
test('61 scale 1000 documents 3000 versions 10000 links', async () => {
  const { b, rows, book, d, v } = setup(),
    base = generate(b, book, generate(b, book, d, v), v)
  const t = performance.now()
  book.docs = Array.from({ length: 1000 }, (_, i) => ({
    ...base,
    id: 'doc' + i,
    shot: 'shot' + i,
    link: {
      ...base.link,
      refs: Array.from({ length: 10 }, (_, j) => ({ id: 'id' + j, type: 'Style' as const, primary: j === 0 }))
    }
  }))
  const parsed = library.parse(JSON.parse(JSON.stringify(book)))
  expect(parsed.docs.flatMap((d) => d.versions)).toHaveLength(3000)
  expect(impact(parsed).get('id9')?.size).toBe(1000)
  const list = parsed.docs.map((d) => ({ ...rows[0], h: { ...rows[0].h, id: d.shot } }))
  expect(
    choose(parsed, list, [], { scope: 'Character', profile: book.profiles[0].id, shot: '', ids: [] })
  ).toHaveLength(1000)
  console.log('scale1000', Math.round(performance.now() - t), Buffer.byteLength(JSON.stringify(book)))
}, 60000)
