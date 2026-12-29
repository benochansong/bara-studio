import { test, expect } from 'vitest'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { active, contentLength, sequenceSettings, type Project } from '../src/shared/project'
import { decode, encode, rebase } from '../src/main/services/files'
import { example } from './examplePipeline'
import { initial, style } from '../src/shared/rhythm/profiles'
import { generateEditingPlan } from '../src/shared/rhythm/director'
import { analyzeSequence } from '../src/shared/rhythm/context'
import { applyEditingPlan, checkpoint } from '../src/renderer/src/rhythm/compile'
import type { Config, Signal } from '../src/shared/rhythm/model'
const parent = 'test-output/Editing46'
const read = (s: string) => decode(readFileSync(resolve('test-output', s + '.barastudio'), 'utf8'))
const save = (path: string, s: string) => {
  if (!existsSync(path)) writeFileSync(path, s, { flag: 'wx' })
}
export async function produce(name: string, p: Project, opt: Config, signals: Signal[] = [], apply = true) {
  const id = 'Editing_' + name,
    dir = resolve(parent, id),
    file = join(dir, id + '.barastudio')
  mkdirSync(dir, { recursive: true })
  const start = performance.now(),
    cpu = process.cpuUsage()
  const x = analyzeSequence(p, opt, signals),
    q = generateEditingPlan(p, x, opt)
  if (apply) q.decisions.forEach((d) => (d.state = 'Approved'))
  const result = apply && q.decisions.length ? applyEditingPlan(p, x, q) : checkpoint(p, q)
  const a = active(result),
    n = contentLength(a),
    { width, height } = sequenceSettings(result)
  console.log(name, n, q.decisions.length, x.stats.shots, x.notes.length)
  save(
    join(dir, 'Analysis.json'),
    JSON.stringify(
      {
        ms: performance.now() - start,
        cpuUs: process.cpuUsage(cpu),
        peakKiB: process.resourceUsage().maxRSS,
        ...x
      },
      null,
      2
    )
  )
  save(file, encode(rebase(result, file)))
  expect(contentLength(active(decode(readFileSync(file, 'utf8'))))).toBe(n)
  if (process.env.BARA_RENDER === '1')
    await example(
      id,
      () => {},
      [[id, { width, height, fps: '30', speed: 'veryfast', crf: 18 }, n]],
      false,
      undefined,
      parent
    )
}
for (const [name, src, i] of [
  ['Full_Production', 'Graphics43/Graphics_Documentary/Graphics_Documentary', 3],
  ['Ranking', 'Ranking45/Ranking_Sample_Project', 16],
  ['Ranking_Detail', 'Ranking45/Ranking_Sample_Project', 16],
  ['Growth', 'Graphics43/Graphics_Growth/Graphics_Growth', 8],
  ['Shorts', 'Ranking45/Ranking_Shorts/Ranking_Shorts', 18]
] as const)
  test.runIf(process.env.BARA_EDITING === '1')(
    name,
    async () => {
      const p = read(src),
        opt = initial()
      opt.profile = style(i)
      opt.features = ['Transition', 'Camera', 'Quality', 'Rhythm']
      if (name === 'Growth') {
        const voice = read('Balanced_Growth_Production/Reviewed'),
          s = active(p),
          a = active(voice)
        expect(
          a.captions!.tracks[0].cues.every((c, i) => c.text.startsWith(s.captions!.tracks[0].cues[i].text))
        ).toBe(true)
        s.captions = a.captions
        const lane = s.tracks.find((t) => t.id === 'A1')!
        lane.clips = a.tracks.find((t) => t.id === 'A1')!.clips
        lane.role = 'narration'
        p.mediaAssets.push(...voice.mediaAssets.filter((m) => lane.clips.some((c) => c.assetId === m.id)))
      }
      if (name === 'Ranking_Detail') {
        const x = analyzeSequence(p, opt),
          q = generateEditingPlan(p, x, opt)
        expect(q.decisions.filter((d) => d.kind === 'Camera')).toHaveLength(10)
        for (const d of q.decisions) d.state = 'Approved'
        const tuned = applyEditingPlan(p, x, q)
        const a = active(tuned)
        expect(a.ranking).toEqual(active(p).ranking)
        const id = 'Editing_Ranking_Detail',
          dir = resolve(parent, id),
          file = join(dir, id + '.barastudio')
        mkdirSync(dir, { recursive: true })
        save(file, encode(rebase(tuned, file)))
        const scene = a.ranking!.chapters.find((c) => c.rank === 1)!.scenes.find((s) => s.kind === 'Image')!
        if (process.env.BARA_RENDER === '1')
          await example(
            id,
            () => {},
            [
              [
                id,
                { width: 1920, height: 1080, fps: '30', speed: 'veryfast', crf: 18 },
                scene.start + scene.frames,
                [],
                scene.start
              ]
            ],
            false,
            undefined,
            parent
          )
        return
      }
      await produce(name, p, opt)
    },
    7200000
  )

import { cases, fixture } from './fixtures/rhythm46'
for (const name of cases)
  test.runIf(process.env.BARA_EDITING === '1')(
    name,
    async () => {
      const { p, opt, signals } = await fixture(name)
      const x = analyzeSequence(p, opt, signals),
        q = generateEditingPlan(p, x, opt)
      if (!q.decisions.length)
        console.log(
          x.regions,
          signals.map((v) => v.silence)
        )
      console.log(
        name,
        q.decisions.map((d) => [d.kind, d.at, d.to]),
        signals.map((a) => [a.bpm, a.silence.length, a.frames])
      )
      expect(q.decisions.length).toBeGreaterThan(0)
      await produce(name, p, opt, signals, name !== 'Original')
    },
    7200000
  )
