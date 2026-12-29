import { test, expect } from 'vitest'
import { mkdir, readFile, writeFile, copyFile, stat } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join, resolve } from 'node:path'
import { example } from './examplePipeline'
import { active, newProject, type Project } from '../src/shared/project'
import { decode, encode } from '../src/main/services/files'
import { generate } from '../src/shared/storyboard/generate'
import { defaults } from '../src/shared/storyboard/model'
import { analyze } from '../src/shared/storyboard/source'
import { sources } from '../src/shared/visualPrompt/direction'
import { clean, empty } from '../src/shared/stock/model'
import { local } from '../src/shared/stock/search'
import { link, segment, credits, plan, coverage } from '../src/shared/stock/plan'
import { overlay } from '../src/shared/stock/credits'
import { bridge, commit } from '../src/renderer/src/storyboard/bridge'
import { makeCue, emptyBook } from '../src/shared/subtitles/model'
import { ranges, validateFile } from '../src/main/stock/download'
import { probe } from '../src/main/engine/probe'
import { run } from '../src/main/engine/runner'
const id = 'BARA_STOCK_39',
  root = resolve('test-output', id),
  dir = join(root, 'Media')
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
  fp = resolve('resources/ffmpeg/win32-x64/ffprobe.exe')
const signal = () => AbortSignal.timeout(180000)
const clip = ['Motion1.mp4', 'Field2.png', 'Motion3.mp4', 'Study.png', 'Field4.png', 'Motion5.mp4']
const captions = [
  '움직임을 따라 화면을 살펴봅니다.',
  '한 장의 이미지로 시선을 잠시 멈춥니다.',
  '다음 장면은 영상의 일부 구간입니다.',
  '서재는 AI로 만든 설명용 이미지입니다.',
  '사진에 천천히 움직임을 더합니다.',
  '영상과 이미지의 출처를 함께 확인합니다.'
]
function setup(p: Project, text: string, seconds: number, count: number) {
  const k = {
    ...defaults('Documentary', seconds, 'ko'),
    input: 'Direct' as const,
    mode: 'Fixed' as const,
    min: 1,
    avg: seconds / count,
    max: seconds / count,
    count: 0
  }
  const board = generate(p, k, analyze(p, k, text))
  expect(board.scenes).toHaveLength(count)
  for (const scene of board.scenes) {
    const first = scene.shots[0]
    first.frames = scene.end - scene.start
    scene.shots = [first]
  }
  p.ai = { v: 1, versions: [], routes: [], storyboard: board, stock: empty() }
  return board
}
const load = async (name: string) => decode(await readFile(join(root, name + '.barastudio'), 'utf8'))
async function copy(path: string, name: string) {
  try {
    await copyFile(path, join(dir, name), constants.COPYFILE_EXCL)
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
  }
}
test('C stock timeline with real local clips, speech, AI, captions and citation', async () => {
  await mkdir(dir, { recursive: true })
  const image = decode(await readFile('test-output/BARA_IMAGE_38/study.barastudio', 'utf8'))
  const study = image.ai!.images!.results[0]
  const voice = decode(
    await readFile('test-output/Production_Demo_03M/Production_Demo_03M.barastudio', 'utf8')
  ).mediaAssets.find((a) => a.name === 'Narration.wav')
  await copy(voice?.absolutePath ?? 'test-output/Production_Demo_03M/Exports/Narration.wav', 'Voice.wav')
  for (const name of clip)
    await copy(
      name === 'Study.png'
        ? image.mediaAssets.find((a) => a.id === study.media)!.absolutePath
        : 'test-output/Production_Demo_03M/Media/' + name,
      name
    )
  await example(
    id,
    (put) => put('Voice', 'A1', 0, 60),
    [['Stock39', { width: 1920, height: 1080 }, 1800]],
    false,
    (p) => {
      p.name = 'BARA STUDIO — Stock Timeline Render Test'
      const b = setup(p, captions.join('\n'), 60, 6)
      const media = p.mediaAssets.find((a) => a.name === 'Study.png')!
      p.mediaAssets = p.mediaAssets.slice()
      media.id = study.media
      media.source.type = 'aiGenerated'
      const lib = structuredClone(image.ai!.images!)
      lib.jobs[0].project = p.id
      lib.jobs[0].board = ''
      lib.jobs[0].shot = ''
      lib.jobs[0].scene = ''
      p.ai!.images = lib
      for (const [i, s] of b.scenes.entries()) {
        const h = s.shots[0]
        h.motion = i % 2 ? 'Slow Zoom In' : 'Static'
        h.transition = i === 4 ? 'Cross Dissolve' : 'Cut'
        h.fade = 0.4
      }
      for (const [i, name] of clip.entries()) {
        const v = sources(p.ai!.storyboard!)[i],
          x = local(p, []).find((x) => x.title === name)!
        x.license.state = 'Confirmed for Intended Use'
        x.license.checked = Date.now()
        x.license.notes = 'Internal BARA test only'
        x.creator = name === 'Study.png' ? 'BARA STUDIO · SD 1.5' : 'BARA STUDIO · ' + name
        const sel = segment(p, x, v)
        if (x.duration) {
          sel.start = 2
          sel.end = 12
        }
        p = link(p, v, clean(x), sel, [])
      }
      const a = commit(
        p,
        bridge(p, p.ai!.storyboard!, { mode: 'Add Selection', ids: b.scenes.map((x) => x.id) })
      )
      expect(coverage(a, [])?.placed).toBe(1800)
      expect(credits(a)).toHaveLength(6)
      const q = overlay(a),
        s = active(q)
      s.captions = emptyBook(s)
      const tr = s.captions.tracks[0]
      tr.cues = captions.map((text, i) => makeCue(tr.id, text, i * 300 + 10, i * 300 + 245))
      console.log(
        'TRACKS',
        s.tracks.map((t) => [t.id, t.clips.length]),
        s.transitions?.length
      )
      return q
    }
  )
  const p = await load(id),
    file = join(root, 'Exports', 'Stock39.mp4')
  const out = await probe(fp, file, signal())
  expect(out.duration).toBeCloseTo(60, 1)
  expect(out.streams.find((s) => s.type === 'video')).toMatchObject({ width: 1920, height: 1080 })
  expect(out.streams.find((s) => s.type === 'audio')).toMatchObject({ channels: 2, sample: 48000 })
  expect(
    active(p)
      .tracks.flatMap((t) => t.clips)
      .filter((c) => c.type === 'video')
      .every((c) => c.sourceSeconds?.start === 2)
  ).toBe(true)
  expect(await validateFile(file, true, ff, fp, signal())).toBe('mp4')
  console.log('RANGES', await ranges(file, ff, 60, 7, [[0, 12]], signal()))
  for (const n of [1, 31, 59.9])
    await run(ff, [
      '-v',
      'error',
      '-ss',
      String(n),
      '-i',
      file,
      '-vf',
      'scale=560:-2',
      '-frames:v',
      '1',
      '-y',
      join(root, 'Frame-' + n + '.png')
    ])
}, 1200000)

