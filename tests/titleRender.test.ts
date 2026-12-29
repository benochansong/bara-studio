import { test, expect } from 'vitest'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createCanvas } from '@napi-rs/canvas'
import { example } from './examplePipeline'
import { active, type Project, contentLength } from '../src/shared/project'
import { template, brands, catalog } from '../src/shared/titles/templates'
import { createTitlePlan, applyTitlePlan, titleClip } from '../src/shared/titles/plan'
import { action } from '../src/shared/titles/motion'
import { TitleRenderer } from '../src/shared/titles/renderer'
import { layout } from '../src/shared/titles/layout'
import { type Face, baseCounter, baseStroke, baseShade } from '../src/shared/titles/model'
import { place, cuts } from '../src/shared/transitions/timing'
import { standard } from '../src/shared/transitions/registry'
import { preset } from '../src/shared/camera/presets'
import { empty } from '../src/shared/animation/model'
import { upsert } from '../src/shared/animation/commands'
const dest = 'verification/titles/'
const make = (w: number, h: number) => createCanvas(w, h) as unknown as HTMLCanvasElement
const demo = 'BARA_TITLE_DESIGN_DEMO',
  show = 'BARA_TITLE_SHOWCASE',
  ranking = 'BARA_RANKING_DEMO',
  stress = 'BARA_TEXT_STRESS_TEST'
