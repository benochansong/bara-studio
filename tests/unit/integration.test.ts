import { test, expect } from 'vitest'
import { active, projectSchema, contentLength, type Project } from '../../src/shared/project'
import { newProject } from '../../src/shared/project'
import { readFile, readdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { atomic, decode, encode } from '../../src/main/services/files'
import { clipTime } from '../../src/shared/time/mapping'
import { defaults } from '../../src/shared/time/model'
import { plan } from '../../src/main/render/plan'
import { audioFades } from '../../src/main/render/graph'
import { snapshotForRender } from '../../src/shared/render'
import { freshGrade } from '../../src/shared/color/model'
import { rebaseGrades } from '../../src/shared/color/curves'
import { processPixels } from '../../src/shared/color/pipeline'
import { knots, maskValid, type Region } from '../../src/shared/color/mask'
import { SequenceProvider } from '../../src/renderer/src/preview/provider'
import { emptyBook, makeCue } from '../../src/shared/subtitles/model'
import { template } from '../../src/shared/titles/templates'
import { titleClip } from '../../src/shared/titles/plan'
import { clips, cmd, p, src } from './historyFixture'
const mask: Region = {
  kind: 'rectangle',
  x: 0.5,
  y: 0.5,
  w: 0.5,
  h: 0.5,
  invert: false,
  feather: 0,
  opacity: 1,
  reviewed: true
}
const picture = () => cmd(p, { type: 'place', input: src() })
const check = (q: Project) =>
  plan(snapshotForRender({ project: q, range: { start: 0, end: 150 }, output: {} }))
test('coverage and copied review fail closed on protected exports', () => {
  const q = picture(),
    c = clips(q)[0],
    g = freshGrade(c.id)
  c.grades = [g]
  const point = (time: number) => ({ time, x: 0.5, y: 0.5, w: 0.2, h: 0.3 })
  g.mask = { ...mask, kind: 'tracking', operation: 'cover', positions: [point(0), point(1)] }
  expect(check(q).errors).toContain('maskSource')
  g.mask.positions!.push(point(149 / 30))
  expect(check(q).errors).toEqual([])
  expect(maskValid(rebaseGrades([g], 'copy')![0])).toBe(false)
  c.remap = { ...defaults(150), reverse: true }
  expect(clipTime(c, 30, 0)).toBeCloseTo(149 / 30)
  expect(check(decode(encode(q))).errors).toEqual([])
  c.remap.interpolation.method = 'flow'
  expect(check(q).errors).toContain('maskSource')
  c.remap.interpolation.method = 'sample'
  g.mask.reviewed = false
  expect(check(q).errors).toContain('maskSource')
  g.mask.reviewed = true
  g.mask.opacity = 0.9
  expect(check(q).errors).toContain('maskSource')
})
test('rejects orphan track matte, enables normal media blends', () => {
  const q = picture(),
    c = clips(q)[0]
  c.transform.blend = 'screen'
  expect(check(q).errors).toEqual([])
  c.transform.blend = 'matteLuma'
  expect(check(q).errors).toContain('mattePair')
})
test('source effects preserve outside pixels, edges, key alpha and cutout', () => {
  const g = freshGrade('media'),
    source = new Uint8ClampedArray(64 * 64 * 4)
  for (let i = 0; i < source.length; i += 4) {
    source[i + 1] = 255
    source[i + 3] = 255
  }
  const center = 4 * (32 * 64 + 32)
  source[center] = 255
  const draw = (m: Partial<Region>) =>
    processPixels(source, 64, 64, [{ ...g, mask: { ...mask, ...m } }], [], 0)
  for (const operation of ['mosaic', 'blur'] as const) {
    const out = draw({ operation, kind: 'bezier', knots })
    expect(out[center]).toBeLessThan(120)
    expect(out[1]).toBe(255)
    expect(out[center + 3]).toBe(255)
  }
  expect(draw({ operation: 'cover' })[center + 1]).toBe(0)
  expect(draw({ operation: 'cover' })[1]).toBe(255)
  expect(draw({ operation: 'key' })[center + 7]).toBe(0)
  expect(draw({ operation: 'key' })[center + 3]).toBe(255)
  expect(draw({ operation: 'cutout' })[3]).toBe(0)
  expect(draw({ operation: 'cutout', expansion: 0.6 })[(32 * 64 + 9) * 4 + 3]).toBe(255)
  expect(draw({ operation: 'cutout', feather: 0.4 })[(32 * 64 + 16) * 4 + 3]).toBeLessThan(90)
})
test('fades use the same timeline when an export starts in a later segment', () => {
  const q = picture(),
    a = clips(q, 'A1')[0]
  if (a.type !== 'audio') throw Error('fixture')
  a.audio.fadeIn = 2
  a.audio.fadeOut = 1
  const s = new SequenceProvider(decode(encode(q)))
  for (const [n, v] of [
    [0, 0],
    [30, 0.5],
    [60, 1],
    [135, 0.5],
    [149, 1 / 30]
  ])
    expect(s.at(n).audio?.fade?.(n)).toBeCloseTo(v)
  expect(audioFades(a.audio, 48000, 240000, 48000)).toEqual([
    'asetpts=(N+48000)/SR/TB',
    'afade=t=in:ss=0:ns=96000',
    'afade=t=out:ss=192000:ns=48000'
  ])
})
test.each(['ENOSPC', 'EACCES', 'interrupted'])('safe save preserves previous project at %s', async (code) => {
  const dir = await mkdtemp(join(tmpdir(), 'bara-safe-'))
  const path = join(dir, '한글 # (편집) ' + 'a'.repeat(78) + '.barastudio'),
    data = encode(p)
  await writeFile(path, data, { flag: 'wx' })
  await expect(
    atomic(path, encode(newProject()), decode, true, async () => {
      throw Object.assign(new Error(code), { code })
    })
  ).rejects.toThrow(code)
  expect(await readFile(path, 'utf8')).toBe(data)
  expect(await readdir(dir)).toHaveLength(1)
})
test.each([
  '대한민국 기술직 연봉 TOP 10',
  '평균 연봉 1억 2,500만 원',
  '미래를 바꿀 인공지능 산업',
  '산업안전기사와 전기기사',
  'BARA STUDIO 영상 제작 시스템'
])('Korean title and cue round trip %s', (text) => {
  const q = newProject(),
    s = active(q)
  const t = titleClip(template(1, text), 'V4', 0, 180)
  clips(q, 'V4').push(t)
  const b = emptyBook(s)
  s.captions = b
  b.tracks[0].cues.push(makeCue('S1', text, 0, 120))
  const r = decode(encode(q))
  expect(clips(r, 'V4')[0]).toMatchObject({ text: { value: text } })
  expect(active(r).captions?.tracks[0].cues[0].text).toBe(text)
})
test('combined large project, round trip and interval queries', () => {
  const t = performance.now()
  const q = cmd(p, { type: 'place', input: src(1) }),
    s = active(q),
    pic = clips(q)[0]
  if (pic.type !== 'image') throw Error('fixture')
  const media = q.mediaAssets[1]
  q.mediaAssets = Array.from({ length: 1000 }, (_, i) => ({ ...media, id: 'image' + i }))
  const video = s.tracks.find((t) => t.kind === 'video')!,
    audio = s.tracks.find((t) => t.kind === 'audio')!
  s.tracks = ['video', 'audio'].flatMap((k) =>
    Array.from({ length: 10 }, (_, i) => ({
      ...(k === 'video' ? video : audio),
      id: (k === 'video' ? 'V' : 'A') + (i + 1),
      clips: []
    }))
  )
  const b = emptyBook(s)
  s.captions = b
  for (let i = 0; i < 500; i++) {
    const id = 'image' + i,
      c = { ...pic, id, assetId: id, trackId: 'V1', startFrame: i * 30, durationFrames: 30 }
    c.animation = {
      version: 1,
      channels: [
        {
          id: 'x',
          field: 'x',
          enabled: true,
          keys: Array.from({ length: 20 }, (_, i) => ({ frame: i, id: 'k' + i, value: i, mode: 'linear' }))
        }
      ]
    }
    if (i < 100) c.grades = [{ ...freshGrade(id), mask: { ...mask, operation: 'mosaic' } }]
    clips(q).push(c)
    clips(q, 'V4').push(titleClip(template(1, '기술 ' + i), 'V4', i * 30, 30))
  }
  for (let i = 0; i < 5000; i++) b.tracks[0].cues.push(makeCue('S1', '기술 ' + i, i * 3, i * 3 + 3))
  const a = performance.now(),
    file = encode(q),
    start = performance.now(),
    restored = decode(file),
    open = performance.now()
  expect(projectSchema.safeParse(restored).success).toBe(true)
  expect(contentLength(active(restored))).toBe(15000)
  const provider = new SequenceProvider(restored),
    seek = performance.now()
  let n = 0
  for (let i = 0; i < 5000; i++) {
    const f = (i * 3541) % 15000
    n += provider.at(f).layers!.length + provider.titles(f).length
  }
  expect(n).toBe(15000)
  console.log(
    'PHASE2_LOAD',
    JSON.stringify({
      compose: a - t,
      save: start - a,
      load: open - start,
      queries: performance.now() - seek,
      bytes: Buffer.byteLength(file),
      rss: process.memoryUsage().rss
    })
  )
}, 60000)

import {
  createMaskPlan,
  applyMaskPlan,
  previewMaskPlan,
  cancelMaskPlan,
  serializeMaskPlan,
  restoreMaskPlan
} from '../../src/shared/color/maskPlan'
test('mask plans preserve manual masks and require new review on a new source', () => {
  const q = picture(),
    ids = [clips(q)[0].id],
    raw = createMaskPlan(q, 0, ids, { ...mask, operation: 'cover' })
  const plan = restoreMaskPlan(q, 0, serializeMaskPlan(raw))
  const draft = previewMaskPlan(q, 0, plan)
  expect(check(draft).errors).toContain('maskSource')
  expect(clips(q)[0].grades).toBeUndefined()
  expect(() => applyMaskPlan(q, 1, plan)).toThrow('stale')
  expect(() => applyMaskPlan(q, 0, cancelMaskPlan(plan))).toThrow('stale')
  expect(() => applyMaskPlan(draft, 0, plan)).toThrow('locked')
  const next = applyMaskPlan(q, 0, plan)
  expect(decode(encode(next))).toEqual(next)
})

import { invalidateMaskReview } from '../../src/shared/color/maskPlan'
test('relink invalidates prior masking approval without touching source', () => {
  const q = picture(),
    c = clips(q)[0]
  c.grades = [{ ...freshGrade(c.id), mask: { ...mask, operation: 'cover' } }]
  expect(check(q).errors).toEqual([])
  const next = { ...q, sequences: invalidateMaskReview(q, c.assetId!) }
  expect(check(next).errors).toContain('maskSource')
  expect(check(q).errors).toEqual([])
})

test('explicit project SDR enables the same managed path with no grades', () => {
  const q = picture()
  expect(check(q).managed).toBe(false)
  q.settings.colorSpace = 'rec709'
  const p = decode(encode(q))
  expect(check(p).managed).toBe(true)
  expect(new SequenceProvider(p).at(0).visual?.color).toBeDefined()
})
