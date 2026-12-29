import { test, expect } from 'vitest'
import { readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { decode, encode, rebase } from '../src/main/services/files'
import { newProject, initialTransform, active, contentLength } from '../src/shared/project'
import { context, request, type Context } from '../src/shared/shorts/context'
import { find } from '../src/shared/shorts/select'
import { build } from '../src/shared/shorts/compile'
import { frameCount, type Options, type Candidate } from '../src/shared/shorts/schema'
import { example } from './examplePipeline'
import { outputKey } from '../src/shared/production/pipeline'
import { focusImages } from '../src/shared/shorts/analyze'
const root = 'test-output/Shorts48'
const run = test.runIf(process.env.BARA_SHORTS === '1')
function original(name: string) {
  const id = 'OneClick_' + name
  return decode(readFileSync(join('test-output/OneClick47', id, '01_Project', id + '.barastudio'), 'utf8'))
}
async function deliver(a: Context, c: Candidate, id: string) {
  const opt = c.options ?? a.r.options
  const parent = /Motivational|DynamicCaption|Educational|VerticalReframe|AutoHighlight/.test(id)
    ? root + '/Reviewed'
    : /Offline|Educational|SubjectTracking|AutoHighlight|VerticalReframe/.test(id)
      ? root + '/Final'
      : root
  const dir = resolve(parent, id),
    file = join(dir, id + '.barastudio')
  const before = encode(a.p)
  const q = build(a, { ...c, status: 'Approved' }, id)
  expect(encode(a.p)).toBe(before)
  const seq = active(q),
    n = contentLength(seq)
  expect(n).toBe(frameCount(opt))
  if (/Motivational|DynamicCaption|VerticalReframe|AutoHighlight|Ranking|TOP/.test(id)) {
    const starts = (s: typeof seq) => s.tracks.find((t) => t.id === 'A1')!.clips.map((x) => x.startFrame)
    expect(starts(seq)).toEqual(seq.captions!.tracks[0].cues.map((x) => x.startFrame))
  }
  expect(seq.shorts!.revision).toBe(outputKey(q))
  expect(q.id).not.toBe(a.p.id)
  mkdirSync(dir, { recursive: true })
  if (!existsSync(file)) writeFileSync(file, encode(rebase(q, file)), { flag: 'wx' })
  const saved = decode(readFileSync(file, 'utf8'))
  expect(contentLength(active(saved))).toBe(n)
  expect(active(saved).shorts!.request.sourceRevision).toBe(a.r.sourceRevision)
  if (process.env.BARA_RENDER === '1')
    await example(
      id,
      () => {},
      [[id, { width: opt.width, height: opt.height, fps: '30', speed: 'veryfast', crf: 19 }, n]],
      false,
      undefined,
      parent
    )
}
const options: Partial<Options> = {
  rights: true,
  sample: true,
  count: 10,
  duration: 45,
  caption: 4,
  style: 3,
  hook: 4,
  graphicY: 0.402,
  captionY: 0.702
}
for (const mode of ['Ranking', 'Top3', 'Top10'] as const)
  run(
    'A ' + mode,
    async () => {
      const p = original('Career_TOP10')
      const a = context(p, request(p, { ...options, mode, duration: mode === 'Ranking' ? 45 : 60 }))
      const list = find(a)
      expect(list).toHaveLength(mode === 'Ranking' ? 10 : 1)
      for (let c of list) {
        const rank = c.segments[0].rank
        if (mode === 'Ranking' && rank === 1) {
          const one = context(p, request(p, { ...options, mode: 'Winner', duration: 60 }))
          c = { ...find(one)[0], options: one.r.options }
        }
        const id =
          mode === 'Ranking'
            ? 'Shorts_Ranking' + (rank === 1 ? '' : '_' + String(rank).padStart(2, '0'))
            : 'Shorts_' + mode.toUpperCase()
        if (process.env.BARA_ONLY && !id.match(new RegExp(process.env.BARA_ONLY))) continue
        await deliver(a, c, id)
      }
    },
    7200000
  )
import { probe, selectStream } from '../src/main/engine/probe'
import { inspectMedia, cacheKey } from '../src/main/media/analysis'
import { RhythmService } from '../src/main/services/rhythm'
import { scan } from '../src/shared/shorts/analyze'
const binary = resolve('resources/ffmpeg/win32-x64')
function persist(p: ReturnType<typeof newProject>, name: string) {
  const dir = resolve(root, 'Inputs'),
    file = join(dir, name + '.barastudio')
  mkdirSync(dir, { recursive: true })
  if (!existsSync(file)) writeFileSync(file, encode(rebase(p, file)), { flag: 'wx' })
  return decode(readFileSync(file, 'utf8'))
}
async function media(path: string) {
  const p = newProject('Shorts Source')
  const m = await inspectMedia(resolve(path)),
    meta = await probe(join(binary, 'ffprobe.exe'), m.absolutePath),
    v = selectStream(meta, 'video'),
    a = selectStream(meta, 'audio')
  Object.assign(m.metadata, {
    duration: meta.duration,
    width: v?.width,
    height: v?.height,
    hasAudio: !!a,
    channels: a?.channels ?? null,
    sampleRate: a?.sample ?? null,
    frameRate: 30,
    codec: v?.codec
  })
  m.preview = 'supported'
  p.mediaAssets.push(m)
  return { p, m }
}
run(
  'F offline',
  async () => {
    const { p, m } = await media(
      'test-output/OneClick47/OneClick_Motivational/Exports/OneClick_Motivational.mp4'
    )
    const s = active(p),
      source = active(original('Motivational'))
    s.captions = structuredClone(source.captions!)
    s.captions.tracks[0].sequenceId = s.id
    for (const t of ['A1', 'V1']) {
      const b = {
        id: crypto.randomUUID(),
        trackId: t,
        assetId: m.id,
        name: m.name,
        startFrame: 0,
        durationFrames: 16860,
        sourceInFrame: 0,
        sourceOutFrame: 16860,
        enabled: true,
        transform: { ...initialTransform },
        effects: [],
        keyframes: []
      }
      s.tracks
        .find((x) => x.id === t)!
        .clips.push(
          t === 'A1'
            ? { ...b, type: 'audio', audio: { gainDb: 0, muted: false, pan: 0, fadeIn: 0, fadeOut: 0 } }
            : { ...b, type: 'video' }
        )
    }
    s.markers = ['퇴근 후의 작은 계획', '달력에 남은 빈칸', '운동화를 꺼내는 밤'].map((name, i) => ({
      id: crypto.randomUUID(),
      frame: i * 900,
      name,
      durationFrames: 900
    }))
    const sourceProject = persist(p, 'Offline')
    const a = context(
      sourceProject,
      request(sourceProject, {
        mode: 'Chapter',
        layout: 'Fit',
        caption: 6,
        rights: true,
        style: 7,
        accent: '#ffcf91',
        source: '균형잡힌 성장 · 창작 예제',
        suspectBurn: true
      })
    )
    const rows = find(a)
    expect(rows).toHaveLength(3)
    for (const [i, c] of rows.entries()) await deliver(a, c, 'Shorts_Offline_00' + (i + 1))
  },
  3600000
)
run(
  'D education',
  async () => {
    const p = persist(newProject('산업안전 학습'), 'Education')
    const a = context(
      p,
      request(p, {
        mode: 'Quiz',
        title: '산업안전 퀴즈',
        style: 5,
        caption: 4,
        fontSize: 43,
        captionY: 0.68,
        accent: '#ffd568',
        duration: 60,
        source: '산업안전보건법 제36조 제1항 · 2026.12.08 시행 · 국가법령정보센터',
        quiz: {
          question: '사업장의 유해·위험 요인을 찾고 위험 수준을 판단해 개선하는 절차는?',
          options: ['재고 조사', '위험성평가', '근무표 작성'],
          answer: 1,
          verified: true,
          explanation: '위험을 찾아 크기를 판단하고, 위험을 줄이는 대책을 세워 실행하는 과정입니다.'
        }
      })
    )
    await deliver(a, find(a)[0], 'Shorts_Educational')
  },
  1800000
)
run(
  'E tracking',
  async () => {
    const seed = await media('test-output/Camera42/Source/Sensor.mp4'),
      p = persist(seed.p, 'Tracking'),
      m = p.mediaAssets[0]
    const r = request(p, {
      asset: m.id,
      rights: true,
      mode: 'Manual',
      duration: 30,
      layout: 'Subject',
      focusX: 0.26,
      focusY: 0.46,
      regions: [{ x: 0.26, y: 0.46, w: 0.12, h: 0.22, kind: 'Object', priority: 1, locked: false }],
      title: '이동 센서 추적',
      source: 'BARA · 42 모션 실험',
      smooth: 0.2,
      hold: 1,
      speed: 0.6,
      dead: 0.005,
      script: '주황색 센서의 위치를 따라가 보세요.'
    })
    const service = new RhythmService(async () => ({ path: m.absolutePath, revision: cacheKey(m) }))
    const analyze = () =>
      scan(
        m,
        r.options,
        30,
        (q) => service.handle(q, join(binary, 'ffmpeg.exe')),
        new AbortController().signal,
        () => {}
      )
    const first = await analyze(),
      reuse = await analyze()
    expect(first.tracking.length).toBeGreaterThan(400)
    expect(reuse.hits).toBe(first.blocks)
    expect(Math.max(...first.tracking.map((t) => t.x))).toBeGreaterThan(0.5)
    const a = context(p, r, first)
    await deliver(a, find(a)[0], 'Shorts_SubjectTracking')
    const file = join(root, 'Tracking.json')
    if (!existsSync(file))
      writeFileSync(file, JSON.stringify({ first, reused: reuse.elapsed, hits: reuse.hits }), { flag: 'wx' })
  },
  1800000
)
run(
  'E data',
  async () => {
    const p = original('DataVideo')
    const a = context(
      p,
      request(p, { mode: 'Data', duration: 30, sample: true, caption: 0, source: '가상 기업 · 2000–2025' })
    )
    await deliver(a, find(a)[0], 'Shorts_DataVisualization')
  },
  1800000
)
run(
  'B motivation',
  async () => {
    const p = original('Motivational')
    const service = new RhythmService(async (id) => {
      const m = p.mediaAssets.find((x) => x.id === id)!
      return { path: m.absolutePath, revision: cacheKey(m) }
    })
    const focus = await focusImages(
      p.mediaAssets,
      (q) => service.handle(q, join(binary, 'ffmpeg.exe')),
      new AbortController().signal
    )
    expect(Object.values(focus)).toHaveLength(2)
    expect(Math.max(...Object.values(focus))).toBeLessThan(0.4)
    for (const [mode, count] of [
      ['Sentence', 3],
      ['Quote', 2],
      ['Summary', 1]
    ] as const) {
      const a = context(
        p,
        request(p, {
          mode,
          count,
          style: 6,
          accent: '#ffcf91',
          pace: 0,
          rights: true,
          caption: mode === 'Quote' ? 18 : 4,
          duration: mode === 'Quote' ? 40 : 60,
          hook: 10,
          end: 2,
          title: '작은 습관이 인생을 바꾸는 이유',
          layout: 'Subject'
        }),
        { focus, boundaries: [], energy: [], beats: [], tracking: [], hits: 0, blocks: 2, elapsed: 0 }
      )
      const set = find(a)
      expect(set).toHaveLength(count)
      if (mode === 'Sentence') await deliver(a, set[0], 'Shorts_Motivational')
      if (mode === 'Quote') await deliver(a, set[1], 'Shorts_DynamicCaption')
    }
  },
  3600000
)
run(
  'C documentary',
  async () => {
    const p = original('Documentary')
    for (const mode of ['Highlights', 'Summary', 'Trailer'] as const) {
      const a = context(
        p,
        request(p, {
          mode,
          count: 3,
          duration: 30,
          style: 4,
          caption: 4,
          title: '미래를 바꾸는 산업 기술',
          layout: 'Fit',
          rights: true,
          sample: true,
          source: 'BARA · 기술 다큐멘터리 예제'
        })
      )
      const set = find(a)
      expect(set.length).toBeGreaterThan(0)
      if (mode === 'Highlights') await deliver(a, set[0], 'Shorts_AutoHighlight')
      if (mode === 'Trailer') await deliver(a, set[0], 'Shorts_VerticalReframe')
    }
  },
  3600000
)

run(
  'G actual 4K, rotated, VFR, low resolution and scene cuts',
  async () => {
    const ffmpeg = join(binary, 'ffmpeg.exe')
    const source = 'test-output/Editing46/Source/Scenes.mp4'
    const turned = resolve(root, 'Inputs', 'Display90.mp4')
    mkdirSync(resolve(root, 'Inputs'), { recursive: true })
    if (!existsSync(turned)) {
      const { execFileSync } = await import('node:child_process')
      execFileSync(
        ffmpeg,
        [
          '-v',
          'error',
          '-display_rotation:v:0',
          '90',
          '-i',
          source,
          '-map',
          '0:v:0',
          '-c',
          'copy',
          '-n',
          turned
        ],
        { windowsHide: true }
      )
    }
    const measurements = []
    for (const path of [
      source,
      turned,
      'test-output/Editing46/Source/VFR.mp4',
      'test-output/BARA_STUDIO_4K_TEST/Exports/BARA_STUDIO_4K_TEST.mp4'
    ]) {
      const { p, m } = await media(path)
      const meta = await probe(join(binary, 'ffprobe.exe'), m.absolutePath),
        video = selectStream(meta, 'video')!
      if (path === turned) expect(Math.abs(video.rotation)).toBe(90)
      if (path.includes('VFR')) expect(video.rate).not.toEqual(video.average)
      if (path.includes('4K')) expect(video.width).toBe(3840)
      const service = new RhythmService(async () => ({ path: m.absolutePath, revision: cacheKey(m) }))
      const r = request(p, { asset: m.id, rights: true, min: 2, duration: 15, threshold: 0, layout: 'Fit' })
      const data = await scan(
        m,
        r.options,
        30,
        (q) => service.handle(q, ffmpeg),
        new AbortController().signal,
        () => {}
      )
      expect(data.tracking.length).toBeGreaterThan(20)
      const a = context(p, r, data),
        c = find(a)
      expect(c.length).toBeGreaterThan(0)
      expect(contentLength(active(build(a, c[0])))).toBe(450)
      measurements.push({
        width: video.width,
        height: video.height,
        rotation: video.rotation,
        rate: video.rate,
        average: video.average,
        samples: data.tracking.length,
        boundaries: data.boundaries,
        blocks: data.blocks,
        ms: data.elapsed
      })
    }
    const file = join(root, 'AnalysisG.json')
    if (!existsSync(file)) writeFileSync(file, JSON.stringify(measurements, null, 2), { flag: 'wx' })
  },
  240000
)
