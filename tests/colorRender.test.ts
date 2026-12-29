import { spawn } from 'node:child_process'
import { test, expect } from 'vitest'
import { createCanvas, Image, type SKRSContext2D } from '@napi-rs/canvas'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { active, type Project } from '../src/shared/project'
import { emptyLibrary, freshGrade, emptyHSL, emptyCreative, uid, type Grade } from '../src/shared/color/model'
import { analyze, scopes } from '../src/shared/color/analysis'
import { automatic, type Sample } from '../src/shared/color/auto'
import { createColorPlan, applyColorPlan } from '../src/shared/color/plan'
import { combine } from '../src/shared/color/correction'
import { parseCube, writeCube } from '../src/shared/color/lut'
import { preset, names } from '../src/shared/color/presets'
import { withKey } from '../src/shared/color/curves'
import { emptyBook, makeCue } from '../src/shared/subtitles/model'
import { titleClip } from '../src/shared/titles/plan'
import { template } from '../src/shared/titles/templates'
import { standard } from '../src/shared/transitions/registry'
import { cuts, place } from '../src/shared/transitions/timing'
import { preset as camera } from '../src/shared/camera/presets'
import { example } from './examplePipeline'
const demo = 'BARA_COLOR_GRADING_DEMO',
  show = 'BARA_COLOR_PRESET_SHOWCASE',
  match = 'BARA_COLOR_MATCH_100',
  stress = 'BARA_COLOR_STRESS_TEST'
const report = (name: string, v: unknown) =>
  writeFileSync('verification/color/' + name + '.json', JSON.stringify(v, null, 2))
