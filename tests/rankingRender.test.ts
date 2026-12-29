import { test, expect } from 'vitest'
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { example, type Spec } from './examplePipeline'
import { setup } from './ttsRun'
import { demo45, names, type Name } from './fixtures/ranking45'
import { plate } from './fixtures/rankingArt'
import { encode, decode, rebase } from '../src/main/services/files'
import { active, contentLength, sequenceSettings } from '../src/shared/project'
import { inspectMedia } from '../src/main/media/analysis'
import { plan, sourceKey, schedule, snippets, voiceKey, speechRequest } from '../src/shared/ranking/planning'
import { compile } from '../src/shared/ranking/compile'
import { serialize } from '../src/shared/subtitles/formats'
import { csv } from '../src/shared/visualization/files'
import { xlsx } from '../src/main/services/sheet'
import { calculate } from '../src/shared/ranking/calculate'
const parent = 'test-output/Ranking45'
const save = (path: string, body: Uint8Array | string) => {
  if (!existsSync(path)) writeFileSync(path, body, { flag: 'wx' })
}
async function build(name: Name, id: string, dir: string, file: string) {
  const data: Record<string, number> = {},
    cpu = process.cpuUsage()
  let last = performance.now()
  const mark = (k: string) => {
    const n = performance.now()
    data[k] = n - last
    last = n
  }
  const { r, p } = demo45(name)
  mark('datasetMs')
  expect(calculate(r).issues.filter((i) => i.level === 'Error')).toEqual([])
  mark('calculationMs')
  const media = join(dir, 'Media')
  mkdirSync(media, { recursive: true })
  if (name === 'Full_Production' || name === 'Industry') {
    for (const [k, row] of r.items.entries()) {
      const path = join(media, row.title + '.png')
      if (!existsSync(path)) save(path, plate(k + (name === 'Industry' ? 10 : 0)))
      const asset = await inspectMedia(path)
      asset.license = 'BARA · original vector test'
      p.mediaAssets.push(asset)
      r.allowed.push(asset.id)
    }
  }
  mark('mediaMs')
  const q = plan(p, r)
  expect(q.status).toBe('Ready')
  mark('scriptStoryboardTimingMs')
  if (q.voice === 'Local') {
    const x = setup('Ranking45/' + id)
    try {
      const { ko } = await x.init()
      q.speaker = ko.voice
      for (const [k, c] of q.chapters.entries()) {
        for (const s of c.scenes) {
          if (!s.script) continue
          const result = await x.engine.generate(speechRequest(q, s, ko))
          if (!p.mediaAssets.some((a) => a.id === result.audio.id)) p.mediaAssets.push(result.audio)
          s.voice = result.audio.id
          s.voiceKey = voiceKey(q, s)
          expect(result.audio.metadata.duration).toBeGreaterThan(0)
        }
        console.log('chapter', k, process.memoryUsage().rss)
      }
    } finally {
      x.engine.close()
    }
  }
  mark('voiceMs')
  schedule(q, p.mediaAssets)
  q.sourceRevision = sourceKey(p)
  q.status = 'Approved'
  expect(q.actual).toBe(q.duration * 30)
  if (name === 'Industry') expect(q.chapters.flatMap((c) => c.scenes).length).toBeGreaterThanOrEqual(100)
  const out = compile(p, q)
  mark('graphicsAndTimelineMs')
  const a = active(out)
  if (name === 'Full_Production') {
    const base = resolve(parent, 'Ranking_')
    save(base + 'Sample_Data.csv', csv(q.original!))
    save(
      base + 'Sample_Data.xlsx',
      xlsx(JSON.stringify([q.original!.columns.map((c) => c.name), ...q.original!.rows]), 'Data')
    )
    save(base + 'Sample_Project.barastudio', encode(rebase(out, base + 'Sample_Project.barastudio')))
    save(base + 'Script.txt', snippets(q))
    for (const format of ['srt', 'vtt'] as const)
      save(base + 'Subtitles.' + format, serialize(a.captions!.tracks[0], format, q.frameRate))
  }
  save(file, encode(rebase(out, file)))
  save(
    join(dir, 'Measurements.json'),
    JSON.stringify(
      {
        ...data,
        cpuUs: process.cpuUsage(cpu),
        peakProcessKiB: process.resourceUsage().maxRSS,
        issues: q.warnings
      },
      null,
      2
    )
  )
}
for (const name of names)
  test.runIf(process.env.BARA_RANKING === '1')(
    name,
    async () => {
      const id = 'Ranking_' + name,
        dir = resolve(parent, id),
        file = join(dir, id + '.barastudio')
      mkdirSync(dir, { recursive: true })
      if (!existsSync(file)) await build(name, id, dir, file)
      const p = decode(readFileSync(file, 'utf8')),
        a = active(p),
        r = a.ranking!,
        { width, height } = sequenceSettings(p)
      expect(contentLength(a)).toBe(r.actual)
      if (process.env.BARA_RENDER !== '1') return
      const settings = { width, height, fps: '30', speed: 'veryfast', crf: 18 } as const
      const specs: Spec = [[id, settings, r.actual]]
      if (name === 'Full_Production') {
        const scenes = r.chapters.flatMap((c) => c.scenes),
          pick = (k: string) => scenes.find((s) => s.kind === k)!
        for (const [key, s] of [
          ['Intro', pick('Intro')],
          ['Career_Chapter', r.chapters.find((c) => c.rank === 10)!],
          ['Information_Card', scenes.find((s) => s.key === '관련 자격증')!],
          ['Comparison', pick('Compare')],
          ['Top3', pick('Podium')],
          ['Winner', r.chapters.find((c) => c.rank === 1)!.scenes[0]],
          ['Summary', pick('Summary')]
        ] as const)
          specs.push(['Ranking_' + key, settings, s.start + s.frames, [], s.start])
      }
      await example(id, () => {}, specs, false, undefined, parent)
    },
    7200000
  )
