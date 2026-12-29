import { test, expect } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { p as raw, cmd, src } from './historyFixture'
import { active, projectSchema } from '../../src/shared/project'
import { analyze, bind, seed, suggest, timing, batch, defaults } from '../../src/shared/graphics/director'
import { compileGraphics } from '../../src/shared/director/compiler'
import {
  documentSchema,
  element,
  fx,
  shapes,
  formatValue,
  uid,
  type MotionGraphicPlan,
  type GraphicAnimation
} from '../../src/shared/graphics/model'
import { compose, library, brands, applyBrand } from '../../src/shared/graphics/catalog'
import { paths } from '../../src/shared/graphics/vector'
import { drawGraphic, connector } from '../../src/shared/graphics/render'
import { parts, fit, fitPanel } from '../../src/shared/graphics/typography'
import { evaluate, flatten, channelValue, pathAt, phases } from '../../src/shared/graphics/animation'
import { reflow, check } from '../../src/shared/graphics/layout'
import { locate } from '../../src/shared/graphics/tracking'
import { decode, encode } from '../../src/main/services/files'
import { extractPaths } from '../../src/main/services/graphicSvg'
import { portion } from '../../src/renderer/src/timeline/ranges'
import { cloneSequence } from '../../src/renderer/src/timeline/commands'
import { snapshotForRender } from '../../src/shared/render'
import { options } from '../../src/shared/engine'
import { plan } from '../../src/main/render/plan'
import { analyzeSequence } from '../../src/shared/cinematic/analyze'
import { generate } from '../../src/shared/cinematic/planner'
import { base, region } from '../../src/shared/cinematic/schema'
import { applyPlans } from '../../src/shared/cinematic/compiler'
import { cue as cueSchema } from '../../src/shared/subtitles/model'
const p = structuredClone(raw)
Object.assign(p.mediaAssets[1].metadata, { width: 1920, height: 1080 })
const project = cmd(p, { type: 'place', input: { ...src(1, 0), seconds: 5 } })
const a = analyze(project),
  r = a.rows[0],
  b = brands[0],
  make = (i = 1) => compose(seed(a, r), 'g' + i, b, '한글 ABC 25%', '설명 문장'),
  d = make(),
  v = d.layers[0]
const approved = (i = 1): MotionGraphicPlan => ({
  status: 'Approved',
  document: make(i),
  confidence: 1,
  source: 'Manual',
  reason: 'test',
  warnings: []
})
const canvas = createCanvas(480, 270),
  ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D
