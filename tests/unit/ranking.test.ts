import { test, expect } from 'vitest'
import { active, newProject, projectSchema } from '../../src/shared/project'
import { makeItem, blank, metric, rankingSchema, changed } from '../../src/shared/ranking/model'
import { calculate, normalizeWeights, normalize, asDataset } from '../../src/shared/ranking/calculate'
import { numberLabel, speak } from '../../src/shared/ranking/script'
import { audit, editingContext, editScene } from '../../src/shared/ranking/quality'
import { graphic } from '../../src/shared/ranking/graphics'
import { importData } from '../../src/shared/ranking/input'
import { plan, schedule, impacted, voiceKey } from '../../src/shared/ranking/planning'
import { compile } from '../../src/shared/ranking/compile'
import { reveals } from '../../src/shared/ranking/catalog'
import { analyze } from '../../src/shared/graphics/director'
import { documentSchema } from '../../src/shared/graphics/model'
import { snapshotForRender } from '../../src/shared/render'
import { defaults, startHistory } from '../../src/renderer/src/history/model'
import { record, navigate } from '../../src/renderer/src/history/core'
import { demo45 } from '../fixtures/ranking45'
import { chart } from '../../src/shared/visualization/model'
import { prepareRace } from '../../src/shared/visualization/race'
import { encode, decode } from '../../src/main/services/files'
function setup(values = [10, 5, 5, 0]) {
  const p = newProject(),
    r = blank(p),
    key = r.criteria[0].id
  r.title = '순위 시험'
  r.count = values.length
  r.items = values.map((v, j) => makeItem('후보' + j, { [key]: v }))
  return { p, r, key }
}
for (const [method, ranks] of [
  ['Competition', [1, 2, 2, 4]],
  ['Dense', [1, 2, 2, 3]],
  ['Ordinal', [1, 2, 3, 4]],
  ['Priority', [1, 2, 3, 4]]
] as const)
  test(method, () => {
    const { r } = setup()
    r.ties = method
    r.items[2].priority = 2
    const { ranked } = calculate(r)
    expect(ranked.map((x) => x.rank)).toEqual(ranks)
    expect(ranked[1].title).toBe('후보2')
  })
test('ties across a cutoff', () => {
  const { r } = setup([9, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1])
  r.count = 10
  expect(calculate(r).ranked.length).toBe(11)
  r.boundary = 'Priority'
  expect(calculate(r).ranked.length).toBe(10)
  r.boundary = 'Select'
  expect(calculate(r).issues.some((i) => i.code === 'select')).toBe(true)
  r.items[10].chosen = true
  expect(calculate(r).ranked.at(-1)?.id).toBe(r.items[10].id)
})
test('fixed, reverse, percentile, explicit scores, constant', () => {
  const c = metric('A'),
    list = [1, 3, 3, 5]
  expect(normalize(c, list)(3)).toBe(50)
  c.method = 'Percentile'
  expect(normalize(c, list)(3)).toBe(50)
  c.method = 'Range'
  c.ascending = true
  expect(normalize(c, list)(3)).toBe(97)
  c.method = 'Score'
  expect(normalize(c, list)(101)).toBeNaN()
  c.method = 'MinMax'
  expect(normalize(c, [8, 8])(8)).toBe(50)
})
test('weighted vs equal, missing excluded and recalculated', () => {
  const { r, key } = setup([100, 0])
  const c = metric('B', 40)
  r.items[0].values[c.id] = 0
  r.items[1].values[c.id] = 100
  r.criteria.push(c)
  r.mode = 'Weighted'
  expect(calculate(r).issues.some((i) => i.code === 'weights')).toBe(true)
  r.criteria[0].weight = 60
  r.criteria = normalizeWeights(r.criteria)
  expect(calculate(r).ranked.map((x) => x.score)).toEqual([60, 40])
  r.mode = 'Multi'
  expect(calculate(r).ranked.map((x) => x.rank)).toEqual([1, 1])
  r.items[0].values[key] = null
  r.criteria[0].missing = 'Exclude'
  expect(calculate(r).ranked).toHaveLength(1)
})
test('unsupported facts never fill missing ranks', () => {
  const { r, key } = setup([5, 6, 7, 3, 2, 4, 9])
  r.count = 10
  expect(calculate(r).ranked.length).toBe(7)
  r.items[1].title = r.items[0].title
  r.items[3].units[key] = 'dollar'
  r.items[2].values[key] = null
  expect(calculate(r).issues.map((i) => i.code)).toEqual(
    expect.arrayContaining(['short', 'unit', 'duplicate', 'source', 'missing'])
  )
})
test('import takes a snapshot, editorial order independent of metric and publication order', () => {
  const { r } = demo45('Full_Production'),
    d = r.original!
  const n = importData(r, d)
  expect(n.criteria[0].unit).toBe('만 원')
  n.criteria[0].ascending = true
  n.mode = 'Single'
  n.order = 'First'
  expect(calculate(n).display[0].title).toBe(r.items[0].title)
  n.mode = 'Imported'
  n.items.forEach((i, j) => (i.rank = j + 1))
  n.order = 'Countdown'
  expect(calculate(n).display[0].rank).toBe(10)
  d.rows[0][0] = 'edited'
  expect(n.original?.rows[0][0]).not.toBe('edited')
})
test('Korean pronunciation', () =>
  expect(speak('TOP 5 10위 4,500만 원 12.5%', true)).toBe('톱 파이브 십 위 사천오백만 원 십이 점 오 퍼센트'))
