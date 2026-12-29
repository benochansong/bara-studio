import { test, expect } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { strToU8, unzipSync, zipSync, strFromU8 } from 'fflate'
import { xlsx } from '../../src/main/services/sheet'
import { decode, encode } from '../../src/main/services/files'
import { analyze } from '../../src/shared/graphics/director'
import { drawGraphic } from '../../src/shared/graphics/render'
import { active, newProject } from '../../src/shared/project'
import {
  chart,
  kinds,
  dataset,
  type Kind,
  type Formula,
  type ChartDocument
} from '../../src/shared/visualization/model'
import {
  format,
  makeData,
  calculate,
  dateValue,
  numberValue,
  fillMissing,
  recalculate
} from '../../src/shared/visualization/values'
import { delimited, area, loadData } from '../../src/shared/visualization/import'
import { workbook } from '../../src/shared/visualization/workbook'
import { csv } from '../../src/shared/visualization/files'
import { parseGeo } from '../../src/shared/visualization/map'
import { prepareRace, raceFrame, ranking, order } from '../../src/shared/visualization/race'
import { templates, themes, preset } from '../../src/shared/visualization/catalog'
import { sample } from '../../src/shared/visualization/trend'
import { inspect } from '../../src/shared/visualization/validation'
import { extract, recommend, diff, sync } from '../../src/shared/visualization/director'
import { scale, progress, ticks } from '../../src/shared/visualization/plot'
import { makeGraphic, approve, applyCharts } from '../../src/shared/visualization/compiler'
import { raceData, salaries } from '../fixtures/data44'
const p = newProject('Data'),
  a = analyze(p),
  d = makeData(p.id, ['직업', '연봉'], salaries),
  c = chart('Horizontal', '연봉')
const load = (s: string, name = 'demo.csv', path = '') =>
  loadData({ name, path, bytes: strToU8(s), encoding: '', delimiter: '', property: 'name' }).sheets[0]
test('CSV, TSV, BOM, multiline quotes, invalid data and nested JSON', () => {
  expect(delimited('\ufeffx;y\r\n"one\n""two""";3\r\n')).toEqual([
    ['x', 'y'],
    ['one\n"two"', '3']
  ])
  expect(delimited('x\ty\n1\t2')[1][1]).toBe('2')
  expect(() => delimited('1,"2')).toThrow()
  expect(load('{"a":{"b":[{"one":1,"two":false}]}}', 'x.json', 'a.b').rows).toEqual([
    ['one', 'two'],
    ['1', 'false']
  ])
  expect(load('[["x","y"],[1,null]]', 'x.json').rows[1]).toEqual(['1', ''])
  expect(() => load('{"a":123}', 'x.json', '__proto__')).toThrow()
  expect(
    loadData({
      bytes: Uint8Array.of(0xc7, 0xd1, 0xb1, 0xdb, 44, 49),
      encoding: '',
      delimiter: '',
      name: 'a.csv',
      path: '',
      property: ''
    }).sheets[0].rows[0][0]
  ).toBe('한글')
  expect(csv(makeData(p.id, ['name'], [['=1+1'], ['+SUM(1)'], ['@cmd'], ['-12']]))).toContain('"\'=1+1"')
})
test('Excel inline text, cells, cached formulas, sheet selection, no macro', () => {
  const data = xlsx(
    JSON.stringify([
      ['x', 'y'],
      ['1', '2'],
      ['3', '4']
    ]),
    'Data'
  )
  const [sheet] = workbook(data)
  expect(sheet.name).toBe('Data')
  expect(area(sheet, 'B1:B3', true, false)).toEqual({ header: ['y'], rows: [['2'], ['4']] })
  const files = unzipSync(data),
    f = 'xl/worksheets/sheet1.xml'
  files[f] = strToU8(
    strFromU8(files[f]).replace(
      '</sheetData>',
      '<row r="4"><c r="A4"><f>1+2</f><v>3</v></c><c r="B4"><f>1+1</f></c></row></sheetData>'
    )
  )
  expect(workbook(zipSync(files))[0].rows[3]).toEqual(['3', '#NO_CACHE'])
  files['xl/vbaProject.bin'] = new Uint8Array(1)
  expect(() => workbook(zipSync(files))).toThrow()
  expect(() => workbook(Uint8Array.of(1, 2))).toThrow()
})
test('Parsing numbers, percent, date, invalid values', () => {
  expect(numberValue('₩3,000')).toBe(3000)
  expect(numberValue('-2.31%')).toBe(-2.31)
  expect(numberValue('2,3')).toBeUndefined()
  expect(numberValue('')).toBeUndefined()
  expect(dateValue('2024-02-29')).toBeDefined()
  expect(dateValue('2025-02-29')).toBeUndefined()
  expect(dateValue('2025-13-42')).toBeUndefined()
})
for (const [v, label] of [
  [10000, '1만 원'],
  [1000000, '100만 원'],
  [35000000, '3,500만 원'],
  [125000000, '1억 2,500만 원'],
  [1000000000000, '1조 원'],
  [-0.001, '0 원']
] as const)
  test('Korean ' + label, () => expect(format(v, { ...c, unit: '원' })).toBe(label))