function render(doc = make(), n = 40) {
  ctx.clearRect(0, 0, 480, 270)
  ctx.save()
  ctx.scale(480 / doc.width, 270 / doc.height)
  drawGraphic(ctx, doc, n, doc, n, new Map([['__plate', canvas as unknown as CanvasImageSource]]))
  ctx.restore()
  return canvas.toBuffer('image/png')
}
test('one hundred core templates and editable variants have editable, distinct structural or animation signatures', () => {
  expect(library).toHaveLength(132)
  const signatures = new Set<string>()
  for (const [i, t] of library.entries()) {
    expect(t.ko).toBeTruthy()
    const doc = documentSchema.parse(make(i + 1))
    expect(doc.layers.length).toBeGreaterThan(0)
    signatures.add(
      JSON.stringify(
        doc.layers.map((l) => [
          l.type,
          l.shape,
          l.effect,
          l.x,
          l.y,
          l.w,
          l.h,
          l.icon,
          l.align,
          l.strokeWidth,
          l.fontSize,
          l.delay,
          l.mask,
          l.progress,
          l.dash,
          l.points,
          l.repeat,
          l.outline,
          l.weight,
          l.radius,
          l.role,
          doc.route
        ])
      )
    )
    render(doc)
  }
  expect(signatures.size).toBe(library.length)
})
test.each(shapes)('Vector geometry %s', (shape) => {
  const list = paths(
    {
      ...v,
      shape,
      points: [
        { x: 0, y: 1 },
        { x: 1, y: 0 }
      ]
    },
    440,
    120,
    20
  )
  expect(list.flat().length).toBeGreaterThan(1)
  expect(list.flat().every((k) => Number.isFinite(k.x + k.y))).toBe(true)
})
test.each(fx)('Animation %s', (effect) => {
  const doc = make(32)
  doc.layers = doc.layers.map((l) => ({ ...l, effect }))
  expect(render(doc, 10).length).toBeGreaterThan(0)
  const value = evaluate(doc, doc.layers[0], 13)!.v
  expect(Number.isFinite(value.x + value.y + value.opacity + value.scale)).toBe(true)
})
test('grapheme segmentation and wrapped Korean remain intact', () => {
  expect(parts('가👨‍👩‍👦🇰🇷', 'Grapheme')).toHaveLength(3)
  const x = fit(ctx, { ...v, text: '문장 하나\n한글 AB 100원' }, 164, 200, 1)
  expect(x.lines.join('')).toBe('문장 하나한글 AB 100원')
  expect(x.lines.length).toBeGreaterThanOrEqual(2)
})
test('parent cycle, duplicate ID, unknown execution fields and invalid clock are rejected', () => {
  const g = element(b, 'group')
  expect(documentSchema.safeParse({ ...d, layers: [{ ...g, parent: g.id }] }).success).toBe(false)
  expect(documentSchema.safeParse({ ...d, layers: [g, g] }).success).toBe(false)
  expect(documentSchema.safeParse({ ...d, endFrame: d.startFrame }).success).toBe(false)
  expect(documentSchema.safeParse({ ...d, script: 'noop' }).success).toBe(false)
  expect(documentSchema.safeParse({ ...d, startFrame: 1.5 }).success).toBe(false)
})
test('group affects child projection and visibility', () => {
  const doc = make(),
    group = element(b, 'group', { x: 0.55 })
  doc.layers = [group, { ...v, parent: group.id }]
  const one = render(doc)
  group.visible = false
  expect(render(doc)).not.toEqual(one)
})
test('Bezier handles, partial paths, route options and short IN/HOLD/OUT', () => {
  const pts = flatten([
    { x: 0, y: 0, out: { x: 0.5, y: 1 } },
    { x: 1, y: 0, in: { x: 0.5, y: 1 } }
  ])
  expect(pathAt(pts, 0.5).y).toBeCloseTo(0.75)
  expect(connector(pts[0], pts[1], 'Elbow')).toHaveLength(3)
  expect(connector(pts[0], pts[1], 'Curve').length).toBeGreaterThan(5)
  expect(phases({ ...d, endFrame: 2 }, 0, 100).hold).toBeGreaterThanOrEqual(0)
  expect(evaluate(d, { ...v, end: 4 }, 4)).toBeUndefined()
})
test('numeric and color channel interpolation and reverse', () => {
  const ch: GraphicAnimation = {
    id: uid(),
    property: 'x',
    keys: [0, 10].map((frame) => ({ id: uid(), frame, value: frame, mode: 'linear' })),
    enabled: true,
    reverse: false,
    loop: false,
    delay: 0,
    stretch: 1
  }
  expect(channelValue(ch, 4)).toBe(4)
  expect(channelValue({ ...ch, reverse: true }, 4)).toBe(6)
  expect(channelValue({ ...ch, loop: true }, 14)).toBe(4)
  expect(
    channelValue(
      { ...ch, property: 'fill', keys: ch.keys.map((k, i) => ({ ...k, value: i ? 0xffffff : 0 })) },
      5
    )
  ).toBe(0x808080)
})
test('SVG numeric reconstruction does not retain scripts, events, other documents or references', () => {
  const list = extractPaths(
    '<svg viewBox="0 0 100 100"><script>alert(0)</script><image href="https://example.invalid"/><path onclick="bad()" d="M0 0 L100 100" fill="url(#x)" /></svg>'
  )
  expect(list).toHaveLength(1)
  expect(list[0].points[1].x).toBe(1)
  expect(JSON.stringify(list)).not.toMatch(/script|url|onclick|http/)
  expect(() => extractPaths('<svg><use href="x"/></svg>')).toThrow()
})
test('brand overrides and panel sizing respond to content', () => {
  const doc = make()
  doc.layers[0].locked = true
  const title = doc.layers.find((l) => l.role === 'title')!
  title.overrides = ['fill']
  title.fill = '#335577'
  const next = applyBrand(doc, brands[7])
  expect(next.layers[0]).toEqual(doc.layers[0])
  expect(next.layers.find((l) => l.id === title.id)?.fill).toBe('#335577')
  expect(compose(seed(a, r), 'g1', b, '라'.repeat(24)).layers[0].w).toBeGreaterThan(
    compose(seed(a, r), 'g1', b, '라').layers[0].w
  )
})
test('lower thirds expand to a longer title, preserving manually positioned elements', () => {
  const doc = make(1),
    target = doc.layers.find((l) => l.role === 'title')!
  target.text = 'A'
  const short = fitPanel(ctx, doc)
  target.text = '산업 기술의 미래와 변화하는 직업의 세계'
  expect(fitPanel(ctx, doc).layers[0].w).toBeGreaterThan(short.layers[0].w)
  target.locked = true
  expect(fitPanel(ctx, doc)).toBe(doc)
})
test('responsive reflow and safe area collision', () => {
  const portrait = reflow(d, { width: 1080, height: 1920 })
  expect(portrait.layers[0].x).toBe(0.5)
  expect(check(a, r, { ...d, layers: [{ ...v, x: -1 }] })).toContain('safe')
})
test('approved graphics become real timeline and RenderPlan items with persistence', () => {
  const next = compileGraphics(project, [approved()])
  const reopened = decode(encode(next))
  const item = plan(
    snapshotForRender({
      project: reopened,
      range: { start: 0, end: 150 },
      output: options.parse({ name: 'Broadcast' })
    })
  ).video.find((i) => i.clip.type === 'text')!
  expect(item.follow?.clip.id).toBe(r.c.id)
  expect(item.clip.type === 'text' && item.clip.text.motionGraphic?.layers.length).toBe(d.layers.length)
  const part = portion(next, item.clip, 30, 100, true)
  expect(part.type === 'text' && part.text.motionGraphic?.offset).toBe(30)
  expect(projectSchema.safeParse(reopened).success).toBe(true)
  const copy = cloneSequence(active(next))
  expect(
    copy.tracks
      .flatMap((t) => t.clips)
      .some((c) => c.type === 'text' && c.text.motionGraphic?.sequenceId === copy.id)
  ).toBe(true)
})
test('stale plan, missing image, invalid links and mixed approval cannot partially apply', () => {
  const q = approved(),
    original = encode(project)
  expect(() => compileGraphics(project, [q, { ...approved(), status: 'Pending' }])).toThrow()
  expect(() =>
    compileGraphics({ ...project, scriptScenes: [{ id: 'x', script: 'changed', durationFrames: 150 }] }, [q])
  ).toThrow()
  q.document.layers.push(element(b, 'image', { asset: 'missing' }))
  expect(() => compileGraphics(project, [q])).toThrow()
  expect(encode(project)).toBe(original)
})
test('source tracking uses camera projection once, missing target can be hidden', () => {
  const s = region({ x: 0.2, y: 0.2, w: 0.2, h: 0.2 }, 'Machine')
  const cameraContext = analyzeSequence(project)
  const cam = generate(cameraContext, cameraContext.rows[0], base, [s], 10)
  const out = applyPlans(project, [{ ...cam, status: 'Approved' }]),
    row = analyze(out).rows[0]
  const ref = { clip: row.c, size: row.src },
    doc = bind(make(21), row, 'subject', s.id)
  const pt = locate(doc, 'subject', 50, d, ref),
    source = locate({ ...doc, target: { x: 0.3, y: 0.3 } }, 'source', 50, d, ref)
  expect(pt.x).toBeCloseTo(source.x)
  expect(pt.y).toBeCloseTo(source.y)
  expect(locate({ ...doc, subject: 'missing', loss: 'Hide' }, 'subject', 50, d, ref).alpha).toBe(0)
  expect(locate(doc, 'screen', 50, d, ref).x).toBe(d.target.x)
})
test('data binding missing values and locale precision', () => {
  const binding = {
    id: 'x',
    field: 'a',
    valueType: 'Decimal' as const,
    displayFormat: '',
    unit: '원',
    precision: 1,
    locale: 'ko-KR' as const,
    animationMode: 'Count' as const,
    missingValuePolicy: 'Review' as const
  }
  expect(formatValue(binding)).toBe('')
  expect(formatValue({ ...binding, value: 3000 }, 0.5)).toBe('1,500.0원')
})
test('cue word timing in seconds versus estimated fallback', () => {
  const cloned = structuredClone(a.x.rows[0])
  cloned.cues = [
    {
      c: cueSchema.parse({
        id: 'cue',
        trackId: 'x',
        text: '한글 문장',
        startFrame: 0,
        endFrame: 120,
        timingSource: 'Manual',
        sourceType: 'Manual',
        wordTimings: [
          {
            id: 'w',
            text: '문장',
            startTime: 1,
            endTime: 2,
            characterStart: 3,
            characterEnd: 5,
            timingSource: 'Manual'
          }
        ]
      }),
      t: {} as (typeof cloned.cues)[number]['t']
    }
  ]
  const context = { ...a, x: { ...a.x, rows: [cloned] } }
  expect(timing(context, r, 'Word Start', '문장')).toEqual({ frame: Math.round(a.fps), estimated: false })
  expect(timing(context, r, 'Word End', '한글').estimated).toBe(true)
})
test('rule director flags numbers without supporting evidence and respects density and cancel', async () => {
  const x = { ...a, x: { ...a.x, rows: a.x.rows.map((v) => ({ ...v, script: '연봉 100원' })) } }
  expect(suggest(x, r)?.source).toBe('Review')
  expect(suggest(x, r, { ...defaults, density: 'None' })).toBeUndefined()
  const ctrl = new AbortController()
  ctrl.abort()
  expect((await batch(x, defaults, ctrl.signal, () => {})).size).toBe(0)
})
