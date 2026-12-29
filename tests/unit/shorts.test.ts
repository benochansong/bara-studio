import { test, expect } from 'vitest'
import {
  newProject,
  active,
  contentLength,
  projectSchema,
  type MediaAsset,
  type TimelineClip,
  initialTransform
} from '../../src/shared/project'
import { decode, encode } from '../../src/main/services/files'
import { rates } from '../../src/shared/oneclick/model'
import { action, shortState } from '../../src/shared/oneclick/ipc'
import { createJob, restore } from '../../src/shared/oneclick/queue'
import { settings, frameCount, section, clock, type Options } from '../../src/shared/shorts/schema'
import { context, request, revision } from '../../src/shared/shorts/context'
import {
  rankingSeries,
  protect,
  similarity,
  overlap,
  risk,
  find,
  allocate,
  tokens
} from '../../src/shared/shorts/select'
import { wrap } from '../../src/shared/shorts/captions'
import { clamp, smooth, transform } from '../../src/shared/shorts/reframe'
import { scan, tracker, salient } from '../../src/shared/shorts/analyze'
import { templates, profile, preset } from '../../src/shared/shorts/templates'
import { build, addSequences } from '../../src/shared/shorts/compile'
import { files, metadata, thumbnail, summary, quality, nameFor } from '../../src/shared/shorts/report'
import { demo45 } from '../fixtures/ranking45'
import { compile } from '../../src/shared/ranking/compile'
import { plan } from '../../src/shared/ranking/planning'
const script = '오늘 한 걸음씩 나아갑니다.\n기억할 핵심은 작은 변화입니다.'
function source(patch: Partial<Options> = {}) {
  const p = newProject('하루'),
    r = request(p, { mode: 'Script', script, title: '하루의 시작', ...patch }),
    a = context(p, r)
  return { p, a, c: find(a)[0], r }
}
test.each(rates)('integer allocation at %s', (fps) => {
  const { a, c, r } = source({ fps, duration: 60 })
  const rows = allocate(a, c)
  expect(rows[1].offset).toBe(rows[0].span)
  expect(rows[1].offset + rows[1].span).toBe(frameCount(r.options))
  expect(frameCount(r.options)).toBe(Math.round(60 * Number(fps)))
})
test('protected facts, conditions, Korean line breaks, similarity', () => {
  expect(protect('2026년 15만 원, 2위는 5%가 아닙니다.')).toEqual(['2026년', '15만 원', '2위', '5%', '아닙'])
  expect(risk('앞서 설명한 사례')).toBeTruthy()
  expect(risk('준비하는 경우')).toBeTruthy()
  expect(wrap('비용은 1,500만 원 이하입니다.', 6)).toContain('1,500만 원')
  expect(similarity('first big test', 'test big first')).toBe(1)
  expect(overlap([section({ from: 0, to: 20 })], [section({ from: 10, to: 30 })])).toBe(0.5)
  expect(tokens('산업 기술 산업')).toEqual(['산업', '기술'])
})
test('offline compilation, keyword, graphics, mapping, metadata and non-mutating save', () => {
  const { p, a, c } = source({ caption: 6 })
  const original = encode(p),
    q = build(a, { ...c, status: 'Approved' }),
    s = active(q)
  expect(contentLength(s)).toBe(900)
  expect(s.captions!.tracks[0].highlight?.mode).toBe('keyword')
  expect(s.captions!.tracks[0].animation).toBeTruthy()
  expect(s.tracks.flatMap((t) => t.clips).filter((x) => x.type === 'text')).toHaveLength(2)
  expect(clock(s.shorts!, 0)).toBeNull()
  expect(quality(q).errors).toEqual([])
  expect(thumbnail(q).representativeFrames).toHaveLength(2)
  expect(metadata(q).titles).toHaveLength(3)
  expect(files(q)['08_Reports/Shorts/Script.txt']).toBe(script)
  const restored = decode(encode(q))
  expect(active(restored).shorts).toEqual(s.shorts)
  const out = addSequences(p, [q])
  expect(out.sequences).toHaveLength(2)
  expect(encode(p)).toBe(original)
  expect(() => addSequences(p, [q, q])).toThrow('stale')
  active(p).markers.push({ id: crypto.randomUUID(), frame: 1, name: 'updated' })
  expect(() => build(a, c)).toThrow('stale')
  expect(() => addSequences(p, [q])).toThrow('stale')
})
test('real ranking plan and source clock', () => {
  const { p: base, r } = demo45('Full_Production')
  const ranked = plan(base, r)
  ranked.status = 'Approved'
  const p = compile(base, ranked),
    rank = active(p).ranking!
  const a = context(p, request(p, { mode: 'Ranking', sample: true, count: 10, duration: 45 }))
  const list = find(a)
  expect(list).toHaveLength(10)
  const series = rankingSeries(a)
  expect(series).toHaveLength(12)
  expect(series.filter((x) => x.options.duration === 60)).toHaveLength(3)
  const q = build(a, list[0]),
    s = active(q).shorts!
  expect(clock(s, 0)).toBe(s.candidate.segments[0].from)
  expect(clock(s, s.mapping[0].from!, true)).toBe(0)
  expect(clock(s, s.candidate.duration)).toBeNull()
  expect(s.criteria).toContain('%')
  const bad = structuredClone(list[0])
  bad.segments[0].rank = 99
  expect(() => build(a, bad)).toThrow('ranking')
  rank.snapshot[0].rank++
  expect(() => find(a)).toThrow('ranking')
})
test('analysis limits and strict IPC', () => {
  const { c, r } = source()
  const v = { version: 1, request: r, candidates: [c], jobs: [], options: r.options, selected: 0 }
  expect(shortState.parse(v).version).toBe(1)
  for (const patch of [
    { path: 'a' },
    { apiKey: 'external' },
    { duration: 200 },
    { fps: '27' },
    { weights: [1] },
    { width: 601 }
  ])
    expect(settings.safeParse(patch).success).toBe(false)
  expect(action.safeParse({ op: 'shortReport', ids: ['../a'] }).success).toBe(false)
  expect(action.safeParse({ op: 'shortSave', value: { ...v, candidates: Array(61).fill(c) } }).success).toBe(
    false
  )
  expect(() => source({ mode: 'Quiz' })).toThrow('quiz')
  expect(() => source({ mode: 'Ranking' })).toThrow('ranking')
  expect(() => source({ mode: 'Manual' })).toThrow('missing')
  expect(() => source({ weights: Array(8).fill(0) })).toThrow('duration')
  expect(() => source({ min: 45 })).toThrow('duration')
})
test('reject revised claims, unsafe margins, duplicate names and invalid scripts', () => {
  const { a, c, r } = source({ prefix: 'a:/', suffix: '?*', safe: [0.4, 0.1, 0.4, 0.1] })
  expect(nameFor(r.options, c, 1)).not.toMatch(/[?:/*]/)
  expect(quality(build(a, c)).errors).toContain('safe')
  const q = build(a, { ...c, title: '=test' })
  expect(summary([{ p: q, files: [] }])['Shorts_Candidate_List.csv']).toContain("'=test")
  c.segments[0].caption = '수치 35% 추가'
  expect(() => build(a, c)).toThrow('context')
  expect(() => build(a, { ...c, status: 'Rejected' })).toThrow('invalid')
})
test.each([
  [1920, 1080],
  [2100, 900],
  [640, 480],
  [1080, 1080],
  [1080, 1920],
  [3840, 2160],
  [320, 180]
])('fit and center %ix%i', (width, height) => {
  const clip = { transform: { ...initialTransform }, durationFrames: 900 } as TimelineClip
  const m = { type: 'video', metadata: { width, height } } as MediaAsset
  const x = section({ from: 0, to: 900 })
  transform(clip, m, x, settings.parse({ layout: 'Center' }), [], 30)
  expect(clip.transform.scaleX).toBeCloseTo(
    (100 * Math.max(width / 1080, height / 1920)) / Math.min(width / 1080, height / 1920)
  )
  transform(clip, m, x, settings.parse({ layout: 'Fit' }), [], 30)
  expect(clip.transform.scaleX).toBe(100)
})
test('subject movement, loss and lock', () => {
  const rgb = new Uint8Array(3888)
  expect(salient(rgb)).toBe(0.5)
  for (let j = 3; j < 12; j++) rgb.fill(225, 3 * (48 * j + 4), 3 * (48 * j + 11))
  expect(salient(rgb)).toBeLessThan(0.35)
  const t = tracker(
    settings.parse({
      regions: [{ kind: 'Face', x: 0.3, y: 0.5, w: 0.1, h: 0.15, locked: true, priority: 1 }]
    })
  )
  t.add(rgb, 0)
  t.add(new Uint8Array(3888), 30)
  expect(t.result[0].x).toBe(t.result[1].x)
  const points = smooth(
    [
      { frame: 0, x: 0.5, y: 0.5, confidence: 1 },
      { frame: 10, x: 0.9, y: 0.7, confidence: 1 },
      { frame: 20, x: 0, y: 0, confidence: 0 }
    ],
    settings.parse({ ahead: 0, speed: 0.1 }),
    30
  )
  expect(points[1].x).toBeLessThan(0.55)
  expect(points[1].x).toBe(points[2].x)
  expect(clamp(-1)).toBe(0)
})
test('analysis abort, no audio, stale media, too short', async () => {
  const ctl = new AbortController()
  const asset = { type: 'video', metadata: { duration: 41, hasAudio: false } } as MediaAsset
  const o = settings.parse({})
  let calls = 0
  await expect(
    scan(
      asset,
      o,
      30,
      async () => ({ data: new Uint8Array(3888), revision: String(++calls) }),
      ctl.signal,
      () => {}
    )
  ).rejects.toThrow('stale')
  asset.metadata.duration = 0.4
  await expect(
    scan(
      asset,
      o,
      30,
      async () => ({}),
      ctl.signal,
      () => {}
    )
  ).rejects.toThrow('duration')
  asset.metadata.duration = 10
  ctl.abort()
  await expect(
    scan(
      asset,
      o,
      30,
      async () => ({}),
      ctl.signal,
      () => {}
    )
  ).rejects.toThrow()
})
test('versioned templates and profiles cannot carry over approval', () => {
  expect(templates).toHaveLength(60)
  expect(new Set(templates.map((t) => t.name)).size).toBe(60)
  for (const t of templates) {
    expect(t.ko.length).toBeGreaterThan(0)
    const o = settings.parse({ ...t.patch, rights: true, source: 'reference' })
    expect(preset(o).rights).toBe(false)
  }
  expect(profile('Square').height).toBe(1080)
  expect(profile('Vertical 4K').width).toBe(2160)
  expect(profile('TikTok').safe).not.toEqual(profile('Square').safe)
})
test('checkpoint restarts in paused state and keeps source revision', () => {
  const { a, c, p } = source()
  const j = createJob(build(a, c).ai!.production!.creator!.request, revision(p))
  expect(restore({ ...j, state: 'Rendering' }).state).toBe('Paused')
  expect(restore({ ...j, state: 'Completed' }).state).toBe('Completed')
  expect(revision(projectSchema.parse(p))).toBe(j.revision)
})
