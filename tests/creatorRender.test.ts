import { habits } from './fixtures/habits47'
import { produce } from '../src/renderer/src/oneclick/produce'
import { test, expect } from 'vitest'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { active, contentLength, sequenceSettings, type Project } from '../src/shared/project'
import { decode, encode, rebase } from '../src/main/services/files'
import { example } from './examplePipeline'
import { setup } from './ttsRun'
import { buildRequest, frames } from '../src/shared/oneclick/model'
import { reviewedFactory } from './fixtures/review47'
import { existing } from '../src/shared/oneclick/finish'
import { gate } from '../src/shared/oneclick/gate'
import { ranked } from '../src/shared/oneclick/rank'
import { outputKey } from '../src/shared/production/pipeline'
import { post } from '../src/renderer/src/oneclick/post'
const parent = 'test-output/OneClick47'
const read = (path: string) => decode(readFileSync(path, 'utf8'))
export async function deliver(name: string, build: (id: string) => Promise<Project>) {
  const id = 'OneClick_' + name,
    dir = resolve(parent, id),
    file = join(dir, id + '.barastudio')
  mkdirSync(dir, { recursive: true })
  if (!existsSync(file)) {
    const p = await build(id)
    const q = gate(p)
    console.log(
      'quality',
      q.findings,
      'actual',
      q.actual,
      p.ai!.production!.stages.map((v) => v.status)
    )
    expect(q.blocked).toBe(false)
    expect(q.actual).toBe(frames(p.ai!.production!.creator!.request))
    writeFileSync(file, encode(rebase(p, file)), { flag: 'wx' })
  }
  const p = read(file),
    a = active(p),
    { width, height } = sequenceSettings(p),
    n = contentLength(a)
  expect(gate(p).blocked).toBe(false)
  expect(outputKey(p)).toBe(p.ai!.production!.creator!.revision)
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
for (const [name, path, sec, i] of [
  ['Documentary', 'Editing46/Editing_Full_Production/Editing_Full_Production', 1200, 3],
  ['Career_TOP10', 'Ranking45/Ranking_Sample_Project', 900, 16],
  ['Shorts', 'Ranking45/Ranking_Shorts/Ranking_Shorts', 60, 18],
  ['DataVideo', 'Ranking45/Ranking_Race/Ranking_Race', 300, 17]
] as const)
  test.runIf(process.env.BARA_CREATOR === '1')(
    name,
    () =>
      deliver(name, async (id) => {
        const input = read(resolve('test-output', path + '.barastudio')),
          p = name === 'Documentary' ? reviewedFactory(input) : input,
          a = active(p),
          start = Date.now(),
          { width, height } = sequenceSettings(p)
        const r = buildRequest({
          topic: name === 'Career_TOP10' ? '중장년층이 준비할 수 있는 기술직 TOP 10' : p.name,
          sourceId: p.id,
          source: path,
          inputType: a.ranking ? 'Ranking' : 'Existing',
          editingStyle: i,
          targetDuration: sec,
          productionMode: 'Full',
          width,
          height,
          sample: true,
          approved: true,
          rights: true,
          narration: a.ranking?.voice === 'Local' ? 'Local' : 'None',
          speed: a.ranking?.speed,
          subtitles: a.captions ? 'Auto' : 'Off'
        })
        const x = setup('OneClick47/' + id)
        try {
          const voice = r.narration === 'Local' ? (await x.init()).ko : undefined
          if (voice) r.voice = voice.voice
          const q = a.ranking
            ? await ranked(p, r, {
                offline: [],
                voice,
                speak: async (v) => (await x.engine.generate(v)).audio
              })
            : existing(p, r)
          return post(q, r, outputKey(p), start)
        } finally {
          x.engine.close()
        }
      }),
    7200000
  )

test.runIf(process.env.BARA_CREATOR === '1')(
  'Motivational',
  () =>
    deliver('Motivational', async (id) => {
      const p = read(resolve('test-output/Graphics43/Graphics_Growth/Graphics_Growth.barastudio')),
        x = setup('OneClick47/' + id)
      try {
        const { ko } = await x.init()
        const r = buildRequest({
          topic: '작은 습관이 인생을 바꾸는 이유',
          inputType: 'Story',
          description: '48세 한국인 남성 캐릭터 · 검은색 안경 · 따뜻한 유화풍',
          script: habits,
          original: habits,
          sourceId: p.id,
          source: 'BARA · 창작 이야기',
          channel: '균형잡힌 성장',
          productionMode: 'Full',
          targetDuration: 562,
          visualStyle: 6,
          contentType: 6,
          editingStyle: 8,
          graphicStyle: 7,
          voice: ko.voice,
          narration: 'Local',
          approved: true,
          rights: true,
          assets: p.mediaAssets.filter((m) => m.type === 'image').map((m) => m.id)
        })
        return await produce(p, r, {
          offline: [],
          voice: ko,
          speak: async (v) => (await x.engine.generate(v)).audio
        })
      } finally {
        x.engine.close()
      }
    }),
  7200000
)
