import { digest } from '../../src/shared/duck/model'
import { test, expect } from 'vitest'
import { active, contentLength, type Project } from '../../src/shared/project'
import { encode, decode } from '../../src/main/services/files'
import { preset, all, settings, type Config } from '../../src/shared/sync/model'
import { apply, build, analyze } from '../../src/shared/sync/engine'
import { base } from '../../src/shared/sync/draft'
import { speed } from '../../src/shared/sync/visual'
import { hits, nearest } from '../../src/shared/sync/timing'
import { emptyBook, makeCue } from '../../src/shared/subtitles/model'
import { balanced, type Result } from '../../src/shared/speech/model'
import { recognize } from '../../src/shared/speech/transcript'
import { record, navigate } from '../../src/renderer/src/history/core'
import { defaults, startHistory } from '../../src/renderer/src/history/model'
import { p as initial, clips } from './historyFixture'
function setup(duration = 9, n = 1, index = 0) {
  const p = structuredClone(initial)
  p.scriptScenes = Array.from({ length: n }, (_, i) => ({
    id: 'L' + i,
    script: '반도체 기술 ' + (i + 1),
    durationFrames: 300
  }))
  Object.assign(p.mediaAssets[0].metadata, { duration, hasAudio: false })
  p.mediaAssets[2].metadata.duration = 0.5
  const config = preset()
  config.links = analyze(p, config).blocks.map(({ scene }) => ({
    id: scene.id,
    assets: [p.mediaAssets[index].id]
  }))
  return { p, config }
}
const cues = (p: Project) => active(p).captions!.tracks[0].cues
const make = (duration = 9, patch: Partial<Config> = {}) => {
  const { p, config } = setup(duration)
  return build({ p, config: { ...config, ...patch } })
}
test('9 seconds of silent footage follow 10 seconds at 0.90×', () => {
  const q = make()
  expect(clips(q.result)[0]).toMatchObject({
    durationFrames: 300,
    playbackRate: 0.9,
    sourceSeconds: { start: 0, end: 9 }
  })
  expect(q.missing).toBe(0)
})
test('15 seconds trimmed around chosen focus', () => {
  const req = setup(15)
  req.config.links[0].focus = 14
  expect(clips(build(req).result)[0].sourceSeconds).toEqual({ start: 5, end: 15 })
})
test('Shortage is reported and no unrelated footage is used', () => {
  const q = make(7)
  expect(q.missing).toBe(90)
  expect(q.issues.some((x) => x.code === 'gap')).toBe(true)
  expect(clips(q.result)).toHaveLength(1)
})
test('Optional hold and loop use real handles', () => {
  expect(clips(make(7, { hold: 3 }).result)[1].holdMode).toBe('replace')
  expect(clips(make(7, { loop: true }).result).map((a) => a.durationFrames)).toEqual([210, 90])
})
test.each([
  [7, 1],
  [9, 0.9],
  [10, 1],
  [11, 1.1],
  [14, 1]
])('Allowed speed for %s seconds', (span, expected) => {
  expect(speed(preset(), span, 10, false)).toBe(expected)
  expect(speed(preset(), span, 10, true)).toBe(1)
})
test('Preserve dialogue, original speed, interview shots', () => {
  const req = setup()
  req.p.mediaAssets[0].metadata.hasAudio = true
  expect(build(req).missing).toBe(30)
  expect(make(9, { speed: 'original' }).missing).toBe(30)
  expect(make(9, { preset: 8 }).missing).toBe(30)
})
test('Image spans scene and camera is attached', () => {
  const q = build(setup(10, 1, 1))
  expect(clips(q.result)[0].durationFrames).toBe(300)
  expect(clips(q.result)[0].camera).toBeDefined()
})
test('Linked V1 extension consumes real handles and keeps original identity', () => {
  const req = setup(15)
  req.config.useVideo = true
  clips(req.p).push({
    ...base('V1', 'own', 'source', 0, 201),
    assetId: req.p.mediaAssets[0].id,
    type: 'video'
  })
  const q = build(req)
  expect(q.ops.find((x) => x.type === 'ExtendClip')).toBeDefined()
  expect(clips(q.result)[0]).toMatchObject({ id: 'own', durationFrames: 300 })
  expect(clips(req.p)[0].durationFrames).toBe(201)
})
test('Manual keys cannot be stretched or discarded', () => {
  const req = setup(15)
  req.config.useVideo = true
  const a = {
    ...base('V1', 'own', 'source', 0, 200),
    assetId: req.p.mediaAssets[0].id,
    type: 'video' as const,
    keyframes: [{ frame: 10, property: 'x', value: 32 }]
  }
  clips(req.p).push(a)
  const q = build(req)
  expect(clips(q.result)[0]).toMatchObject(a)
  expect(q.issues.some((x) => x.code === 'protected')).toBe(true)
  expect(() => apply(req.p, q)).toThrow()
})
function speech(p: Project, n = 1, phrase = '오천만 원 반도체') {
  const r: Result = {
    parts: Array.from({ length: n }, (_, i) => ({
      start: i * 1.2 + 0.1,
      end: i * 1.2 + 1.15,
      log: null,
      silence: null,
      text: phrase,
      words: phrase.split(' ').map((w, j) => ({
        text: ' ' + w,
        start: i * 1.2 + 0.1 + j * 0.1,
        end: i * 1.2 + 0.18 + j * 0.1,
        confidence: 0.95
      }))
    })),
    language: 'ko',
    probability: 0.98,
    version: 'fixture',
    identity: 'fixture',
    duration: 1.2 * n,
    spans: [[0, 1.2 * n]],
    metrics: { hits: 0, total: 1, precision: 'int8', device: 'cpu', seconds: 1, load: 0, cpu: 1, peak: 1 }
  }
  active(p).transcript = recognize(
    p,
    { id: 'A1', kind: 'narration', from: 0, to: r.duration, offset: 0 },
    balanced,
    r
  )
}
test('Exact speech bounds, natural timing, word emphasis and clamp', () => {
  const { p, config } = setup()
  speech(p, 2)
  config.highlight = true
  const q = build({ p, config })
  expect(cues(q.result)[0].startFrame).toBe(1)
  expect(cues(q.result)[0].endFrame).toBe(15)
  const clamped = build({ p, config: { ...config, tail: 1200, lead: 900 } })
  expect(cues(clamped.result)[0].endFrame).toBe(cues(clamped.result)[1].startFrame)
  expect(cues(q.result)[0].wordTimings?.[0].startTime).toBe(0.1)
  expect(cues(q.result)[0].highlight?.mode).toBe('current')
  const exact = build({ p, config: { ...config, lead: 0, tail: 0 } })
  expect(cues(exact.result)[0]).toMatchObject({ startFrame: 3, endFrame: 11 })
})
test.each(['5,000만 원', '5천만 원', '오천만 원'])('Korean keyword normalized to word times · %s', (term) => {
  const { p, config } = setup()
  speech(p)
  const { blocks } = analyze(p, config)
  expect(hits(blocks[0], [term], p.settings.frameRate, 48000)[0]).toMatchObject({
    start: 3,
    estimated: false
  })
})
test('Manual text is retained with retiming, locked cues stop approval', () => {
  const { p, config } = setup()
  speech(p)
  const s = active(p)
  s.captions = emptyBook(s)
  cues(p).push(makeCue('S1', '직접 만든 문장', 5, 22))
  config.subtitle = 'timing'
  const q = build({ p, config })
  expect(cues(q.result)[0]).toMatchObject({ text: '직접 만든 문장', startFrame: 1, generated: false })
  cues(p)[0].locked = true
  expect(() => apply(p, build({ p, config }))).toThrow()
})
test('Scene, topic and pause strategies; manual boundary and beat window', () => {
  const { p, config } = setup(9, 3, 1)
  config.group = 'pause'
  expect(analyze(p, config).blocks).toHaveLength(1)
  config.links[1].start = 289
  expect(analyze(p, config).blocks[1].scene.start).toBe(289)
  expect(nearest([{ at: 210, strong: true }], 208, 3)).toBe(210)
  expect(nearest([{ at: 210, strong: true }], 201, 3)).toBe(201)
})
test('Transition duration is bounded and cuts leave voice length unchanged', () => {
  const q = build(setup(10, 3, 1))
  expect(active(q.result).transitions?.map((x) => x.durationFrames)).toEqual([12, 12])
  expect(contentLength(active(q.result))).toBe(900)
})
test('Effect cooldown and allowed music loop', () => {
  const req = setup(10, 3, 1),
    id = req.p.mediaAssets[2].id
  Object.assign(req.config, { song: id, sound: id, event: 'scene', repeat: true, effects: true, minGap: 11 })
  const q = build(req)
  expect(clips(q.result, 'A3')).toHaveLength(2)
  expect(clips(q.result, 'A2')).toHaveLength(60)
  expect(q.issues.some((x) => x.code === 'sound')).toBe(true)
  expect(clips(q.result, 'A2').at(-1)?.startFrame).toBe(885)
})
test('Counters and graphs only use explicit values', () => {
  const req = setup()
  Object.assign(req.config, { counter: true, chart: 'bar' })
  req.config.links[0].label = '25%'
  const face = (p: Project) => {
    const a = clips(p, 'V4')[0]
    if (a.type === 'text') return a.text.design
  }
  expect(face(build(req).result)?.counter?.to).toBe('25')
  req.config.values = [3, 2, 4]
  expect(face(build(req).result)?.graphic.chart?.values).toEqual([3, 2, 4])
})
test('Motion shifts with keyword offset', () => {
  const req = setup()
  req.config.terms = '반도체'
  const a = build(req)
  req.config.offset = 500
  expect(clips(build(req).result, 'V4')[0].startFrame - clips(a.result, 'V4')[0].startFrame).toBe(15)
})
test('All ten presets validate; a fixed shorter duration cannot cut a voice', () => {
  for (let i = 0; i < 10; i++) expect(settings.safeParse(preset(i)).success).toBe(true)
  const q = make(10, { master: 'fixed', target: 9 })
  expect(q.issues.some((x) => x.code === 'target' && x.level === 'critical')).toBe(true)
})
test('Partial regeneration retains earlier scenes and the same subtitle track', () => {
  const { p, config } = setup(9, 3, 1)
  const first = apply(p, build({ p, config })),
    s = active(first).sync!
  config.links[1].label = 'Second'
  const second = apply(
    first,
    build({ p: first, config, scope: { ...all, mode: 'selected', ids: [s.scenes[1].id] } })
  )
  expect(active(second).captions!.tracks).toHaveLength(1)
  expect(cues(second)).toEqual(cues(first))
  expect(clips(second)[0]).toEqual(clips(first)[0])
  expect(clips(second, 'V4')).toHaveLength(1)
  expect(active(second).markers.map((x) => x.id)).toEqual(active(first).markers.map((x) => x.id))
})
test('Ripple by 90 frames, preserve-total conflict and fixed marker', () => {
  const req = setup(9, 3, 1)
  const p = apply(req.p, build(req)),
    ids = [req.config.links[1].id]
  p.scriptScenes[1].durationFrames += 90
  const args = { p, config: req.config, scope: { ...all, mode: 'ripple' as const, ids } }
  const next = apply(p, build(args))
  expect(clips(next)[2].startFrame).toBe(690)
  expect(cues(next)[2].startFrame).toBe(690)
  expect(() => apply(p, build({ ...args, scope: { ...all, mode: 'preserve' } }))).toThrow()
  req.config.pins = [600]
  expect(build(args).issues.some((v) => v.code === 'pin')).toBe(true)
})
test('Locked tracks, offline media at plan or commit and rollback', () => {
  const req = setup(),
    backup = structuredClone(req.p),
    q = build(req),
    offline = [req.p.mediaAssets[0].id]
  expect(() => apply(req.p, q, offline)).toThrow()
  expect(build({ ...req, offline }).issues.some((a) => a.code === 'offline')).toBe(true)
  expect(req.p).toEqual(backup)
  active(req.p).tracks.find((t) => t.id === 'V1')!.locked = true
  expect(() => apply(req.p, build(req))).toThrow()
})
test('One undo / redo, round trip, no duplicate application', () => {
  const { p, config } = setup(10, 3, 1),
    q = build({ p, config }),
    next = apply(p, q)
  expect(() => apply(next, q)).toThrow()
  const reopened = decode(encode(next))
  const second = apply(reopened, build({ p: reopened, config }))
  expect(cues(second)).toEqual(cues(next))
  expect(clips(second)).toEqual(clips(next))
  const h = record(startHistory(p), p, next, { type: 'edit', label: 'autoSync' }, defaults)
  const undo = navigate(h, next, 0)!
  expect(undo.project).toEqual(p)
  expect(navigate(undo.history, p, 1)!.project).toEqual(next)
})
test('Changed or tampered plan cannot publish a partial edit', () => {
  const req = setup(),
    q = build(req)
  clips(q.result)[0].name = 'Changed'
  expect(() => apply(req.p, q)).toThrow()
  const r = build(req)
  req.p.scriptScenes[0].script = 'updated'
  expect(() => apply(req.p, r)).toThrow()
})
test('Hand edited generated subtitle remains protected', () => {
  const req = setup(),
    p = apply(req.p, build(req))
  cues(p)[0].text = 'Protected'
  expect(() => apply(p, build({ p, config: req.config }))).toThrow()
  expect(cues(p)[0].text).toBe('Protected')
})
test.each([
  [24000, 1001],
  [24, 1],
  [25, 1],
  [30000, 1001],
  [30, 1],
  [50, 1],
  [60000, 1001],
  [60, 1]
])('No cumulative rounding over 20 minutes · %s/%s', (num, den) => {
  const { p, config } = setup(10, 1)
  p.settings.frameRate = { num, den }
  p.scriptScenes = Array.from({ length: 1200 }, (_, i) => ({
    id: 'f' + i,
    script: '구간',
    durationFrames: Math.round(((i + 1) * num) / den) - Math.round((i * num) / den)
  }))
  const { blocks, total } = analyze(p, config)
  expect(Math.abs(total - Math.round((1200 * num) / den))).toBeLessThanOrEqual(1)
  expect(blocks.every((b, i) => Math.abs(b.scene.start - Math.round((i * num) / den)) <= 1)).toBe(true)
})

