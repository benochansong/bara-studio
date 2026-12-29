import { test, expect } from 'vitest'
import { readFileSync, writeFileSync, cpSync, mkdirSync, existsSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { decode, encode, rebase } from '../src/main/services/files'
import { active, contentLength, sequenceSettings, type Project } from '../src/shared/project'
import { outputKey } from '../src/shared/production/pipeline'
import { gate } from '../src/shared/oneclick/gate'
import { example } from './examplePipeline'
import { context, request } from '../src/shared/shorts/context'
import { build } from '../src/shared/shorts/compile'
import { find } from '../src/shared/shorts/select'
import { analyze } from '../src/shared/graphics/director'
import { makeData } from '../src/shared/visualization/values'
import { chart } from '../src/shared/visualization/model'
import { makeGraphic, approve, applyCharts } from '../src/shared/visualization/compiler'
const base = 'test-output/Phase50'
const cases = [
  ['A', 'Career_TOP10', 'BARA_CAREER_TOP10_QA', 'BARA_Career_TOP10_15min', 27000],
  ['B', 'Documentary', 'BARA_TECH_DOCUMENTARY_QA', 'BARA_Tech_Documentary_20min', 36000],
  ['C', 'Motivational', 'BARA_BALANCED_GROWTH_QA', 'BARA_Balanced_Growth_09m22s', 16860]
] as const
const read = (f: string) => decode(readFileSync(f, 'utf8'))
async function render(p: Project, id: string, name: string, n: number) {
  const dir = resolve(base, id),
    file = join(dir, id + '.barastudio'),
    s = active(p)
  const { width, height } = sequenceSettings(p)
  expect(contentLength(s)).toBe(n)
  for (const m of p.mediaAssets) expect(statSync(m.absolutePath).size).toBe(m.bytes)
  mkdirSync(dir, { recursive: true })
  if (!existsSync(file)) writeFileSync(file, encode(rebase(p, file)), { flag: 'wx' })
  const saved = read(file)
  expect(outputKey(saved)).toBe(outputKey(p))
  console.log(
    id,
    n,
    s.tracks.map((t) => [t.id, t.clips.length]),
    s.transitions?.length
  )
  await example(
    id,
    () => {},
    [[name, { width, height, fps: '30', speed: 'veryfast', crf: 18 }, n]],
    false,
    undefined,
    base
  )
}
for (const [key, source, id, name, n] of cases)
  test.runIf(process.env.BARA_CASE === key)(
    'production ' + key,
    async () => {
      const prev = 'OneClick_' + source,
        root = resolve('test-output/OneClick47', prev),
        file = join(root, '01_Project', prev + '.barastudio')
      const original = readFileSync(file, 'utf8'),
        p = decode(original)
      expect(outputKey(p)).toBe(p.ai!.production!.exported!.revision)
      expect(gate(p).blocked).toBe(false)
      const dest = resolve(base, id)
      mkdirSync(dest, { recursive: true })
      for (const x of [
        '03_Script',
        '04_Subtitles',
        '07_References',
        'YouTube_Chapters.txt',
        'YouTube_Title.txt',
        'YouTube_Sources.txt',
        'YouTube_Hashtags.txt',
        'YouTube_Description.txt'
      ]) {
        if (!existsSync(join(dest, x)))
          cpSync(join(root, x), join(dest, x), { recursive: true, errorOnExist: true, force: false })
      }
      const prod = p.ai!.production!
      delete prod.exported
      prod.state = 'Review'
      await render(p, id, name, n)
      expect(readFileSync(file, 'utf8')).toBe(original)
    },
    14400000
  )
test.runIf(process.env.BARA_CASE === 'DataFilm')(
  'documentary with editable measurement charts',
  async () => {
    const [, , source, name, n] = cases[1],
      id = 'TechData',
      dest = resolve(base, id),
      root = resolve(base, source)
    mkdirSync(dest, { recursive: true })
    const existing = join(dest, id + '.barastudio')
    if (existsSync(existing)) return render(read(existing), id, name, n)
    const p = read(join(root, source + '.barastudio')),
      s = active(p),
      ctx = analyze(p)
    const series = [
      [50, '로봇 손끝의 힘', '힘 (N)', [0, 1, 4, 7, 8, 8]],
      [82, '같은 신호에 대한 응답', '상대 크기', [0, 3, 8, 6, 5, 5]],
      [126, '모터 온도 변화', '온도 (°C)', [24, 28, 36, 39, 43, 45]]
    ] as const
    const plans = series.map(([i, title, unit, values]) => {
      const x = s.tracks.find((t) => t.id === 'V1')!.clips[i]
      const rows = values.map((v, j) => [j + 's', String(v)])
      const d = makeData(p.id, ['시간', unit], rows, title)
      Object.assign(d.sources[0], { publisher: 'BARA QA · 가상 센서 자료', status: 'Sample' })
      const c = chart('Line', title, [1])
      c.subtitle = '가상 센서 자료  /  ' + unit
      c.span = 60
      const doc = makeGraphic(ctx, d, [c], x.startFrame + 15, x.durationFrames - 30, true)
      Object.assign(doc.layers[0], { y: 0.43, h: 0.82 })
      return approve(doc)
    })
    const q = applyCharts(p, plans)
    const prod = q.ai!.production!,
      creator = prod.creator!
    creator.revision = outputKey(q)
    creator.reviewed = ''
    creator.request.approved = false
    expect(contentLength(active(q))).toBe(36000)
    for (const x of [
      '03_Script',
      '04_Subtitles',
      '07_References',
      'YouTube_Chapters.txt',
      'YouTube_Title.txt',
      'YouTube_Sources.txt',
      'YouTube_Hashtags.txt',
      'YouTube_Description.txt'
    ])
      if (!existsSync(join(dest, x)))
        cpSync(join(root, x), join(dest, x), { recursive: true, errorOnExist: true, force: false })
    writeFileSync(join(dest, 'Sensors.json'), JSON.stringify({ fictional: true, series }, null, 2))
    await render(q, id, name, n)
  },
  14400000
)
test.runIf(process.env.BARA_CASE === 'Shorts')(
  '12 derivative timelines',
  async () => {
    const id = cases[0][2],
      file = resolve(base, id, id + '.barastudio')
    const before = readFileSync(file, 'utf8'),
      p = decode(before),
      original = encode(p)
    const opt = {
      rights: true,
      sample: true,
      count: 10,
      caption: 4,
      style: 3,
      hook: 4,
      graphicY: 0.402,
      captionY: 0.702
    }
    for (const mode of ['Ranking', 'Top3', 'Top10'] as const) {
      const a = context(p, request(p, { ...opt, mode, duration: mode === 'Ranking' ? 45 : 60 }))
      const list = find(a)
      expect(list).toHaveLength(mode === 'Ranking' ? 10 : 1)
      for (let c of list) {
        const rank = c.segments[0].rank
        if (mode === 'Ranking' && rank === 1) {
          const one = context(p, request(p, { ...opt, mode: 'Winner', duration: 60 }))
          c = { ...find(one)[0], options: one.r.options }
        }
        const out =
          'Career_' +
          (mode === 'Ranking' ? 'Rank_' + String(rank).padStart(2, '0') : mode.toUpperCase()) +
          '_Shorts'
        const q = build(a, { ...c, status: 'Approved' }, out)
        expect(encode(p)).toBe(original)
        expect(active(q).shorts!.revision).toBe(outputKey(q))
        if (existsSync(resolve(base, out, 'Exports', out + '.mp4'))) continue
        await render(q, out, out, (c.options ?? a.r.options).duration * 30)
      }
    }
    expect(readFileSync(file, 'utf8')).toBe(before)
  },
  14400000
)
