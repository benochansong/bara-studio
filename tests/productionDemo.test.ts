import { test, expect } from 'vitest'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { example } from './examplePipeline'
import { cards, labels } from './fixtures/productionCards'
import { phaseMedia } from './fixtures/phaseMedia'
import { master } from './productionMaster'
import { active, contentLength, projectSchema, type Project } from '../src/shared/project'
import { decode } from '../src/main/services/files'
import { applyNarrationPlan, createNarrationPlan } from '../src/shared/tts/plan'
import { narration } from '../src/shared/tts/model'
import { recognize } from '../src/shared/speech/transcript'
import { workerResult } from '../src/shared/speech/model'
import { preset } from '../src/shared/sync/model'
import { apply, analyze, build } from '../src/shared/sync/engine'
import { serialize, parseFile } from '../src/shared/subtitles/formats'
import { chapter, paragraph } from '../src/shared/script/chapters'
import { configure, prepare, allocate } from '../src/shared/production/prepare'
import { defaults, dimensions } from '../src/shared/production/model'
import { generate } from '../src/shared/storyboard/generate'
import { defaults as settings } from '../src/shared/storyboard/model'
import { analyze as readLines } from '../src/shared/storyboard/source'
import { template } from '../src/shared/titles/templates'
import { titleClip } from '../src/shared/titles/plan'
import { probe } from '../src/main/engine/probe'
const fp = resolve('resources/ffmpeg/win32-x64/ffprobe.exe')
const load = (file: string) => decode(readFileSync(resolve('test-output', file + '.barastudio'), 'utf8'))
function industrial(p: Project) {
  const src = load('BARA_IMAGE_38/Industrial')
  const media = src.mediaAssets[0]
  // Inspected illustration for this isolated render only. Preserve the original Review state.
  p.mediaAssets.push(media)
  p.ai = { v: 1, routes: [], versions: [], images: src.ai?.images }
  return media
}
async function assemble(p: Project, root: string, e: boolean) {
  const data = JSON.parse(readFileSync(join(root, 'Reports/Voice.json'), 'utf8')),
    d = narration.parse(data.d),
    raw = workerResult.parse(data.result)
  const end = e ? 1800 : 36000
  p.mediaAssets.push(...data.assets)
  const factory = e ? undefined : industrial(p)
  if (e) Object.assign(p.settings, { width: 1080, height: 1920 })
  const q = createNarrationPlan(p, d, { origin: 0, strategy: 'A1', captions: 'off', duck: false })
  q.timing = data.stamps
  const a = projectSchema.parse(applyNarrationPlan(p, q))
  const s = active(a),
    media = (name: string) => a.mediaAssets.find((m) => m.name === name)!.id
  s.transcript = recognize(
    a,
    { id: 'A1', kind: 'narration', from: 0, to: raw.duration, offset: 0 },
    data.options,
    raw
  )
  const c = preset(e ? 7 : 0)
  Object.assign(c, {
    master: 'fixed',
    target: end / 30,
    group: 'sentence',
    song: media('Calm Documentary.wav'),
    repeat: true,
    effects: true,
    event: 'title',
    sound: media('Digital Pop.wav'),
    highlight: true,
    volume: -22,
    fade: 0.35,
    transitionTime: e ? 0.15 : 0.24,
    imageMin: 2,
    imageMax: 16
  })
  const { blocks } = analyze(a, c)
  expect(blocks).toHaveLength(d.segments.length)
  const at = [0, 60, 270, 480, 690, 900, 1110]
  c.links = blocks.map(({ scene }, i) => {
    const n = d.segments[i].chapter,
      first = i === 0 || d.segments[i - 1].chapter !== n
    return {
      id: scene.id,
      start: first ? at[n] * 30 : undefined,
      assets: [i === 1 && factory ? factory.id : media('Plate' + i + '.png')],
      label: e
        ? ({ 2: '위치', 5: '힘', 8: '경로' } as Record<number, string>)[i]
        : first
          ? '0' + n + '   /   ' + labels[n]
          : undefined,
      musicDb: i % 3 === 0 ? -2 : 0
    }
  })
  const r = build({ p: a, config: c })
  expect(r.issues.filter((x) => x.level === 'critical').slice(0, 4)).toEqual([])
  expect(r.missing).toBe(0)
  const next = apply(a, r)
  expect(active(next).autoMix?.voiceRegions.length).toBeGreaterThan(0)
  expect(contentLength(active(next))).toBe(end)
  const reading = await master(next, end)
  console.log('Master', JSON.stringify(reading).slice(0, 270))
  return next
}
async function enrich(p: Project, a: boolean, e: boolean) {
  const s = active(p),
    d = s.narration!,
    end = e ? 60 : a ? 180 : 1200
  p.name =
    'BARA STUDIO — ' + (e ? 'AI Shorts Demo' : a ? 'AI Production Demo 03M' : 'Full Production Demo 20M')
  p.metadata.description = '편집 경로 검증용. 개념 그래픽 및 시험 미디어. 미확인 자료의 외부 공개 금지.'
  const k = defaults(
    e ? 8 : 3,
    e
      ? '60초로 알아보는 산업용 로봇'
      : a
        ? '미래를 바꾸는 5가지 산업 기술'
        : '미래 산업을 변화시키는 다섯 가지 기술'
  )
  Object.assign(k, { music: true, effects: true, target: end })
  const v = s.tracks.find((t) => t.id === 'V1')!.clips
  if (a) {
    const media = industrial(p)
    v[0].assetId = media.id
    v[0].name = media.name
    const title = template(1, '설명용 AI 이미지   ·   BARA STUDIO / SD 1.5')
    title.size = 32
    Object.assign(title.design.box, { y: 0.68, w: 0.78, x: 0.5 })
    s.tracks.find((t) => t.id === 'V3')!.clips.push(titleClip(title, 'V3', 190, 210))
  }
  const out = configure(p, k),
    doc = out.ai.writer!.draft
  doc.title = k.topic
  const lengths = e ? [60] : a ? [15, 30, 30, 30, 30, 30, 15] : [60, 210, 210, 210, 210, 210, 90]
  doc.chapters = lengths.map((target, i) => {
    const ch = chapter(e ? k.topic : labels[i])
    ch.target = target
    ch.fixed = true
    ch.paragraphs = d.segments.filter((x) => x.chapter === i).map((x) => paragraph(x.text, doc.settings))
    return ch
  })
  const opts = settings(e ? 'Shorts' : 'Industrial', end, 'ko')
  opts.mode = 'Marker'
  opts.markers = v.slice(1).map((x) => x.startFrame)
  const info = readLines(out, opts)
  info.end = end
  const b = generate(out, opts, info)
  expect(b.scenes).toHaveLength(v.length)
  for (const scene of b.scenes) {
    const h = scene.shots[0]
    h.frames = scene.end - scene.start
    scene.shots = [h]
    scene.footage = 'Illustration'
    h.review = 'Draft'
  }
  allocate(b, k)
  out.ai.storyboard = b
  const result = await prepare(out, [11, 13], [])
  console.log(
    'Assembly',
    b.total,
    b.lines.length,
    b.scenes.length,
    result.ai.visualPrompts?.docs.length,
    s.transitions?.length,
    s.captions?.tracks[0].cues.filter((c) => c.highlight).length,
    s.tracks.map((t) => [t.id, t.clips.length])
  )
  expect(result.ai.visualPrompts?.docs.length).toBe(e || a ? Math.round(v.length * 0.3) : 45)
  expect(b.total).toBe(end * 30)
  return projectSchema.parse(result)
}
for (const [i, id] of ['Production_Demo_03M', 'Full_Production_20M', 'AI_Shorts_60'].entries()) {
  const a = i === 0,
    e = i === 2,
    base = a ? 'test-output/Phase4' : 'test-output',
    root = resolve(base, id),
    dir = join(root, 'Media'),
    end = e ? 1800 : a ? 5400 : 36000
  test(
    'render ' + id,
    async () => {
      mkdirSync(dir, { recursive: true })
      if (!a) {
        const d = narration.parse(JSON.parse(readFileSync(join(root, 'Reports/Voice.json'), 'utf8')).d)
        phaseMedia(dir, false)
        cards(dir, e, d.segments)
      }
      const dims = dimensions(defaults(e ? 8 : 3))
      await example(
        id,
        () => {},
        [[id, { ...dims, fps: '30', crf: 19, speed: 'veryfast' }, end]],
        false,
        async (p) => {
          const data = a ? load(id + '/' + id) : await assemble(p, root, e)
          return enrich(data, a, e)
        },
        base
      )
      const saved = decode(readFileSync(join(root, id + '.barastudio'), 'utf8'))
      const out = join(root, 'Exports'),
        seq = active(saved),
        track = seq.captions!.tracks[0]
      for (const t of ['srt', 'vtt'] as const) {
        const text = serialize(track, t, saved.settings.frameRate),
          file = join(out, id + '.' + t)
        if (!existsSync(file)) writeFileSync(file, text, { flag: 'wx' })
        expect(
          parseFile(readFileSync(file, 'utf8'), t, track, saved.settings.frameRate).track.cues
        ).toHaveLength(track.cues.length)
      }
      const meta = await probe(fp, join(out, id + '.mp4'))
      expect(meta.streams.find((x) => x.type === 'video')).toMatchObject({ ...dims, frames: end })
      expect(meta.streams.find((x) => x.type === 'audio')).toMatchObject({ channels: 2, sample: 48000 })
      expect(meta.duration).toBeCloseTo(end / 30, 2)
    },
    10800000
  )
}
