import { expect, test } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { mkdirSync, writeFileSync } from 'node:fs'
import { active, newProject, clipSchema, projectSchema } from '../../src/shared/project'
import { decode, encode } from '../../src/main/services/files'
import { applyCommand } from '../../src/renderer/src/timeline/commands'
import { baseCounter, type Counter, type Title, styled, face } from '../../src/shared/titles/model'
import { catalog, template, brands, brandFace } from '../../src/shared/titles/templates'
import { names, action, motion, timeline } from '../../src/shared/titles/motion'
import { TitleRenderer, imageIds } from '../../src/shared/titles/renderer'
import { layout, resetLayout } from '../../src/shared/titles/layout'
import {
  titleClip,
  createTitlePlan,
  applyTitlePlan,
  previewTitlePlan,
  serializeTitlePlan,
  cancelTitlePlan,
  regenerateTitlePlan,
  parseRows
} from '../../src/shared/titles/plan'
import { clusters, revise, styleRange, atRun, cutRuns, spliceRuns } from '../../src/shared/titles/rich'
import { count } from '../../src/shared/titles/numbers'
const make = (w: number, h: number) => createCanvas(w, h) as unknown as HTMLCanvasElement
const s = { width: 320, height: 180 },
  ctx = make(s.width, s.height).getContext('2d')!
