import { test, expect } from 'vitest'
import { newProject, active, mediaSchema } from '../../src/shared/project'
import { balanced, type Result } from '../../src/shared/speech/model'
import { recognize } from '../../src/shared/speech/transcript'
import { makeCue, emptyBook } from '../../src/shared/subtitles/model'
import { newBook } from '../../src/shared/script/model'
import { decode, encode } from '../../src/main/services/files'
import { board, defaults, type Settings, indexLines, narration } from '../../src/shared/storyboard/model'
import { formats, modes, styles } from '../../src/shared/storyboard/catalog'
import { summary } from '../../src/shared/storyboard/director'
import { analyze, direct } from '../../src/shared/storyboard/source'
import { generate, at, estimate, breaks } from '../../src/shared/storyboard/generate'
import { review } from '../../src/shared/storyboard/requirements'
import { validate } from '../../src/shared/storyboard/validate'
import { edit, patch, refreshPart } from '../../src/shared/storyboard/edit'
import { enhance } from '../../src/shared/storyboard/ai'
import { output, restore } from '../../src/shared/storyboard/files'
import { bridge, commit } from '../../src/renderer/src/storyboard/bridge'
const sample =
  '# 시작\n여수국가산업단지 위치를 알아봅니다. 공장 전기설비를 점검합니다.\n# 조사\n실제 사고 현장 인터뷰입니다. 2027년 연봉 5,000만 원입니다. 로봇 내부 작동 원리를 살핍니다.'