test('Formats separate display and precision', () => {
  expect(format(1000000, c, false)).toBe('1M')
  expect(format(4.567, { ...c, digits: 2, round: 'Floor' })).toBe('4.56')
  expect(format(-0.0001, { ...c, digits: 2 })).toBe('0')
})
const calc = (op: Formula['op'], xs: (number | undefined)[] = [20, 30], period = 1) =>
  calculate(xs, { op, base: 0, field: 1, period }, [100, 100])
for (const [op, value] of Object.entries({
  Sum: 50,
  Average: 25,
  Median: 25,
  Min: 20,
  Max: 30,
  Count: 2,
  Difference: 10,
  Points: 10,
  Percentage: 30,
  Change: 50,
  Growth: 50,
  Cumulative: 50,
  Moving: 30,
  Rank: 1,
  Share: 60,
  Ratio: 0.3,
  Index: 150,
  CAGR: 50
}))
  test('Math • ' + op, () => expect(calc(op as Formula['op'])[1]).toBeCloseTo(value))
test('Boundary cases and recompute', () => {
  expect(calc('Change', [0, 1])[1]).toBeUndefined()
  expect(calc('CAGR', [-1, 1])[1]).toBeUndefined()
  expect(calc('CAGR', [100, 121], 2)[1]).toBeCloseTo(10)
  expect(calc('Rank', [3, 2, 2, 1])).toEqual([1, 2, 2, 4])
  expect(calc('Moving', [1, 2, undefined, 4, 6], 2)).toEqual([undefined, 1.5, undefined, undefined, 5])
  const x = makeData(
    p.id,
    ['id', 'v'],
    [
      ['a', '2'],
      ['b', ''],
      ['c', '6']
    ]
  )
  fillMissing(x, 1, 'Linear')
  expect(x.rows[1][1]).toBe('4')
  expect(x.original[1][1]).toBe('')
  x.columns.push({ ...x.columns[1], formula: { op: 'Difference', base: 0, field: 1, period: 1 } })
  expect(recalculate(x).rows[1][2]).toBe('2')
})
test('Plot geometry, downsample extrema and gaps', () => {
  expect(scale(-5, -10, 10)).toBe(0.25)
  expect(ticks(0, 100, 5)).toEqual([0, 25, 50, 75, 100])
  expect(sample([1, 98, 3, -4, undefined, 0], 1)).toEqual([0, 1, 3, 4, 5])
})
for (const fps of [24000 / 1001, 30000 / 1001, 60000 / 1001])
  test('Frame absolute ' + fps, () => {
    const n = Math.round(fps * 3)
    expect(progress(c, n - 1, n)).toBe(1)
    expect(progress(c, 0, 1)).toBe(1)
    expect(progress({ ...c, delay: 5 }, 0, n)).toBe(0)
  })
