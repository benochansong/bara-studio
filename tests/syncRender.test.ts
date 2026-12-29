import { test, expect } from 'vitest'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { example } from './examplePipeline'
import { prepareSync } from './fixtures/syncMedia'
import { active, contentLength, projectSchema } from '../src/shared/project'
import { decode, encode, rebase } from '../src/main/services/files'
import { applyNarrationPlan, createNarrationPlan } from '../src/shared/tts/plan'
import { narration } from '../src/shared/tts/model'
import { recognize } from '../src/shared/speech/transcript'
import { workerResult } from '../src/shared/speech/model'
import { reviewed } from '../src/shared/speech/compare'
import { preset } from '../src/shared/sync/model'
import { apply, analyze, build } from '../src/shared/sync/engine'
test('Real seven-scene narration, video adjustment, keyword titles, music, one sync operation and production render', async () => {
  const id = 'BARA_AUTO_SYNC_PRODUCTION_DEMO',
    root = resolve('test-output', id),
    reports = join(root, 'Reports'),
    data = JSON.parse(readFileSync(join(reports, 'Voice.json'), 'utf8'))
  const d = narration.parse(data.d),
    raw = workerResult.parse(data.result)
  await prepareSync(join(root, 'Media'))
  const end = Math.ceil(data.stamps.at(-1).end / 1600)
  await example(
    id,
    () => {},
    [[id, { width: 1920, height: 1080, fps: '30', crf: 19 }, end]],
    false,
    (p) => {
      p.name = 'BARA STUDIO — Auto Sync Production Demo'
      p.mediaAssets.push(...data.assets)
      const a = projectSchema.parse(
        applyNarrationPlan(
          p,
          createNarrationPlan(p, d, { origin: 0, strategy: 'A1', captions: 'off', duck: false })
        )
      )
      const s = active(a),
        media = (name: string) => a.mediaAssets.find((m) => m.name === name)!.id
      s.transcript = reviewed(
        a,
        recognize(a, { id: 'A1', kind: 'narration', from: 0, to: raw.duration, offset: 0 }, data.options, raw)
      )
      const source = join(root, 'Before.barastudio')
      if (!existsSync(source)) writeFileSync(source, encode(rebase(a, source)), { flag: 'wx' })
      const c = preset()
      Object.assign(c, {
        song: media('Calm Documentary.wav'),
        repeat: true,
        effects: true,
        event: 'title',
        sound: media('Digital Pop.wav'),
        highlight: true,
        volume: -21,
        fade: 0.35
      })
      const { blocks } = analyze(a, c)
      expect(blocks.length).toBe(7)
      const keywords = ['미래', '인공지능', '로봇', '반도체', '양자컴퓨팅', '항공', '하늘']
      c.links = blocks.map(({ scene }, i) => ({
        id: scene.id,
        assets: [media('Field' + i + '.png'), ...(i > 0 && i < 6 ? [media('Motion' + i + '.mp4')] : [])],
        keyword: keywords[i],
        label: [
          '산업 기술',
          '인공지능',
          '로봇 자동화',
          '차세대 반도체',
          '양자컴퓨팅',
          '항공 모빌리티',
          '기술의 연결'
        ][i]
      }))
      const plan = build({ p: a, config: c })
      const { result, ...report } = plan
      writeFileSync(join(reports, 'AutoSync.json'), JSON.stringify(report, null, 2))
      expect(plan.issues.filter((v) => v.level === 'critical')).toEqual([])
      expect(plan.missing).toBe(0)
      expect(active(result).transitions?.length).toBeGreaterThan(0)
      expect(plan.ops.some((x) => x.type === 'AdjustSpeed')).toBe(true)
      expect(active(result).autoMix?.voiceRegions.length).toBeGreaterThan(0)
      expect(active(result).captions!.tracks[0].cues).toHaveLength(d.segments.length)
      expect(contentLength(active(result))).toBe(end)
      return apply(a, plan)
    }
  )
  const p = decode(readFileSync(join(root, id + '.barastudio'), 'utf8'))
  expect(active(p).sync?.scenes.length).toBe(7)
  expect(active(p).narration?.original).toBe(d.original)
  const state = active(p).sync!,
    seq = active(p),
    cues = seq.captions!.tracks[0].cues
  const q = build({ p, config: state.config })
  expect(q.issues.filter((x) => x.level === 'critical')).toEqual([])
  expect(q.ops).toHaveLength(0)
  const again = apply(p, q)
  expect(active(again).tracks).toEqual(seq.tracks)
  expect(active(again).captions).toEqual(seq.captions)
  const clips = seq.tracks.find((t) => t.id === 'V1')!.clips
  writeFileSync(
    join(reports, 'Timing.json'),
    JSON.stringify(
      {
        cues: cues.length,
        highlight: cues.filter((x) => x.highlight).length,
        words: cues.flatMap((x) => x.wordTimings ?? []).length,
        recognition: seq.transcript?.metrics,
        rawWords: seq.transcript?.segments.flatMap((a) => a.words).length,
        scenes: state.scenes.map((x) => [x.start, x.end]),
        clips: clips.map((x) => ({
          name: x.name,
          motion: !!x.camera,
          rate: x.playbackRate,
          length: x.durationFrames
        })),
        titles: seq.tracks.find((t) => t.id === 'V4')!.clips.map((x) => x.name),
        transitions: seq.transitions?.map((a) => a.durationFrames),
        reapply: q.ops,
        issues: q.issues
      },
      null,
      2
    )
  )
}, 7200000)