function library() {
  const lib = emptyLibrary()
  for (const id of [16, 57]) {
    const text = writeCube(17, combine([preset(id, 'ref')], []), names[id - 1])
    const v = parseCube(text)
    lib.luts.push(v)
    writeFileSync(join('verification/color', 'Bara' + id + '.cube'), text)
  }
  return lib
}
const labels = [
  'Original',
  'Basic correction',
  'White balance',
  'RGB curves',
  'Color wheels',
  'HSL secondary',
  'Cinematic LUT',
  'Black & white',
  'Vintage look',
  'Before  /  After',
  'Color match',
  'Animated grade'
]
function title(p: Project, value: string, start: number, frames: number) {
  const f = template(1, value)
  delete f.design.entrance
  delete f.design.exit
  delete f.design.emphasis
  f.size = 39
  f.color = '#ffffff'
  f.design.align = 'left'
  Object.assign(f.design.box, { x: 0.42, y: 0.114, w: 0.69 })
  active(p)
    .tracks.find((t) => t.id === 'V4')!
    .clips.push(titleClip(f, 'V4', start, frames))
}
function setup(p: Project, name: string) {
  p.name = name
  p.colors = library()
  return active(p).tracks.find((t) => t.id === 'V1')!
}
function sample(ctx: SKRSContext2D, path: string) {
  const img = new Image()
  img.src = readFileSync(path)
  ctx.clearRect(0, 0, 192, 108)
  ctx.drawImage(img, 0, 0, 192, 108)
  return ctx.getImageData(0, 0, 192, 108)
}
function drawDemo(p: Project) {
  const t = setup(p, demo),
    s = active(p)
  const b = emptyBook(s)
  s.captions = b
  const ctx = createCanvas(192, 108).getContext('2d')
  const src = analyze(sample(ctx, join('test-output', demo, 'Media/Harbor.png'))).stats
  const ref = analyze(sample(ctx, join('test-output', match, 'Media/Frame042.png'))).stats
  for (const [i, c] of t.clips.entries()) {
    title(p, 'BARA    /    ' + String(i + 1).padStart(2, '0') + '     ' + labels[i], i * 150, 150)
    const a = makeCue('S1', '색상 보정   ·   Rec.709', i * 150, (i + 1) * 150)
    a.styleId = 6
    b.tracks[0].cues.push(a)
    let g = freshGrade(c.id)
    if (i === 1)
      Object.assign(g.basic, { exposure: 0.34, contrast: 16, shadows: 20, highlights: -18, vibrance: 24 })
    if (i === 2) Object.assign(g.wb, { temperature: -59, tint: 13 })
    if (i === 3) {
      g.curves.master = {
        smooth: true,
        points: [
          { x: 0, y: 0.03 },
          { x: 0.28, y: 0.17 },
          { x: 0.72, y: 0.84 },
          { x: 1, y: 1 }
        ]
      }
      g.curves.red = {
        smooth: true,
        points: [
          { x: 0, y: 0 },
          { x: 0.5, y: 0.62 },
          { x: 1, y: 0.99 }
        ]
      }
    }
    if (i === 4)
      g.wheels = { shadows: { hue: 275, strength: 29, luma: 4 }, gain: { hue: 37, strength: 40, luma: 6 } }
    if (i === 5)
      g.hsl.cyan = { ...emptyHSL('cyan'), center: 196, width: 48, hue: -44, saturation: 38, luminance: 10 }
    if (i === 6) g.lut = { id: p.colors!.luts[0].id, method: 'tetrahedral', intensity: 94 }
    if (i === 7) g.basic.saturation = 0
    if (i === 8) g = preset(51, c.id)
    if (i === 9) {
      g = preset(78, c.id)
      g.mask = { kind: 'rectangle', x: 0.75, y: 0.5, w: 0.5, h: 1, feather: 0, invert: false, opacity: 1 }
    }
    if (i === 10) g = automatic(c.id, src, 1, 1, 'combined', ref)
    if (i === 11) {
      g = withKey(withKey(g, 'basic.saturation', 0, 0, 'ease-in-out'), 'basic.saturation', 149, 137)
      g = withKey(withKey(g, 'wb.temperature', 0, -32), 'wb.temperature', 149, 35)
    }
    if (i) c.grades = [g]
    if (i === 6) c.camera = camera(1, 150, p.settings, 30, 'grade')
  }
  s.transitions = cuts(s)
    .filter((v) => v.track.id === 'V1')
    .slice(1, 4)
    .map((v) => place(p, v, standard(1, 24)))
  const id = uid(),
    global = freshGrade(id)
  global.creative.vignette = { ...emptyCreative(), amount: 22 }
  s.adjustments = [
    { id, name: 'Edges', enabled: true, opacity: 75, tracks: ['V1'], start: 300, end: 1350, grades: [global] }
  ]
  return p
}
test(
  'color demo',
  () =>
    example(
      demo,
      (put) => {
        for (let i = 0; i < 12; i++) put('Harbor', 'V1', i * 5, 5)
        put('Music', 'A2', 0, 60)
        for (let i = 0; i < 7; i++) put('Narration Test', 'A1', 9 * i, Math.min(9, 60 - i * 9))
      },
      [
        [demo, { crf: 16 }, 1800],
        [demo + '_4K', { width: 3840, height: 2160, fps: '24' }, 210, [], 150],
        [demo + '_QHD', { width: 2560, height: 1440, fps: '25' }, 210, [], 150],
        [demo + '_vertical', { width: 1080, height: 1920, fps: '50' }, 210, [], 150],
        [demo + '_square', { width: 1080, height: 1080, fps: '60' }, 210, [], 150],
        [demo + '_fraction', { width: 1280, height: 720, fps: '30000/1001' }, 1800, [], 1650]
      ],
      false,
      drawDemo
    ),
  3600000
)
test(
  '80 presets',
  () =>
    example(
      show,
      (put) => {
        for (let i = 0; i < 80; i++) put('Harbor', 'V1', i, 1)
      },
      [[show, { crf: 17, width: 1280, height: 720 }, 2400]],
      false,
      (p) => {
        const t = setup(p, show)
        for (const [i, c] of t.clips.entries()) {
          c.grades = [preset(i + 1, c.id)]
          title(p, String(i + 1).padStart(2, '0') + '    /    ' + names[i], i * 30, 30)
        }
        return p
      }
    ),
  3600000
)
function populate(p: Project, name: string, len: number) {
  const t = setup(p, name),
    template = t.clips[0]
  const list = [...p.mediaAssets].sort((a, b) => a.name.localeCompare(b.name))
  t.clips = list.map(
    (a, i) =>
      ({
        ...template,
        assetId: a.id,
        name: a.name,
        id: uid(),
        startFrame: i * len,
        durationFrames: len,
        sourceOutFrame: len
      }) as typeof template
  )
  return t
}
test(
  '100 matched images',
  () =>
    example(
      match,
      (put) => {
        put('Frame000', 'V1', 0, 5)
      },
      [[match, { width: 1280, height: 720, crf: 20 }, 15000]],
      false,
      (p) => {
        const t = populate(p, match, 150),
          ctx = createCanvas(192, 108).getContext('2d')
        const frames = new Map<string, Sample[]>(),
          start = performance.now()
        for (const c of t.clips) {
          const v = sample(ctx, join('test-output', match, 'Media', c.name))
          frames.set(c.id, [{ frame: 0, stats: analyze(v).stats }])
        }
        const ref = t.clips[61],
          s = frames.get(ref.id)![0].stats
        const plan = createColorPlan(
          p,
          1,
          {
            ids: t.clips.map((c) => c.id),
            method: 'reference',
            mode: 'combined',
            policy: 'preserve',
            style: 1,
            strength: 1,
            ref: s,
            referenceAssetId: ref.assetId!
          },
          frames
        )
        expect(plan.generatedGrades).toHaveLength(100)
        const out = applyColorPlan(p, 1, plan)
        const file = readFileSync(join('test-output', match, 'Media', ref.name)).toString('base64')
        out.colors!.refs = [
          {
            id: uid(),
            name: 'Reference 062',
            stats: s,
            favorite: true,
            assetId: ref.assetId!,
            preview: 'data:image/png;base64,' + file
          }
        ]
        report('match', {
          n: 100,
          ms: performance.now() - start,
          ref: s,
          before: plan.analysisResults.map((v) => v.frames[0].stats.mean)
        })
        return out
      }
    ),
  3600000
)
test(
  '500 UHD images',
  () =>
    example(
      stress,
      (put) => {
        put('Chart000', 'V1', 0, 1)
      },
      [[stress, { width: 3840, height: 2160, crf: 20 }, 500]],
      false,
      (p) => {
        const t = populate(p, stress, 1)
        p.settings.width = 3840
        p.settings.height = 2160
        for (const c of t.clips) {
          c.grades = p.colors!.luts.map((v, k) => {
            const g: Grade = freshGrade(c.id)
            g.lut = { id: v.id, intensity: k ? 45 : 76, method: k ? 'tetrahedral' : 'trilinear' }
            return g
          })
        }
        return p
      }
    ),
  7200000
)