test('Rank, tie, order stability and seeking all 26 dates', () => {
  const d = makeData(p.id, ['year', 'name', 'v'], raceData),
    c = chart('Race', '', [1, 2]),
    q = prepareRace(d, c)
  for (let i = 25; i >= 0; i--) {
    const r = ranking(d, c, i),
      items = raceFrame(q, c, i / 25).items
    expect(items.map((v) => v.id)).toEqual(r.items.slice(0, 10).map((v) => v.id))
    expect(items.map((v) => v.value)).toEqual(r.items.slice(0, 10).map((v) => v.value))
    expect(raceFrame(q, c, (i + 0.1) / 25)).toEqual(raceFrame(q, c, (i + 0.1) / 25))
  }
  const values = new Map([
    ['B', 20],
    ['A', 20],
    ['C', 10]
  ])
  expect(order(values, c).map((v) => v.rank)).toEqual([1, 1, 3])
  expect(order(values, { ...c, ties: 'Dense' }).map((v) => v.rank)).toEqual([1, 1, 2])
  expect(order(values, { ...c, direction: 'Ascending' })[0].id).toBe('C')
})

import { portion } from '../../src/renderer/src/timeline/ranges'
import { snapshotForRender } from '../../src/shared/render'
import { options } from '../../src/shared/engine'
import { plan } from '../../src/main/render/plan'
import { reflow } from '../../src/shared/graphics/layout'
function fixture(k: Kind) {
  const tab = makeData(
    p.id,
    ['x', 'open', 'high', 'low', 'close', 'volume'],
    [
      ['2020', '2', '6', '1', '3', '100'],
      ['2021', '3', '5', '2', '4', '200'],
      ['2022', '3', '7', '1', '5', '230']
    ]
  )
  const ch = chart(
    k,
    k,
    ['Candle', 'OHLC'].includes(k)
      ? [1, 2, 3, 4, 5]
      : ['Bar', 'Horizontal', 'Donut', 'Pie', 'Counter'].includes(k)
        ? [1]
        : [1, 2]
  )
  if (k === 'Map')
    ch.geo = parseGeo(
      {
        type: 'FeatureCollection',
        features: tab.rows.map((r, i) => ({
          properties: { name: r[0] },
          geometry: { type: 'Point', coordinates: [i, i] }
        }))
      },
      'name'
    )
  return { tab, ch }
}
function draw(tab: typeof d, ch: ChartDocument, n = 50, w = 480, h = 270) {
  const doc = makeGraphic(a, tab, [ch], 0, 90, true, themes[0])
  const canvas = createCanvas(w, h)
  drawGraphic(
    canvas.getContext('2d') as unknown as CanvasRenderingContext2D,
    doc,
    n,
    { width: w, height: h },
    n,
    new Map()
  )
  return canvas.toBuffer('image/png')
}
for (const k of kinds)
  test('Chart render • ' + k, () => {
    const { tab, ch } = fixture(k)
    expect(inspect(tab, ch).filter((i) => i.level === 'Error')).toEqual([])
    expect(draw(tab, ch).length).toBeGreaterThan(1000)
    expect(draw(tab, ch, 89, 270, 480).length).toBeGreaterThan(1000)
  })
for (const [i, t] of templates.entries())
  test(t.id + ' • ' + t.en, () => {
    const { tab, ch } = fixture('Map')
    const charts = preset(i, tab, true, ch, 180)
    const doc = makeGraphic(a, tab, charts, 0, 180, true, themes[i % themes.length])
    expect(approve(doc).document.layers).toHaveLength(t.kinds.length)
    const canvas = createCanvas(400, 225)
    drawGraphic(
      canvas.getContext('2d') as unknown as CanvasRenderingContext2D,
      doc,
      89,
      canvas,
      89,
      new Map()
    )
    expect(canvas.toBuffer('image/png').length).toBeGreaterThan(1000)
  })