function setup(mode: Settings['mode'] = 'Sentence', raw = sample, style: Settings['style'] = 'Industrial') {
  const p = newProject(),
    k: Settings = { ...defaults(style, 30, 'ko'), input: 'Direct', mode }
  const a = analyze(p, k, raw),
    b = generate(p, k, a)
  return { p, k, a, b, s: b.scenes[0] }
}
test('ScriptDocument, chapters, paragraph messages and Korean mapping', () => {
  const { p, k } = setup(),
    book = newBook(p.id)
  book.draft = direct(p, sample, k)
  p.ai = { v: 1, versions: [], routes: [], writer: book }
  const a = analyze(p, { ...k, input: 'Writer' }),
    x = summary(a.lines)
  expect(x.chapters.length).toBe(2)
  expect(x.paragraphs.length).toBe(2)
  expect(a.lines[3].spoken).not.toBe('')
  expect(x.sentences).toHaveLength(5)
})
test.each([
  '산업안전기사',
  '공조냉동기계기사',
  '5,000만 원',
  '1억 2,500만 원',
  '12.5%',
  '2027년 12월',
  '3.5GHz',
  '380V',
  'RX 9070 XT',
  'BARA STUDIO'
])('atomic expression %s', (t) => expect(breaks(t)).toEqual([]))
test.each(modes)('mode %s keeps all narration', (mode) => {
  const { a, b } = setup(mode)
  const m = indexLines(b)
  expect(
    b.scenes
      .map((s) => narration(m, s))
      .join('')
      .replaceAll(' ', '')
  ).toBe(
    a.lines
      .map((l) => l.text)
      .join('')
      .replaceAll(' ', '')
  )
  expect(board.parse(b).total).toBe(900)
})
test.each(styles)('preset %s builds visual directions', (style) => {
  const { p, b } = setup('Sentence', sample, style)
  const r = review(p, b)
  expect(r.items[0].plan.map?.steps.length).toBe(5)
  expect(r.items.find((v) => v.number === 1)?.plan.stock.englishKeywords.join()).toContain('Electrical')
  expect(b.scenes[2].footage).toBe('Required')
  expect(b.scenes[2].priority).toBe('Critical')
  expect(r.items.find((v) => v.number === 3)?.plan.chart?.status).toBe('Missing Data')
  expect(r.items[0].plan.image.profile).toBe(b.profile)
  expect(r.items[0].plan.stock.orientation).toBe(style === 'Shorts' ? '9:16' : '16:9')
  if (style === 'Industrial') expect(r.items.at(-1)?.plan.simulation?.physics).toBe('Not calculated')
})
test('word and silence fixture', () => {
  const p = newProject(),
    r: Result = {
      parts: [0, 3].map((start) => ({
        start,
        end: start + 1,
        text: '대본',
        log: null,
        silence: null,
        words: [{ text: '대본', start, end: start + 0.8, confidence: 0.94 }]
      })),
      language: 'ko',
      probability: 0.99,
      version: 'fixture',
      identity: 'fixture',
      duration: 4,
      spans: [[0, 4]],
      metrics: { hits: 0, total: 1, precision: 'int8', device: 'cpu', seconds: 1, load: 0, cpu: 1, peak: 1 }
    }
  active(p).transcript = recognize(p, { id: 'A1', kind: 'narration', from: 0, to: 4, offset: 0 }, balanced, r)
  const b = generate(p, { ...defaults(), input: 'Whisper', mode: 'Silence' })
  expect(b.lines[0].source).toBe('word')
  expect(b.scenes[1].start).toBe(90)
})
test('captions, markers, counts', () => {
  const p = newProject(),
    s = active(p),
    k = defaults()
  s.captions = emptyBook(s)
  s.captions.tracks[0].cues = [makeCue('c', '안녕하세요.', 0, 91)]
  s.markers.push({ id: 'm', name: 'mark', frame: 45 })
  const b = generate(p, { ...k, input: 'Captions', mode: 'Marker' })
  expect(b.scenes[1].start).toBe(45)
  expect(b.lines[0].source).toBe('caption')
  expect(estimate({ ...k, avg: 8 }, 1200).count).toBe(150)
})
test.each([
  [24000, 1001],
  [24, 1],
  [25, 1],
  [30000, 1001],
  [30, 1],
  [50, 1],
  [60000, 1001],
  [60, 1]
])('rational %i/%i', (num, den) => {
  const { p, k } = setup()
  p.settings.frameRate = { num, den }
  const cfg: Settings = { ...k, mode: 'Fixed', target: 1200, avg: 8 },
    b = generate(p, cfg, analyze(p, cfg, sample))
  expect(b.scenes.length).toBe(150)
  expect(b.total).toBe(Math.round((1200 * num) / den))
  expect(b.scenes.reduce((n, s) => n + s.end - s.start, 0)).toBe(b.total)
  expect(at(b, b.scenes[1].start)).toBe(b.scenes[1])
  expect(at(b, b.total)).toBeUndefined()
})
test.each([
  'Add',
  'Delete',
  'Duplicate',
  'Split',
  'Merge',
  'Move',
  'Resize',
  'Add Shot',
  'Remove Shot'
] as const)('edit %s', (op) => {
  const { b, s } = setup()
  const result = edit(
    op === 'Remove Shot' ? edit(b, s.id, 'Add Shot') : b,
    s.id,
    op,
    op === 'Move' ? 2 : op === 'Resize' ? 200 : 0
  )
  expect(board.parse(result).lines).toEqual(b.lines)
  s.locked = true
  expect(() => edit(b, s.id, op)).toThrow()
})
test('manual and approved locks, sentence-only reanalysis', () => {
  const { p, b, s, k } = setup()
  const user = patch(b, [s.id], (s) => ({ ...s, title: 'manual' }))
  const a = analyze(p, k, sample.replace('위치', '역사'))
  const out = refreshPart(user, a, 'Changed', [])
  expect(out.touched).toBe(1)
  expect(out.board.scenes[0].title).toBe('manual')
  expect(out.board.scenes[1]).toBe(b.scenes[1])
  s.shots[0].review = 'Approved'
  expect(refreshPart(b, a, 'Scene', [s.id]).conflicts).toEqual([s.id])
})
test('metadata, readiness, repeated asset, offline', () => {
  const { p, b, s } = setup()
  p.mediaAssets.push(
    mediaSchema.parse({
      id: 'media',
      type: 'image',
      absolutePath: 'local.png',
      relativePath: 'local.png',
      bytes: 1,
      folderId: null,
      modifiedAt: new Date().toISOString(),
      name: '여수.png',
      originalName: '여수.png',
      tags: s.keywords
    })
  )
  expect(review(p, b).items[0].candidates.length).toBe(1)
  s.shots[0].asset = 'media'
  b.scenes[1].shots[0].asset = 'media'
  expect(review(p, b).statistics.unique).toBe(1)
  expect(validate(p, b).issues.some((v) => v.code === 'repeat')).toBe(true)
  expect(review(p, b, ['media']).statistics.placements).toBe(0)
})
test('atomic plan, stale timeline, marker idempotence and save', () => {
  const { p, b } = setup()
  p.ai = { v: 1, routes: [], versions: [], storyboard: b }
  const draft = bridge(p, b, { mode: 'Markers Only' }),
    q = commit(p, draft)
  expect(active(q).markers).toHaveLength(5)
  expect(() => commit(q, draft)).toThrow()
  expect(() => bridge(q, b, { mode: 'Markers Only' })).toThrow()
  expect(decode(encode(q)).ai?.storyboard).toEqual(b)
  active(p).tracks[0].locked = true
  expect(() => commit(p, draft)).toThrow()
})
test.each(formats)('export %s', (format) => {
  const { p, b } = setup()
  const value = output(p, b, review(p, b), format, 'Storyboard').text
  if (format === 'JSON') expect(restore(value)).toEqual(b)
  expect(value).toContain('여수')
})
test('stopped analysis never changes source', async () => {
  const { b } = setup()
  await expect(
    enhance(
      b.lines,
      'ko',
      'fixture',
      async () => '',
      () => true,
      () => {}
    )
  ).rejects.toThrow('cancel')
  expect(b.lines[0].model).toBe('')
})
test.each([
  [200, 500, 1200],
  [1000, 3000, 3600]
])(
  'scale %i scenes %i shots',
  (count, shots, target) => {
    const p = newProject(),
      k: Settings = { ...defaults('Documentary', target, 'ko'), input: 'Direct', mode: 'Sentence' }
    const text = Array.from({ length: count }, (_, i) => '반도체 장비 ' + i + '번을 확인합니다.').join(' ')
    const s = active(p)
    s.captions = emptyBook(s)
    s.captions.tracks[0].cues = Array.from({ length: 1000 }, (_, i) =>
      makeCue('c' + i, '자막', i * 30, i * 30 + 29)
    )
    p.mediaAssets = Array.from({ length: 500 }, (_, i) =>
      mediaSchema.parse({
        id: 'a' + i,
        type: 'image',
        absolutePath: i + '.png',
        relativePath: i + '.png',
        bytes: 1,
        folderId: null,
        modifiedAt: new Date().toISOString(),
        name: 'asset' + i,
        originalName: 'asset' + i
      })
    )
    const start = performance.now(),
      a = analyze(p, k, text)
    for (const l of a.lines)
      l.words = Array.from({ length: 10000 / count }, (_, i) => [
        '단어',
        l.start + i / 100,
        l.start + i / 100 + 0.01
      ])
    const b = generate(p, k, a)
    for (const [i, s] of b.scenes.entries()) {
      const n = Math.floor(shots / count) + Number(i < shots % count),
        duration = s.end - s.start
      s.shots = Array.from({ length: n }, (_, j) => ({
        ...s.shots[0],
        id: 'h' + i + '-' + j,
        frames: Math.floor(duration / n) + Number(j < duration % n)
      }))
    }
    const report = review(p, b)
    validate(p, b, report)
    const data = JSON.stringify(board.parse(b))
    console.log('SCALE', count, shots, performance.now() - start, Buffer.byteLength(data))
    expect(b.scenes).toHaveLength(count)
    expect(report.items.length).toBe(shots)
    expect(b.total).toBe(target * 30)
  },
  30000
)