test('Stream scopes for UHD charts', async () => {
  const before = process.memoryUsage().rss,
    start = performance.now(),
    list: number[] = []
  const proc = spawn(
    'resources/ffmpeg/win32-x64/ffmpeg.exe',
    [
      '-v',
      'error',
      '-threads',
      '2',
      '-i',
      join('test-output', stress, 'Media', 'Chart%03d.png'),
      '-vf',
      'scale=192:108:flags=area',
      '-pix_fmt',
      'rgba',
      '-f',
      'rawvideo',
      '-'
    ],
    { windowsHide: true }
  )
  proc.stderr.resume()
  const closed = new Promise((resolve) => proc.once('close', resolve))
  let n = 0,
    left = Buffer.alloc(0)
  const width = 192,
    height = 108,
    size = width * height * 4
  for await (const chunk of proc.stdout) {
    left = Buffer.concat([left, chunk])
    while (left.length >= size) {
      const f = { width, height, data: new Uint8ClampedArray(left.buffer, left.byteOffset, size) }
      scopes(f, 'vector', 192)
      scopes(f, 'parade', 192)
      if (++n % 50 === 0) list.push(process.memoryUsage().rss)
      left = left.subarray(size)
    }
  }
  expect(await closed).toBe(0)
  expect(n).toBe(500)
  report('scopeStream', { before, list, n, ms: performance.now() - start })
}, 180000)

test('Moving Rec709 input and scene changes', async () => {
  const name = 'BARA_COLOR_VIDEO'
  const { copyFile, mkdir, access } = await import('node:fs/promises')
  const dir = join('test-output', name, 'Media')
  await mkdir(dir, { recursive: true })
  const path = join(dir, 'Movie.mp4')
  try {
    await access(path)
  } catch {
    await copyFile(join('test-output', demo, 'Exports', demo + '.mp4'), path)
  }
  await example(
    name,
    (put) => {
      const c = put('Movie', 'V1', 0, 2, 56)
      const g = freshGrade(c.id)
      g.basic.saturation = 0
      g.detail.temporal = {
        enabled: true,
        amount: 40,
        radius: 1,
        threshold: 0.1,
        strength: 0.5,
        protection: 0.8,
        motion: 0.035,
        frames: 2,
        quality: 'fine'
      }
      c.grades = [g]
    },
    [[name, { width: 1280, height: 720, crf: 17 }, 60]]
  )
}, 240000)