test('Video, split, snapshots, stale protection, reframe', () => {
  const doc = makeGraphic(a, d, [c], 0, 150, true)
  const next = applyCharts(p, [approve(doc)])
  const reopened = decode(encode(next))
  const item = plan(
    snapshotForRender({
      project: reopened,
      range: { start: 0, end: 150 },
      output: options.parse({ name: 'Chart' })
    })
  ).video.find((i) => i.clip.type === 'text')!
  const part = portion(next, item.clip, 30, 100, true)
  expect(part.type === 'text' && part.text.motionGraphic?.offset).toBe(30)
  expect(active(next).tracks.find((t) => t.id === 'V3')?.clips).toHaveLength(1)
  expect(() => applyCharts(next, [approve(doc)])).toThrow('stale')
  expect(reflow(doc, { width: 1080, height: 1920 }).visualization!.data).toEqual(d)
  expect(dataset.safeParse(d).success).toBe(true)
  const copy = structuredClone(d)
  copy.rows[1][1] = '300'
  expect(diff(d, copy).cells).toBe(1)
  expect(d.rows).toEqual(salaries)
})
test('Validation and source integrity', () => {
  const issue = (xs: string[], k: Kind = 'Pie') =>
    inspect(
      makeData(
        p.id,
        ['name', 'amount'],
        xs.map((v, i) => [String(i), v])
      ),
      chart(k)
    ).map((x) => x.code)
  expect(issue(['0', '0'])).toContain('total')
  expect(issue(['-1', '3'])).toContain('negative')
  expect(issue(['', '2'])).toContain('missing')
  expect(issue([])).toContain('fields')
  expect(issue(['20%', '50%'])).toContain('normalize')
  expect(issue(['10', ''], 'Line')).toContain('gap')
  expect(issue(['1e500'])).toContain('number')
  const { tab, ch } = fixture('Candle')
  tab.rows[1][0] = tab.rows[0][0]
  tab.rows[1][5] = '-1'
  tab.rows[2][3] = '80'
  const codes = inspect(tab, ch).map((i) => i.code)
  expect(codes).toContain('date')
  expect(codes).toContain('finance')
  tab.columns[2].unit = 'EUR'
  tab.columns[1].unit = 'USD'
  expect(inspect(tab, ch).map((i) => i.code)).toContain('units')
})
test('Korean values, recommendation, no fabricated timing', () => {
  const nums = extract('직업 A의 연봉은 3,500만 원이며 20% 증가했습니다.')
  expect(nums.map((x) => x.value)).toEqual([35000000, 20])
  expect(nums[0].spoken.replaceAll(' ', '')).toBe('삼천오백만')
  expect(recommend(d, '연봉').kinds).toContain('Horizontal')
  expect(sync(a, 0, 99, 'Number', '3,500만 원', c).estimated).toBe(true)
})
test('4K, long Korean labels and reverse seek', () => {
  const tab = structuredClone(d)
  tab.rows[1][0] = '한글'.repeat(50)
  const before = draw(tab, c, 37)
  expect(draw(tab, c, 89, 3840, 2160).length).toBeGreaterThan(5000)
  expect(draw(tab, c, 37).equals(before)).toBe(true)
})

