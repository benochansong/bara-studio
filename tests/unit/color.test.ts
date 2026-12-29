import { test, expect } from 'vitest'
import { active, newProject } from '../../src/shared/project'
import * as m from '../../src/shared/color/model'
import * as s from '../../src/shared/color/space'
import { analyze, scopes, sample } from '../../src/shared/color/analysis'
import { processPixels, stack, Temporal } from '../../src/shared/color/pipeline'
import { combine, correction, gainFromNeutral, weight } from '../../src/shared/color/correction'
import { parseCube, writeCube, sampler, decodeData } from '../../src/shared/color/lut'
import { automatic, styles, stabilize, matchModes } from '../../src/shared/color/auto'
import { preset, names } from '../../src/shared/color/presets'
import { at, withKey, lookup, table, rebaseGrades } from '../../src/shared/color/curves'
import * as plan from '../../src/shared/color/plan'
function frame(w = 64, h = 16, v?: number) {
  return {
    width: w,
    height: h,
    data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) =>
      i % 4 === 3 ? 255 : (v ?? (i * 17 + (i >> 5) * 13) % 256)
    )
  }
}
const grade = () => m.freshGrade('A')
const testRGB: m.RGB[] = [
  [0, 0, 0],
  [1, 1, 1],
  [0.5, 0.5, 0.5],
  [0.2, 0.9, 0.6],
  [1, 0, 0],
  [1, 1, 0],
  [0, 0, 1],
  [0.8, 0.6, 0.02]
]
const near = (a: number[], b: number[], n = 6) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], n))
test.each(testRGB.map((rgb) => ({ rgb })))('RGB HSL YUV full and limited $rgb', ({ rgb }) => {
  for (const tv of [true, false]) {
    near(s.fromYuv(s.yuv(rgb, tv), tv), rgb)
    for (const x of rgb) {
      expect(s.fromCode(s.toCode(x, tv), tv)).toBeCloseTo(x)
      expect(s.linearToRec(s.recToLinear(x))).toBeCloseTo(x, 4)
      expect(s.linearToSrgb(s.srgbToLinear(x))).toBeCloseTo(x, 5)
    }
  }
  near(s.fromHsl(...s.hsl(...rgb)), rgb)
  expect(s.toCode(1, true)).toBe(235)
  expect(s.fromCode(16, true)).toBe(0)
})
test('Exposure in linear light, contrast pivot, gamma exponent, saturation and WB', () => {
  const run = (a: Partial<m.Grade['basic']>) => {
    const g = grade()
    Object.assign(g.basic, a)
    return correction(g, [])(0.25, 0.5, 0.75)
  }
  near(
    run({ exposure: 1 }),
    [0.25, 0.5, 0.75].map((x) => s.clamp(s.linearToSrgb(2 * s.srgbToLinear(x))))
  )
  near(run({ contrast: 75 }), [0, 0.5, 1])
  near(run({ saturation: 0 }), Array(3).fill(s.y709(0.25, 0.5, 0.75)))
  near(run({ gamma: 2 }), [0.25, 0.5, 0.75].map(Math.sqrt))
  expect(run({ brightness: -20 })[0]).toBeLessThan(0.25)
  const g = grade()
  g.wb = gainFromNeutral([90, 120, 136])
  const t = correction(g, [])(90 / 255, 120 / 255, 136 / 255)
  near(t, [t[0], t[0], t[0]])
  expect(() => gainFromNeutral([255, 255, 255])).toThrow()
  expect(s.unsupported(s.describe({ color_transfer: 'smpte2084' }, true))).toBe(true)
  expect(s.describe({}, false).assumed).toBe(true)
})
test('Wheels, HSL wrap and selective cyan', () => {
  const g = grade()
  g.wheels.lift = { hue: 0, strength: 33, luma: 0 }
  const f = correction(g, [])
  expect(f(0.1, 0.1, 0.1)[0] - 0.1).toBeGreaterThan(f(0.8, 0.8, 0.8)[0] - 0.8)
  const group = m.emptyHSL('red')
  expect(weight(359, 0.9, 0.5, group)).toBe(1)
  expect(weight(180, 0.9, 0.5, group)).toBe(0)
  g.wheels = {}
  g.selective.reds = { ...m.emptySelective(), cyan: 70 }
  expect(correction(g, [])(0.8, 0.1, 0.1)[0]).toBeLessThan(0.8)
})
test('Smooth interpolation does not overshoot, linear path, cyclic boundaries', () => {
  const c = m.emptyCurve('red')
  c.points.splice(1, 0, { x: 0.5, y: 0.8 }, { x: 0.6, y: 0.7 })
  expect(Math.max(...table(c).slice(2048, 2458))).toBeCloseTo(0.8)
  c.smooth = false
  expect(lookup(table(c), 0.25)).toBeCloseTo(0.4)
  expect(table(c, true)[4096]).toBe(0)
  const g = grade()
  g.curves.red = c
  near(correction(g, [])(0.25, 0.25, 0.25), [0.4, 0.25, 0.25])
})
test.each([17, 33, 65])(
  'Identity LUT %i, RGB order and two methods',
  (n) => {
    const v = parseCube(writeCube(n, (r, g, b) => [r, g, b]))
    for (const method of ['trilinear', 'tetrahedral'] as const) {
      const fn = sampler(v, method)
      for (const rgb of testRGB) near(fn(...rgb), rgb)
    }
    const g = grade()
    g.lut.id = v.id
    const f = frame()
    expect(processPixels(f.data, f.width, f.height, [g], [v], 0)).toEqual(f.data)
  },
  30000
)
test('1D domains, 3D nonlinear tetrahedral, intensity and reimport', () => {
  const v = parseCube(
    '# a\r\nTITLE "Fall"\r\nLUT_1D_SIZE 2\n DOMAIN_MIN 0 0 0\nDOMAIN_MAX 2 1 1\n0 1 0\n1 0 1'
  )
  near(sampler(v)(1, 0.2, 0.8), [0.5, 0.8, 0.8])
  const lut = parseCube('LUT_3D_SIZE 2\n' + '0 0 0\n'.repeat(7) + '1 1 1')
  expect(sampler(lut)(0.5, 0.5, 0.5)[0]).toBeCloseTo(0.125)
  expect(sampler(lut, 'tetrahedral')(0.5, 0.5, 0.5)[0]).toBeCloseTo(0.5)
  const g = grade()
  g.lut.id = lut.id
  g.lut.intensity = 0
  near(correction(g, [])(1, 0.2, 0.7), [1, 0.2, 0.7])
  const fn = combine([preset(16, 'A')], []),
    copy = sampler(parseCube(writeCube(33, fn)))
  near(copy(0.42, 0.52, 0.69), fn(0.42, 0.52, 0.69), 2)
  expect(() => decodeData({ ...v, data: 'A'.repeat(16) })).toThrow()
})
test.each([
  '',
  'LUT_3D_SIZE 66',
  'LUT_1D_SIZE 2\n0 1 1',
  'LUT_1D_SIZE 2\n0 NaN 1\n1 1 1',
  'LUT_1D_SIZE 2\n0 Infinity 1\n1 1 1',
  'LUT_1D_SIZE 2\nDOMAIN_MIN 1 1 1\n0 0 0\n1 1 1'
])('Reject invalid CUBE %s', (src) => expect(() => parseCube(src)).toThrow())
test('Histogram, alpha, parade, vectorscope and region', () => {
  const f = frame(16, 16, 128)
  f.data[3] = 0
  expect(analyze(f).hist[3][128]).toBe(255)
  expect(analyze(f, true, { x: 0, y: 0, w: 0.5, h: 1 }).stats.count).toBe(127)
  expect(sample(f, 8, 8, 11).hex).toBe('#808080')
  for (const k of ['luma', 'rgb', 'parade', 'yuv', 'vector'] as const) {
    const a = scopes(f, k, 256, 1)
    expect(a.channels[0].reduce((x, y) => x + y, 0)).toBe(255)
    if (k === 'vector') expect(a.channels[0].filter((x) => x > 0)).toHaveLength(1)
  }
})
test('Empty, black, white, flat, transparent and 15 automatic styles', () => {
  expect(analyze(frame(0, 0)).stats.count).toBe(0)
  expect(() => automatic('A', analyze(frame(1, 1, 0)).stats)).toThrow()
  for (const f of [frame(8, 8, 0), frame(8, 8, 255), frame(8, 8, 121), frame()]) {
    const s = analyze(f, false).stats
    expect(m.stats.safeParse(s).success).toBe(true)
    for (const [i] of styles.entries()) expect(m.grade.safeParse(automatic('A', s, i)).success).toBe(true)
    for (const mode of matchModes)
      expect(m.grade.safeParse(automatic('A', s, 0, 0.8, mode, analyze(frame()).stats)).success).toBe(true)
  }
  const s = analyze(frame()).stats,
    t = analyze(frame(16, 16, 32)).stats
  const g = stabilize(
    [
      { frame: 0, stats: s },
      { frame: 9, stats: s },
      { frame: 30, stats: t }
    ],
    (a) => automatic('A', a)
  )
  expect(g.animationChannels[0].keys).toHaveLength(2)
  expect(at(g, 27).basic.exposure).toBe(at(g, 0).basic.exposure)
})
test('80 distinct outputs with identical chart and zero neutral error', () => {
  const f = frame(),
    out = new Set<string>()
  for (const [i] of names.entries()) {
    const g = m.grade.parse(preset(i + 1, 'A'))
    const a = processPixels(f.data, f.width, f.height, [g], [], 44)
    if (!i) expect(a).toEqual(f.data)
    out.add(Buffer.from(a).toString('base64'))
  }
  expect(out.size).toBe(80)
})
test('Effects and details preserve alpha and grain is deterministic', () => {
  const f = frame()
  f.data[3] = 0
  f.data[7] = 97
  for (const k of [...m.effects, ...m.details]) {
    const g = grade()
    if (m.effects.includes(k as (typeof m.effects)[number]))
      g.creative = { [k]: { ...m.emptyCreative(), amount: 66 } }
    else g.detail = { [k]: { ...m.emptyDetail(), amount: 66 } }
    const render = (n: number) => processPixels(f.data, f.width, f.height, [g], [], n)
    const a = render(12)
    expect(a[3]).toBe(0)
    expect(a[7]).toBe(97)
    if (k !== 'temporal') expect(Buffer.from(a).equals(Buffer.from(f.data)), k).toBe(false)
    if (k === 'grain') {
      expect(a).toEqual(render(12))
      expect(a).not.toEqual(render(13))
    }
  }
  const t = new Temporal(),
    g = grade()
  g.detail.temporal = { ...m.emptyDetail(), amount: 100 }
  expect(t.previous(f.data, 1, 'A', [g])).toHaveLength(0)
  expect(t.previous(f.data, 2, 'A', [g])).toHaveLength(1)
  expect(t.previous(frame(64, 16, 255).data, 3, 'A', [g])).toHaveLength(0)
})
test('Grade keys shortest hue plus rebase and adjustment mask', () => {
  let g = withKey(withKey(grade(), 'wheels.gain.hue', 0, 350), 'wheels.gain.hue', 20, 10)
  expect(at(g, 10).wheels.gain?.hue).toBe(0)
  expect(at(rebaseGrades([g], 'B', 10)![0], 0).wheels.gain?.hue).toBe(0)
  expect(m.grade.safeParse(withKey(g, 'basic.exposure', 10, 99)).success).toBe(false)
  g = grade()
  g.basic.brightness = 60
  g.mask = { kind: 'rectangle', x: 0.25, y: 0.5, w: 0.5, h: 1, opacity: 1, feather: 0, invert: false }
  const p: m.Packet = {
    id: 'A',
    video: false,
    track: 'V1',
    adjustments: [
      { id: '1', name: 'a', tracks: ['V1'], enabled: true, start: 5, end: 15, grades: [g], opacity: 50 }
    ]
  }
  expect(stack(p, 0, 4)).toEqual([])
  expect(stack(p, 15, 15)).toEqual([])
  const f = frame(2, 1, 100),
    a = processPixels(f.data, 2, 1, stack(p, 5, 5), [], 5)
  expect(a[0]).toBeGreaterThan(100)
  expect(a[4]).toBe(100)
})
test('ColorPlan preview is pure, guarded by revision and locks', () => {
  const p = newProject('Color', undefined, true),
    t = active(p).tracks[0],
    c = t.clips[0]
  t.clips = [{ ...c, type: 'image', assetId: 'img' }]
  const q = plan.createColorPlan(
    p,
    2,
    {
      ids: [c.id],
      policy: 'preserve',
      method: 'same',
      mode: 'combined',
      strength: 0.8,
      style: 1,
      stack: [grade()]
    },
    new Map()
  )
  const preview = plan.previewColorPlan(p, 2, JSON.parse(plan.serializeColorPlan(q)))
  expect(active(preview).tracks[0].clips[0].grades).toHaveLength(1)
  expect(t.clips[0].grades).toBeUndefined()
  expect(() => plan.applyColorPlan(p, 3, q)).toThrow()
  expect(() => plan.applyColorPlan(p, 2, plan.cancelColorPlan(q))).toThrow()
  t.locked = true
  expect(() => plan.applyColorPlan(p, 2, q)).toThrow()
})