const words = [
  'BARA STUDIO',
  '대한민국 기술직 TOP 10',
  '평균 연봉',
  '1억 2,500만 원',
  '10위',
  '특수 용접사',
  '산업 기술 정보',
  '성장률',
  '핵심 기술',
  'TOP 3',
  '1위 발표',
  'BARA STUDIO'
]
function sample(i: number) {
  const t = template([51, 11, 61, 53, 38, 42, 1, 64, 17, 55, 35, 80][i], words[i]),
    d = t.design
  if (i === 1) {
    d.runs = [{ start: 9, end: 15, style: { color: '#ffd969', weight: 900 } }]
    d.strokes = [baseStroke, { ...baseStroke, width: 2, color: '#162433' }]
  }
  if (i === 2) d.counter = { ...baseCounter, to: '100000000', format: 'won' }
  if (i === 4) {
    d.graphic.rank = 10
    d.graphic.subtitle = 'TEST   /   RANKING'
  }
  if (i === 5) {
    d.graphic.subtitle = '산업 기술    /    10위'
    d.graphic.description = '시연용 가상 직업 소개'
  }
  if (i === 6) {
    d.entrance = action(11)
    d.entrance.duration = 85
    d.tracking = 6
    d.graphic.accent = '#6aeed4'
  }
  if (i === 7) d.counter = { ...baseCounter, mode: 'progress', places: 1, to: '25.5' }
  if (i === 8) {
    d.emphasis = action(38)
    d.emphasis.duration = 82
    d.graphic.accent = '#173265'
    d.back.kind = 'underline'
  }
  if (i === 9) {
    d.depth.rx = -9
    d.depth.ry = -16
    d.depth.depth = 25
    d.depth.rz = -6
    t.size = 222
  }
  if (i === 10) {
    d.entrance = action(30)
    d.graphic.rank = 1
    d.graphic.subtitle = 'FINAL   /   RANKING'
  }
  if (i === 11) {
    d.fill.mode = 'multi'
    d.fill.stops.push({ color: '#67ffdc', at: 0.55, alpha: 1 })
    d.shadows = [baseShade, { ...baseShade, kind: 'glow', color: '#2a70bd', blur: 21 }]
  }
  return t
}
function label(p: Project, len: number) {
  const f = template(1, '디자인 테스트용 가상 데이터   /   FICTIONAL DATA')
  f.size = 26
  const d = f.design
  delete d.entrance
  delete d.emphasis
  delete d.exit
  d.box = { ...d.box, x: 0.68, y: 0.13, w: 0.45, pad: 4 }
  d.align = 'right'
  f.color = '#d9e9fb'
  active(p)
    .tracks.find((t) => t.id === 'V5')!
    .clips.push(titleClip(f, 'V5', 0, len))
}
function showFace(i: number) {
  const f = template(i + 1),
    d = f.design
  d.entrance = action((i % 40) + 1)
  d.entrance.duration = 12
  d.exit!.duration = 5
  d.emphasis!.duration = 8
  if (d.counter) {
    d.counter.duration = 18
    d.counter.to = String((i + 1) * 10)
  }
  if (d.graphic.kind === 'lower') d.graphic.description = 'BARA   /   디자인 예시'
  if (d.graphic.kind === 'ranking' && !d.graphic.rank) d.graphic.rank = 10
  if (i === 65) {
    d.graphic.kind = 'callout'
    d.box.w = 0.45
    d.box.x = 0.33
    d.graphic.tx = 0.79
    d.graphic.ty = 0.29
  }
  return f
}
test('Title contact sheets before encoding', () => {
  mkdirSync(dest, { recursive: true })
  for (const [name, width, height, columns, count, select] of [
    ['design', 1920, 1080, 3, 12, sample],
    ['templates', 1280, 720, 5, 80, showFace],
    ['portrait', 720, 1280, 10, 80, showFace]
  ] as const) {
    const cells = createCanvas((width / 4) * columns, (height / 4) * Math.ceil(count / columns)),
      surface = createCanvas(width, height)
    const ctx = surface.getContext('2d'),
      renderer = new TitleRenderer(make),
      report = []
    for (let i = 0; i < count; i++) {
      const f = select(i)
      ctx.fillStyle = '#153453'
      ctx.fillRect(0, 0, width, height)
      const c = titleClip(f, 'V4', 0, count === 12 ? 150 : 30)
      renderer.draw(
        ctx as unknown as CanvasRenderingContext2D,
        c,
        { width, height },
        count === 12 ? 104 : 18,
        30,
        new Map()
      )
      const l = layout(ctx as unknown as CanvasRenderingContext2D, f, { width, height })
      report.push([i + 1, l.overflow, l.size, l.lines])
      cells
        .getContext('2d')
        .drawImage(
          surface,
          ((i % columns) * width) / 4,
          (Math.floor(i / columns) * height) / 4,
          width / 4,
          height / 4
        )
    }
    writeFileSync(dest + name + '.png', cells.toBuffer('image/png'))
    writeFileSync(dest + name + '.json', JSON.stringify(report))
    console.log(
      name,
      'overflow',
      report.filter((r) => r[1])
    )
  }
}, 90000)
function camera(p: Project) {
  const list = active(p).tracks.find((t) => t.id === 'V1')!.clips
  list.forEach((c, i) => {
    c.camera = preset(i % 3, c.durationFrames, p.settings, 30, 'lens' + i)
  })
  const points = cuts(active(p)).filter((c) => c.track.id === 'V1')
  active(p).transitions = points.map((c, i) => place(p, c, standard([1, 20, 31, 8][i % 4], 30)))
  return list
}
test(
  'Title studio 1800 frames',
  () =>
    example(
      demo,
      (put) => {
        for (let i = 0; i < 12; i++) put('Study' + (i % 4), 'V1', i * 5, 5)
        put('Music', 'A2', 0, 60)
        for (let i = 0; i < 7; i++) put('Narration Test', 'A1', i * 9, Math.min(9, 60 - i * 9))
      },
      [
        [demo, { quality: 'cq', crf: 18 }, 1800],
        [demo + '_720', { width: 1280, height: 720, fps: '24' }, 330, [], 300],
        [demo + '_QHD', { width: 2560, height: 1440, fps: '25' }, 600, [], 570],
        [demo + '_4K', { width: 3840, height: 2160, fps: '60' }, 1485, [], 1455],
        [demo + '_Vertical', { width: 1080, height: 1920, fps: '50' }, 1050, [], 1020],
        [demo + '_Square', { width: 1080, height: 1080, fps: '30000/1001' }, 1515, [], 1485]
      ],
      false,
      (p) => {
        p.name = demo
        camera(p)
        label(p, 1800)
        const clips = active(p).tracks.find((t) => t.id === 'V4')!.clips
        for (let i = 0; i < 12; i++) clips.push(titleClip(sample(i), 'V4', 150 * i, 150))
        clips[0].animation = empty()
        upsert(clips[0].animation, 'y', 0, 32)
        upsert(clips[0].animation, 'y', 149, -14)
        return p
      }
    ),
  1000000
)
for (const portrait of [false, true]) {
  const id = show + (portrait ? '_VERTICAL' : '')
  test(
    id,
    () =>
      example(
        id,
        () => {},
        [[id, { width: portrait ? 720 : 1280, height: portrait ? 1280 : 720 }, 2400]],
        false,
        (p) => {
          p.name = id
          p.settings.width = portrait ? 720 : 1280
          p.settings.height = portrait ? 1280 : 720
          p.settings.background = '#153453'
          const clips = active(p).tracks.find((t) => t.id === 'V4')!.clips
          catalog.forEach((_, i) => clips.push(titleClip(showFace(i), 'V4', i * 30, 30)))
          label(p, 2400)
          return p
        }
      ),
    1200000
  )
}
test(
  'Title ranking via automatic plan and camera',
  () =>
    example(
      ranking,
      (put) => {
        for (let i = 0; i < 10; i++) put('Study' + (i % 4), 'V1', i * 3, 3)
      },
      [[ranking, {}, 900]],
      false,
      (p) => {
        p.name = ranking
        camera(p)
        label(p, 900)
        const values = [
          '특수 용접사',
          '공정 설계자',
          '정밀 가공사',
          '설비 기술자',
          '소재 분석가',
          '자동화 기사',
          '검사 엔지니어',
          '에너지 연구원',
          '로봇 기술자',
          '시스템 설계자'
        ]
        const data = values.map((title, i) => ({
          title,
          rank: 10 - i,
          value: String(85000000 + 2000000 * i),
          unit: '원',
          description: '시연용 가상 직업 · 순위와 금액은 예시입니다'
        }))
        p.kits = { brands, colors: [], saved: [], defaultId: brands[1].id }
        const plan = createTitlePlan(p, 0, data, {
          kind: 'ranking',
          template: 39,
          brand: brands[1],
          duration: 90,
          start: 0,
          linked: true,
          follow: true
        })
        expect(plan.generatedTitles).toHaveLength(10)
        return applyTitlePlan(p, 0, plan)
      }
    ),
  1200000
)
test(
  'Title stress 500 clips',
  () =>
    example(
      stress,
      () => {},
      [[stress, { width: 1280, height: 720 }, 15000]],
      false,
      (p) => {
        p.name = stress
        p.settings.width = 1280
        p.settings.height = 720
        const titles = active(p).tracks.find((t) => t.id === 'V4')!.clips
        for (let i = 0; i < 500; i++) {
          const f: Face = template(1, '한글 타이틀  /  BARA  ' + String(i + 1).padStart(3, '0'))
          const d = f.design
          d.runs = [{ start: 0, end: 2, style: { color: '#65dfef', weight: 800 } }]
          d.entrance = action([12, 17, 13, 3][i % 4])
          d.entrance.duration = 9
          d.emphasis = action(25)
          d.emphasis.duration = 14
          d.exit!.duration = 7
          titles.push(titleClip(f, 'V4', i * 30, 30))
        }
        expect(contentLength(active(p))).toBe(15000)
        return p
      }
    ),
  1800000
)