test('Manual ducking state remains intact', () => {
  const { p, config } = setup(10)
  const a = p.mediaAssets[2]
  a.metadata.duration = 10
  clips(p, 'A1').push({
    ...base('A1', 'take', 'narration', 0, 300),
    type: 'audio',
    assetId: a.id,
    audio: { gainDb: 0, muted: false, pan: 0 }
  })
  config.song = a.id
  const next = apply(p, build({ p, config }))
  const s = active(next)
  expect(s.autoMix).toBeDefined()
  s.sync!.owned = s.sync!.owned.filter((x) => x.kind !== 'mix')
  const q = build({ p: next, config })
  expect(q.issues.some((x) => x.code === 'duck')).toBe(true)
  expect(active(q.result).autoMix).toEqual(s.autoMix)
})
test('Estimated timing yields to registered narration; no arbitrary video', () => {
  const { p, config } = setup()
  config.links = []
  config.narrative = p.mediaAssets[2].id
  const q = build({ p, config })
  expect(q.end).toBe(15)
  expect(clips(q.result, 'A1')).toHaveLength(1)
  expect(clips(q.result)).toHaveLength(0)
})
test('20 min synthetic load · 200 videos 300 images 1000 subtitles 500 graphics 200 audio 10000 words', () => {
  const { p, config } = setup(10)
  p.mediaAssets[2].metadata.duration = 6
  for (let i = 0; i < 200; i++)
    clips(p, 'A1').push({
      ...base('A1', 'n' + i, 'voice', i * 180, 180),
      type: 'audio',
      assetId: p.mediaAssets[2].id,
      audio: { gainDb: 0, muted: false, pan: 0 }
    })
  speech(p, 1000, '일 이 삼 사 오 육 칠 팔 구 십.')
  Object.assign(config, {
    group: 'duration',
    interval: 2.4,
    target: 1200,
    transition: 0,
    camera: -1,
    duck: false,
    links: []
  })
  const { blocks } = analyze(p, config)
  config.links = blocks.map(({ scene }, i) => ({
    id: scene.id,
    assets: [p.mediaAssets[i < 200 ? 0 : 1].id],
    label: '설명 ' + (i + 1)
  }))
  const rss = process.memoryUsage().rss
  const q = build({ p, config })
  expect(q.issues.filter((x) => x.level === 'critical').slice(0, 2)).toEqual([])
  const next = apply(p, q)
  expect(clips(next).filter((x) => x.type === 'video')).toHaveLength(200)
  expect(clips(next).filter((x) => x.type === 'image')).toHaveLength(300)
  expect(cues(next)).toHaveLength(1000)
  expect(clips(next, 'V4')).toHaveLength(500)
  expect(q.end).toBe(36000)
  expect(cues(next).flatMap((a) => a.wordTimings ?? [])).toHaveLength(10000)
  const selected = build({ p: next, config, scope: { ...all, mode: 'selected', ids: [q.scenes[250].id] } })
  const size = Buffer.byteLength(encode(next))
  console.log('Sync load', {
    full: q.elapsed,
    selected: selected.elapsed,
    rss: process.memoryUsage().rss - rss,
    size
  })
  expect(size).toBeLessThan(16 * 1024 * 1024)
  expect(selected.issues.filter((x) => x.level === 'critical').slice(0, 2)).toEqual([])
}, 120000)