const renderer = new TitleRenderer(make)
function bitmap(c: Title, n: number) {
  ctx.clearRect(0, 0, 320, 180)
  renderer.draw(ctx, c, s, n, 30, new Map())
  return Buffer.from(ctx.getImageData(0, 0, 320, 180).data)
}
test.each(catalog)('template $id · $name', ({ id, ko }) => {
  const f = template(id, ko)
  const c = titleClip(f, 'V4', 0, 150)
  expect(clipSchema.safeParse(c).success).toBe(true)
  const l = layout(ctx, f, s)
  expect(l.letters.length).toBeGreaterThan(0)
  expect(l.box.w).toBeLessThanOrEqual(s.width)
  const pixels = bitmap(c, 76)
  expect(pixels.some((x, i) => i % 4 === 3 && x > 0)).toBe(true)
  expect(bitmap(c, 76).equals(pixels)).toBe(true)
  const v = layout(ctx, f, { width: 720, height: 1280 })
  expect(v.portrait).toBe(true)
  expect(v.box.x + v.box.w).toBeLessThanOrEqual(720.01)
})
test.each(names.map((name, i) => [i + 1, name] as const))('motion %i %s time and seek', (id) => {
  const f = template(1, '한글 Motion! 123')
  const d = f.design,
    a = action(id)
  d.entrance = a
  const c = titleClip(f, 'V4', 0, 150)
  const at = (t: number) => bitmap(c, Math.floor(t * (a.duration - 1)))
  const first = at(0.21)
  expect([0.45, 0.7, 0.93].some((t) => !at(t).equals(first))).toBe(true)
  expect(at(0.21).equals(first)).toBe(true)
  d.emphasis = { ...a, loop: true }
  d.exit = action(2)
  expect(timeline(d, 70, 150)?.phase).toBe('emphasis')
  expect(timeline(d, 149, 150)?.phase).toBe('exit')
})
test('Hangul clusters, multicodepoint emoji, code unit ranges and replace', () => {
  expect(clusters('한한👨‍👩‍👦!').map((g) => g.value)).toEqual(['한', '한', '👨‍👩‍👦', '!'])
  const a = styleRange([], 0, 7, { weight: 700 })
  const b = styleRange(a, 2, 5, { italic: true })
  expect(atRun(b, 2)).toEqual({ weight: 700, italic: true })
  expect(styleRange(b, 0, 7, null)).toEqual([])
  const cut = cutRuns(b, 2, 5)
  expect(spliceRuns(b, 2, 5, 3, cut)).toEqual(b)
  const changed = revise('한국 가나다라', '한국가 가나다라', b)
  expect(atRun(changed, 5).italic).toBe(true)
  expect(atRun(changed, 7).weight).toBe(700)
})
test('overflow, typography and safe area', () => {
  const base = template(1, '한글 ABC')
  const f = structuredClone(base)
  Object.assign(f.design, { tracking: 6, spacing: 17, leading: 1.6, align: 'right' })
  const full = { width: 3840, height: 2160 }
  const l = layout(ctx, f, full)
  expect(l.bounds.w).toBeGreaterThan(layout(ctx, base, full).bounds.w)
  expect(l.bounds.x).toBeGreaterThan(layout(ctx, base, full).bounds.x)
  const long = template(1, '긴 문장을 여러 번 반복합니다. '.repeat(180))
  Object.assign(long.design.box, { fit: false, maxLines: 3, wrap: true })
  expect(layout(ctx, long, full).overflow).toBe(true)
  const multi = template(1, '줄1\n줄2')
  expect(layout(ctx, multi, s).lines).toBe(2)
  expect(layout(ctx, template(1, 'مرحبا بالعالم'), s).rtl).toBe(true)
  resetLayout()
  expect(layout(ctx, multi, s).letters).toHaveLength(4)
})
test('word, paragraph and selection units', () => {
  const f = template(1, '하나 둘\n사람들')
  const g = layout(ctx, f, { width: 1920, height: 1080 }).letters
  for (const unit of ['word', 'paragraph', 'line', 'character', 'selection'] as const) {
    f.design.entrance = { ...action(12), unit, stagger: 9, start: 0, end: 1 }
    const m = motion(f.design, 4, 150, g, 30)
    expect(m.run(g[0]).alpha).not.toBe(m.run(g.at(-1)!).alpha)
  }
})
const examples: [Partial<Counter>, string][] = [
  [{ to: '100000000', format: 'won' }, '100,000,000원'],
  [{ to: '100000000', mode: 'currency' }, '₩100,000,000'],
  [{ to: '100000000', format: 'korean' }, '1억 원'],
  [{ to: '125000000', format: 'korean' }, '1억 2,500만 원'],
  [{ to: '125000', symbol: '$' }, '$125,000'],
  [{ to: '25.75', places: 2, mode: 'percent' }, '25.75%'],
  [{ to: '1250', suffix: '명' }, '1,250명'],
  [{ to: '7500000', format: 'man' }, '750만 원'],
  [{ to: '2027', format: 'year' }, '2027년'],
  [{ to: '12.5', places: 1, plus: true, mode: 'progress' }, '+12.5%'],
  [{ to: '-8.25', places: 2, mode: 'percent' }, '-8.25%'],
  [{ to: '1000', format: 'thousand' }, '1천 원'],
  [{ to: '1000000000000', format: 'jo' }, '1조 원'],
  [{ to: '125000000', format: 'eok', places: 2 }, '1.25억 원'],
  [{ to: '-8.254', places: 2, rounding: 'floor' }, '-8.26'],
  [{ to: '2.005', places: 2 }, '2.01'],
  [
    { to: '9007199254740993999999.998877665544', places: 12, group: false },
    '9007199254740993999999.998877665544'
  ]
]
test.each(examples)('counter %o to %s', (o, v) => {
  const c = { ...baseCounter, ...o }
  expect(count(c, c.duration - 1).value).toBe(v)
  expect(count(c, 1000).value).toBe(v)
})
test('counter examples including leap year', () => {
  const sample = (o: Partial<Counter>, frames: number[]) =>
    frames.map((n) => count({ ...baseCounter, duration: 101, ...o }, n).value)
  expect(sample({ format: 'won', to: '100000000' }, [0, 10, 50, 100])).toEqual([
    '0원',
    '10,000,000원',
    '50,000,000원',
    '100,000,000원'
  ])
  expect(sample({ mode: 'percent' }, [0, 25, 50, 75, 100])).toEqual(['0%', '25%', '50%', '75%', '100%'])
  expect(sample({ from: '10', to: '1', suffix: '위', duration: 10 }, [0, 1, 2, 9])).toEqual([
    '10위',
    '9위',
    '8위',
    '1위'
  ])
  expect(sample({ suffix: '달러', to: '100000' }, [0, 1, 10, 100])).toEqual([
    '0달러',
    '1,000달러',
    '10,000달러',
    '100,000달러'
  ])
  expect(sample({ format: 'korean', to: '125000000' }, [0, 40, 80, 100])).toEqual([
    '0원',
    '5,000만 원',
    '1억 원',
    '1억 2,500만 원'
  ])
  expect(sample({ mode: 'date', from: '20240228', to: '20240301' }, [50])).toEqual(['2024-02-29'])
})
const input = '순위,직업명,연봉\n1위,"시연, 데이터","125,000,000원"\n2,자료,5%'
const rows = parseRows(input, 'csv')
const options = { start: 0, duration: 150 }
test('rank plan validate, preview, apply, cancel, collisions, locks and stale revision', () => {
  const p = newProject(),
    q = createTitlePlan(p, 2, rows, { ...options, linked: true, brand: brands[0] })
  expect(rows[0]).toMatchObject({ title: '시연, 데이터', rank: 1, value: '125000000', unit: '원' })
  expect(q.generatedGraphics).toHaveLength(2)
  const t = previewTitlePlan(p, 2, JSON.parse(serializeTitlePlan(q)))
  const c = active(t).tracks.find((t) => t.id === 'V4')!.clips[0] as Title
  expect(c.text.design?.counter?.to).toBe('125000000')
  expect(c.text.design?.linked).toBe(true)
  expect(active(p).tracks.flatMap((t) => t.clips)).toHaveLength(0)
  expect(regenerateTitlePlan(p, 3, q).sourceRevision).toBe(3)
  expect(() => applyTitlePlan(p, 2, cancelTitlePlan(q))).toThrow()
  expect(() => applyTitlePlan(p, 3, q)).toThrow()
  expect(() => applyTitlePlan(t, 2, q)).toThrow()
  for (const tr of active(p).tracks) tr.locked = true
  expect(createTitlePlan(p, 2, rows, options).validationResult).toBe(false)
  expect(() => applyTitlePlan(p, 2, q)).toThrow()
})
test('refuse invented values and malformed input', () => {
  const q = createTitlePlan(newProject(), 0, parseRows('직업명', 'plain'), {
    ...options,
    kind: 'ranking',
    template: 39
  })
  expect(q.warnings).toContain('rank')
  expect((q.generatedTitles[0] as Title).text.design?.counter).toBeUndefined()
  expect(() => parseRows('title,value\na,12.12.1', 'csv')).toThrow()
  expect(() => parseRows('[{"title":""}]', 'json')).toThrow()
  expect(() => parseRows('title\n"bad', 'csv')).toThrow()
  expect(() => parseRows('a\n'.repeat(2001), 'plain')).toThrow()
})
test('split maintains the local clock through project round trip and invalid design isolation', () => {
  const p = newProject()
  const t = active(p).tracks.find((t) => t.id === 'V4')!
  const c = titleClip(template(1, '텍스트'), 'V4', 0, 150)
  t.clips.push(c)
  const q = applyCommand(p, {
    type: 'edit',
    sequenceId: active(p).id,
    op: { kind: 'split', ids: [c.id], linked: true, frame: 12 },
    confirmed: true
  }).project
  const cuts = active(decode(encode(q))).tracks.find((t) => t.id === 'V4')!.clips as Title[]
  expect(cuts.length).toBe(2)
  expect(cuts[1].text.design?.offset).toBe(12)
  expect(timeline(face(cuts[1].text).design, 1, 138)).toEqual(timeline(face(c.text).design, 13, 150))
  const raw = JSON.parse(encode(p))
  raw.project.sequences[0].tracks[active(p).tracks.indexOf(t)].clips[0].text.design.version = 3
  const restored = active(decode(JSON.stringify(raw))).tracks.find((t) => t.id === 'V4')!.clips[0] as Title
  expect(restored.text.rejectedDesign).toBeDefined()
  expect(restored.text.value).toBe('텍스트')
})
test.each(brands)('brand $name', (b) => {
  const f = brandFace(template(1, '결과'), b, true)
  expect(styled.safeParse(f).success).toBe(true)
  expect(f.design.brand).toBe(b.id)
  const c = titleClip(f, 'V4', 0, 100)
  f.design.runs = [
    { start: 0, end: 1, style: { fill: { ...f.design.fill, mode: 'image', image: 'texture' } } }
  ]
  expect(imageIds(c)).toContain('texture')
})
test('batch memory and seek measurements', () => {
  const samples = []
  for (const size of [100, 500]) {
    const p = newProject()
    const data = Array.from({ length: size }, (_, i) => ({
      title: '기술과 문화 ' + i,
      animation: (i % 40) + 1
    }))
    const before = process.memoryUsage(),
      start = performance.now()
    const plan = createTitlePlan(p, 0, data, options)
    const q = applyTitlePlan(p, 0, plan)
    const made = performance.now()
    expect(projectSchema.safeParse(q).success).toBe(true)
    const file = encode(q),
      restored = decode(file)
    const clips = active(restored).tracks.flatMap((t) => t.clips) as Title[]
    expect(clips).toHaveLength(size)
    const loaded = performance.now()
    for (const c of clips) renderer.draw(ctx, c, s, c.startFrame + 8, 30, new Map())
    samples.push({
      size,
      createApplyMs: made - start,
      validateRoundtripMs: loaded - made,
      renderMs: performance.now() - loaded,
      before,
      after: process.memoryUsage(),
      bytes: Buffer.byteLength(file)
    })
  }
  mkdirSync('verification/titles', { recursive: true })
  writeFileSync('verification/titles/batch.json', JSON.stringify(samples, null, 2))
}, 45000)

test.each([11, 34, 36, 37])('split preserves character clock and seed %i', (id) => {
  const f = template(1, '한글 SEED 123')
  f.design.entrance = { ...action(id), duration: 60 }
  const c = titleClip(f, 'V4', 0, 150),
    second = structuredClone(c)
  second.startFrame = 13
  second.durationFrames = 137
  Object.assign(second.text.design!, { offset: 13, length: 150 })
  for (const n of [13, 17, 23, 50]) expect(bitmap(c, n).equals(bitmap(second, n))).toBe(true)
})
test('JSON money outside safe integers must be a string', () => {
  expect(() => parseRows('{"title":"시험","value":99000000000000001}', 'json')).toThrow()
  expect(parseRows('{"title":"시험","value":"99000000000000001"}', 'json')[0].value).toBe('99000000000000001')
})