for (const n of [1, 3, 5, 10, 20, 50, 100])
  for (const [num, den] of [
    [24000, 1001],
    [24, 1],
    [25, 1],
    [30000, 1001],
    [30, 1],
    [50, 1],
    [60000, 1001],
    [60, 1]
  ])
    test('TOP ' + n + ' ' + num + '/' + den, () => {
      const { p, r } = setup(Array.from({ length: n }, (_, j) => j))
      r.frameRate = { num, den }
      r.duration = 1800
      const q = plan(p, r)
      expect(q.actual).toBe(Math.round((1800 * num) / den))
      let f = 0
      for (const c of q.chapters)
        for (const s of c.scenes) {
          expect(s.start).toBe(f)
          f += s.frames
        }
      expect(f).toBe(q.actual)
      expect(q.snapshot).toHaveLength(n)
      expect(q.chapters.filter((c) => c.item).map((c) => c.rank)).toEqual(
        Array.from({ length: n }, (_, j) => n - j)
      )
    })
test('50 reveal documents with distinct motion and editable channels', () => {
  const { p, r } = demo45('Shorts'),
    a = analyze(p),
    q = plan(p, r),
    c = q.chapters.find((c) => c.rank === 1)!,
    s = c.scenes[0],
    signatures = new Set<string>()
  expect(reveals).toHaveLength(50)
  for (let i = 0; i < 50; i++) {
    const d = documentSchema.parse(graphic(a, q, c, { ...s, reveal: i }))
    const l = d.layers.find((x) => x.role === 'number')!
    expect(l.text).toBe('1위')
    expect(l.start).toBeGreaterThan(0)
    signatures.add(
      JSON.stringify(
        d.layers
          .filter((x) => ['number', 'motif'].includes(x.role))
          .map((x) => [x.shape, x.effect, x.channels.map((c) => c.keys.map((k) => [k.frame, k.value]))])
      )
    )
  }
  expect(signatures.size).toBe(50)
})
test('spill, lock conflicts, stale approval, changed speech only', () => {
  const { p, r } = demo45('Shorts'),
    q = plan(p, r)
  const winner = q.snapshot[0],
    first = q.chapters.find((c) => c.rank === 5)!,
    s = first.scenes[0]
  s.script += winner.title
  expect(audit(q, p).some((i) => i.code === 'spoiler')).toBe(true)
  editScene(s, { script: '유지' })
  s.voice = 'voice'
  s.voiceKey = voiceKey(q, s)
  first.locked = true
  q.items.find((i) => i.id === first.item)!.title = '수정됨'
  expect(changed(q)).toBe(true)
  expect(impacted(q)).toContain('수정됨')
  expect(() => compile(p, q)).toThrow('stale')
  const next = plan(p, q, 'Selected', first.id)
  expect(next.warnings.some((i) => i.code === 'lock')).toBe(true)
  expect(next.chapters.find((c) => c.rank === 5)?.scenes[0].script).toBe('유지')
})
test('chapter, title, chart, summary, edit context, History, schema, frozen render snapshot', () => {
  const { p, r } = demo45('Full_Production'),
    q = plan(p, r)
  q.status = 'Approved'
  const out = compile(p, q),
    seq = active(out)
  expect(seq.ranking?.snapshot[0].rank).toBe(1)
  expect(encode(decode(encode(out)))).toBe(encode(out))
  expect(asDataset(q).items[0].name).toBe(q.snapshot[0].title)
  expect(editingContext(q, out).length).toBeGreaterThan(100)
  const h = record(startHistory(p), p, out, { type: 'batch', label: 'titleBatch' }, defaults)
  const back = navigate(h, out, 0)!
  expect(active(back.project).ranking).toBeUndefined()
  expect(navigate(back.history, p, 1)?.project).toBe(out)
  const input = snapshotForRender({
    project: out,
    output: { name: 'Test' },
    range: { start: 0, end: q.actual }
  })
  expect(Object.isFrozen(active(input.project).tracks)).toBe(true)
  const item = q.snapshot[0]
  expect(numberLabel({ ...q, format: '{n}{th}' }, item)).toBe('1st')
  expect(projectSchema.parse(p).sequences[0].ranking).toBeUndefined()
})
test('real duration checkpoint and compact recalc', () => {
  const { p, r } = demo45('Shorts'),
    q = plan(p, r)
  const c = q.chapters[1]
  q.status = 'Paused'
  q.checkpoint[c.id] = 'Ready'
  const restored = rankingSchema.parse(JSON.parse(JSON.stringify(q)))
  expect(restored.checkpoint[c.id]).toBe('Ready')
  restored.duration = 1
  schedule(restored, [])
  expect(restored.actual).toBeGreaterThan(30)
  expect(restored.warnings.some((w) => w.code === 'duration')).toBe(true)
})
test('Race 2000-25, entry, exit, ties and fixed colors', () => {
  const { p, r } = demo45('Race'),
    q = plan(p, r),
    s = q.chapters[0],
    d = graphic(analyze(p), q, s, s.scenes[0]).visualization!
  const race = prepareRace(d.data, { ...chart('Race'), ys: [1, 2] })
  expect(race.steps.length).toBe(26)
  expect(race.steps[4].visible.slice(0, 2).map((i) => i.rank)).toEqual([1, 1])
  expect(race.steps[0].visible.map((i) => i.id)).not.toEqual(race.steps.at(-1)!.visible.map((i) => i.id))
  expect(race.colors.size).toBe(30)
})