test('A/B career and technology plans without fabricated media', async () => {
  await mkdir(root, { recursive: true })
  const src = await load(id)
  for (const [i, n] of [120, 150].entries()) {
    const p = newProject('BARA STUDIO — ' + (i ? 'Hybrid Media Demo' : 'Career Stock Media Demo'))
    const labels = i
      ? [
          '반도체 제조 공장 자동화',
          '산업용 로봇 조립',
          '에너지 시설',
          '데이터센터 냉각 장치',
          '미래 도시 설계'
        ]
      : [
          '전기설비와 배전반 점검',
          '산업안전 점검',
          '공조냉동 기술자',
          '에너지 관리와 보일러실',
          '배관공과 용접공'
        ]
    const text = Array.from(
      { length: n },
      (_, j) => labels[Math.floor((j * 5) / n)] + ' 관련 자료 ' + (j + 1) + '번을 검토합니다.'
    ).join('\n')
    const b = setup(p, text, i ? 1200 : 900, n)
    const targets = ['Real Video', 'AI Image', 'Still Image', 'Infographic', 'Map', 'Text Animation'] as const
    for (const [j, s] of b.scenes.entries()) {
      const index = i ? [60, 105, 120, 135, 144, 150].findIndex((k) => k > j) : 0
      s.shots[0].visual = targets[index]
      s.title = labels[Math.floor((j * 5) / n)] + ' · ' + (j + 1)
      s.keywords = [labels[Math.floor((j * 5) / n)]]
    }
    p.mediaAssets = src.mediaAssets
    if (src.ai?.images) p.ai!.images = structuredClone(src.ai.images)
    const start = performance.now(),
      data = plan(p, [], 'All', undefined, [], [40, 40, 20])
    if (i) for (const [j, row] of data.rows.entries()) row.type = b.scenes[j].shots[0].visual
    p.ai!.stock = { ...empty(), plan: data }
    const c = coverage(p, [])
    const file = join(root, (i ? 'Hybrid' : 'Career') + '.barastudio')
    await writeFile(file, encode(p))
    const saved = decode(await readFile(file, 'utf8'))
    expect(saved.ai?.stock?.plan?.rows).toHaveLength(n)
    expect(b.total).toBe(i ? 36000 : 27000)
    expect(c?.frames).toBe(0)
    console.log(
      'Plan',
      n,
      performance.now() - start,
      (await stat(file)).size,
      data.rows.filter((r) => r.ids.length).length,
      b.total
    )
    await writeFile(file + '.plan.json', JSON.stringify({ data, c }, null, 2))
  }
}, 180000)