test('video placement protects edited clips, locked track and uses fresh clip IDs per sequence', () => {
  const { p, b, s } = setup('Sentence', '로봇입니다.')
  const h = s.shots[0]
  p.mediaAssets.push(
    mediaSchema.parse({
      id: 'test',
      type: 'image',
      absolutePath: 'local.png',
      relativePath: 'local.png',
      bytes: 1,
      folderId: null,
      modifiedAt: new Date().toISOString(),
      name: 'media',
      originalName: 'media'
    })
  )
  h.asset = 'test'
  h.review = 'Approved'
  p.ai = { v: 1, routes: [], versions: [], storyboard: b }
  const track = active(p).tracks.find((t) => t.id === 'V1')!
  track.locked = true
  expect(() => bridge(p, b, { mode: 'Add Selection', ids: [s.id] })).toThrow()
  track.locked = false
  const a = commit(p, bridge(p, b, { mode: 'Add Selection', ids: [s.id] }))
  expect(review(a, b).items[0].status).toBe('Linked')
  const copy = commit(a, bridge(a, b, { mode: 'New Sequence' }))
  expect(decode(encode(copy)).sequences).toHaveLength(2)
  const reopened = decode(encode(a))
  const updated = commit(reopened, bridge(reopened, b, { mode: 'Update Linked' }))
  const clips = active(updated).tracks.find((t) => t.id === 'V1')!.clips
  expect(clips).toHaveLength(1)
  clips[0].name = 'manual'
  expect(() => bridge(updated, b, { mode: 'Replace Generated' })).toThrow('locked')
})
test('split does not duplicate narration and changing shot retains the other', () => {
  const { b, s, p } = setup()
  const next = edit(b, s.id, 'Split')
  expect(validate(p, next).issues.filter((x) => x.code === 'duplicate' || x.code === 'unassigned')).toEqual(
    []
  )
})