import { asset, createStudy, addSource } from '../../src/shared/research/model'
import { sheet } from '../../src/shared/research/documents'
import { researchData } from '../../src/shared/visualization/director'
test('approved study and edited numeric evidence stay linked', () => {
  const { p, r } = setup([1])
  const study = createStudy(p.id)
  const ref = asset.parse({
    key: crypto.randomUUID(),
    format: 'csv',
    hash: 'b'.repeat(64),
    name: 'Rank',
    at: Date.now()
  })
  const source = addSource(ref, { title: 'Rank' })
  study.sources.push(source)
  const grid = sheet('Ledger', [
    ['이름', '값'],
    ['자료 A', '78']
  ])
  study.datasets.push({ key: ref.key, table: 0, meta: grid.meta, edits: { '1:1': '92' }, approved: false })
  expect(() => researchData(study, ref.key, 0, grid)).toThrow('source')
  study.datasets[0].approved = true
  const next = plan(p, importData(r, researchData(study, ref.key, 0, grid)))
  expect(next.snapshot[0].source.id).toBe(source.id)
  expect(next.snapshot[0].breakdown[0].raw).toBe(92)
})
test('offline assets, absent speech, stale changes and empty video', () => {
  const { p, r } = demo45('Shorts'),
    q = plan(p, r)
  q.chapters[1].scenes[0].media = 'offline'
  q.auto = []
  expect(audit(q, p, ['offline']).map((w) => w.code)).toEqual(
    expect.arrayContaining(['empty', 'offline', 'voice'])
  )
  q.status = 'Approved'
  active(p).markers.push({ id: 'm', frame: 1, name: 'Source changed' })
  expect(() => compile(p, q)).toThrow('stale')
})