test('All 12 locally generated charts, neutral identity and exposure', async () => {
  const { readFileSync, readdirSync, existsSync } = await import('node:fs')
  if (!existsSync('verification/color/charts/gray.png')) {
    const { execFileSync } = await import('node:child_process')
    execFileSync(process.execPath, ['tests/fixtures/colorCharts.mjs'], { windowsHide: true })
  }
  const { createCanvas, Image } = await import('@napi-rs/canvas')
  const root = 'verification/color/charts/',
    charts = readdirSync(root).filter((f) => f.endsWith('.png'))
  expect(charts).toHaveLength(12)
  const ctx = createCanvas(256, 128).getContext('2d')
  for (const file of charts) {
    const im = new Image()
    im.src = readFileSync(root + file)
    ctx.clearRect(0, 0, 256, 128)
    ctx.drawImage(im, 0, 0)
    const f = ctx.getImageData(0, 0, 256, 128),
      g = grade()
    const out = processPixels(f.data, 256, 128, [g], [], 0)
    expect(Buffer.from(out).equals(Buffer.from(f.data)), file).toBe(true)
    if (file === 'bars.png') expect(sample(f, 165, 30, 1).hex).toBe('#ff0000')
    if (file === 'gray.png') {
      expect(sample(f, 127, 0, 1).hex).toBe('#7f7f7f')
      g.basic.exposure = 1
      const a = processPixels(f.data, 256, 128, [g], [], 0)
      expect(a[127 * 4]).toBe(Math.round(s.linearToSrgb(2 * s.srgbToLinear(127 / 255)) * 255))
      expect(a[255 * 4]).toBe(255)
    }
    if (file === 'alpha.png') expect(out[4 * 75 + 3]).toBe(75)
  }
})
test('Temporal samples are in the graded space and never revive chroma', async () => {
  const { TemporalHistory } = await import('../../src/shared/color/pipeline')
  const histories = new TemporalHistory()
  const g = grade()
  g.detail.temporal = { ...m.emptyDetail(), amount: 100, motion: 1 }
  g.basic.saturation = 0
  for (let i = 0; i < 3; i++) {
    const a = processPixels(Uint8ClampedArray.of(155 + i, 125, 130, 255), 1, 1, [g], [], i, { histories })
    expect(a[0]).toBe(a[2])
    expect(a[1]).toBe(a[2])
  }
})