test('User-selected voice and script keep the same scene ID and duration on regeneration', () => {
  const { p, config } = setup(10, 3)
  const m = p.mediaAssets[2]
  m.metadata.duration = 6
  config.narrative = m.id
  const first = apply(p, build({ p, config }))
  const next = build({ p: first, config })
  expect(next.scenes.map((s) => s.start)).toEqual([0, 60, 120])
  expect(cues(next.result).map((c) => c.text)).toEqual(p.scriptScenes.map((a) => a.script))
  expect(next.issues.filter((x) => x.level === 'critical')).toEqual([])
  expect(clips(next.result, 'A1')).toEqual(clips(first, 'A1'))
})
test('Low confidence grid is ignored, manual BPM is explicit and scene trims use local audio samples', () => {
  const { p, config } = setup(10, 2, 1)
  const m = p.mediaAssets[2]
  m.metadata.duration = 20
  config.song = m.id
  config.beatMarkers = true
  config.grid = {
    id: m.id,
    modifiedAt: String(m.modifiedAt),
    confidence: 0.1,
    bpm: 125,
    energy: 1,
    onsets: 4,
    beats: [{ at: 1, strong: true, confidence: 1 }],
    sections: []
  }
  config.links[1].musicDb = -5
  expect(analyze(p, config).beats).toHaveLength(0)
  config.bpm = 120
  expect(analyze(p, config).beats[1].at).toBe(15)
  const q = build({ p, config })
  const music = clips(q.result, 'A2')[0]
  if (music.type !== 'audio') throw Error()
  expect(music.audio.edit?.points?.at(-1)).toMatchObject({ sample: 480000, valueDb: -5 })
})
test('Video master preserves V1 duration. Turning off subtitle generation preserves existing cues', () => {
  const { p, config } = setup(10, 1, 1)
  const first = apply(p, build({ p, config }))
  config.master = 'video'
  config.subtitle = 'off'
  const second = apply(first, build({ p: first, config }))
  expect(clips(second)).toEqual(clips(first))
  expect(cues(second)).toEqual(cues(first))
})
test('Lock conflicts cannot be cleared by mutating plan issues', () => {
  const req = setup()
  active(req.p).tracks.find((t) => t.id === 'V1')!.locked = true
  const q = build(req)
  q.issues = []
  expect(() => apply(req.p, q)).toThrow('stale')
})