import { addSource, asset, createStudy } from '../../src/shared/research/model'
import { sheet } from '../../src/shared/research/documents'
import { researchData } from '../../src/shared/visualization/director'
test('Research table retains approved edits and provenance', () => {
  const s = createStudy(p.id),
    f = asset.parse({
      key: crypto.randomUUID(),
      format: 'csv',
      hash: 'a'.repeat(64),
      name: 'Test',
      at: Date.now()
    }),
    src = addSource(f, { title: 'Test' })
  s.sources.push(src)
  const table = sheet('Table', [
    ['항목', '수치'],
    ['가', '11']
  ])
  s.datasets.push({ key: f.key, table: 0, meta: table.meta, edits: { '1:1': '24' }, approved: false })
  expect(() => researchData(s, f.key, 0, table)).toThrow('source')
  s.datasets[0].approved = true
  const data = researchData(s, f.key, 0, table)
  expect(data.rows[0][1]).toBe('24')
  expect(data.sources[0].id).toBe(src.id)
  expect(data.sources[0].status).toBe('User')
})
test('Block silent snapshot replacement and mixed currencies', () => {
  const doc = makeGraphic(a, d, [c], 0, 150, true),
    out = applyCharts(p, [approve(doc)])
  const clip = active(out).tracks.flatMap((t) => t.clips)[0],
    copy = structuredClone(doc)
  copy.sourceRevision = analyze(out).revision
  copy.visualization!.data.rows[0][1] = '12'
  expect(() => applyCharts(out, [approve(copy, clip.id)])).toThrow('stale')
  copy.visualization!.data.revision++
  expect(applyCharts(out, [approve(copy, clip.id)]).id).toBe(p.id)
  const foreign = makeData(
    p.id,
    ['항목', '가격'],
    [
      ['a', '20 USD'],
      ['b', '50 EUR']
    ]
  )
  expect(inspect(foreign, c).map((v) => v.code)).toContain('units')
  expect(numberValue('3,500만 원')).toBe(35000000)
})
test('Frame progress across a split, source and sample warning', () => {
  const sample = structuredClone(d)
  sample.sources[0].status = 'Sample'
  const doc = makeGraphic(a, sample, [c], 0, 150, true)
  const project = applyCharts(p, [approve(doc)])
  const output = plan(
    snapshotForRender({ project, range: { start: 0, end: 150 }, output: options.parse({ name: 'Sample' }) })
  )
  expect(output.warnings.some((w) => w.startsWith('sampleData|'))).toBe(true)
  const clip = active(project).tracks.flatMap((t) => t.clips)[0]
  const part = portion(project, clip, 45, 120, true)
  if (part.type !== 'text') throw Error()
  const q = part.text.motionGraphic!
  expect(progress(c, 15 + q.offset, q.originalDuration!)).toBe(progress(c, 60, 150))
})

import { p as raw, cmd, src } from './historyFixture'
import { cue } from '../../src/shared/subtitles/model'
import { analyzeCharts, type Proposal } from '../../src/shared/visualization/director'
test('Numeric narration, review checkpoint, cancellation and partial retry', async () => {
  const p = structuredClone(raw)
  Object.assign(p.mediaAssets[1].metadata, { width: 1920, height: 1080 })
  const ctx = analyze(cmd(p, { type: 'place', input: { ...src(1, 0), seconds: 5 } }))
  const x = ctx.x.rows[0]
  x.cues = [
    {
      c: cue.parse({
        id: 'cue',
        trackId: 'x',
        text: '연봉 삼천오백만 원',
        startFrame: 0,
        endFrame: 120,
        timingSource: 'Manual',
        sourceType: 'Manual',
        wordTimings: [
          {
            id: 'w',
            text: '삼천오백만',
            startTime: 1,
            endTime: 2,
            characterStart: 3,
            characterEnd: 8,
            timingSource: 'Manual'
          }
        ]
      }),
      t: {} as (typeof x.cues)[number]['t']
    }
  ]
  const at = sync(ctx, 0, 120, 'Number', '3,500만 원', c)
  expect(at.delay).toBe(Math.round(ctx.fps))
  expect(at.estimated).toBe(false)
  const r = ctx.rows[0],
    cache = new Map<string, Proposal | null>(),
    stop = new AbortController()
  stop.abort()
  r.script = ''
  ctx.p.scriptScenes = [{ id: 'numeric', script: '직업 A의 연봉은 3,500만 원입니다.', durationFrames: 150 }]
  await analyzeCharts(ctx, d, stop.signal, cache, () => {})
  expect(cache.size).toBe(0)
  await analyzeCharts(ctx, d, new AbortController().signal, cache, () => {})
  expect(cache.get(r.c.id)?.matched).toBe(true)
  r.script = '직업 A의 연봉은 8,500만 원입니다.'
  await analyzeCharts(ctx, d, new AbortController().signal, cache, () => {}, r.c.id)
  expect(cache.get(r.c.id)?.matched).toBe(false)
})