test('Subtitle-only refresh leaves a manually adjusted camera and other media intact', () => {
  const { p, config } = setup(10, 2, 1)
  config.links[0].label = 'Testing'
  const next = apply(p, build({ p, config }))
  clips(next)[0].transform.x = 70
  const only = build({ p: next, config, scope: { ...all, only: 'subtitle' } })
  expect(clips(apply(next, only))).toEqual(clips(next))
  expect(only.ops.filter((x) => x.track === 'V1')).toHaveLength(0)
  expect(active(only.result).markers).toEqual(active(next).markers)
  expect(() => apply(next, build({ p: next, config }))).toThrow()
})

test('Media duration updated between preview and approval requires a fresh reviewed plan', () => {
  const req = setup(9)
  const first = build(req)
  const fresh = structuredClone(req)
  fresh.p.mediaAssets[0].metadata.duration = 10
  expect(() => apply(fresh.p, first)).toThrow('stale')
  expect(clips(fresh.p)).toHaveLength(0)
  const second = build(fresh)
  expect(second.revision).not.toBe(first.revision)
  expect(clips(apply(fresh.p, second))[0].sourceSeconds).toEqual({ start: 0, end: 10 })
})

test('Recalculating existing sync leaves unchanged caption layout from an earlier release intact', () => {
  const req = setup(10)
  const p = apply(req.p, build(req))
  const c = cues(p)[0]
  c.metadata = { ...c.metadata, lineBreaks: [2, 5] }
  const item = active(p).sync!.owned.find((v) => v.kind === 'cue' && v.id === c.id)!
  item.hash = digest(c)
  const result = apply(p, build({ p, config: req.config }))
  expect(cues(result)[0].metadata?.lineBreaks).toEqual([2, 5])
})
