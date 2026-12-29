import { test, expect } from 'vitest'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { example, type Spec } from './examplePipeline'
import { phaseMedia } from './fixtures/phaseMedia'
import { topics } from './fixtures/phaseScript'
import { active, contentLength, projectSchema, type Project } from '../src/shared/project'
import { decode, encode, rebase } from '../src/main/services/files'
import { applyNarrationPlan, createNarrationPlan } from '../src/shared/tts/plan'
import { narration } from '../src/shared/tts/model'
import { recognize } from '../src/shared/speech/transcript'
import { workerResult } from '../src/shared/speech/model'
import { reviewed } from '../src/shared/speech/compare'
import { preset, all } from '../src/shared/sync/model'
import { apply, analyze, build } from '../src/shared/sync/engine'
import { base } from '../src/shared/sync/draft'
import { serialize, parseFile } from '../src/shared/subtitles/formats'
import { boardFor, writeBoard } from '../src/shared/mixer/board'
import { makeEffect } from '../src/shared/mixer/schema'
import { record, navigate } from '../src/renderer/src/history/core'
import { defaults, startHistory } from '../src/renderer/src/history/model'

import { master } from './productionMaster'
function roundTrip(p: Project, file: string) {
  if (!existsSync(file)) writeFileSync(file, encode(rebase(p, file)), { flag: 'wx' })
  return decode(readFileSync(file, 'utf8'))
}
for (const big of [false, true]) {
  const id = big ? 'Production_Demo_20M' : 'Production_Demo_03M',
    root = resolve('test-output', id),
    reports = join(root, 'Reports'),
    voice = join(reports, 'Voice.json')
  test(
    id,
    async () => {
      const data = JSON.parse(readFileSync(voice, 'utf8'))
      const d = narration.parse(data.d),
        raw = workerResult.parse(data.result)
      const end = big ? 36000 : 5400
      phaseMedia(join(root, 'Media'), big)
      const spec: Spec = [[id, { width: 1920, height: 1080, fps: '30', crf: 19, speed: 'veryfast' }, end]]
      ;['Narration', 'Background_Music', 'Sound_Effects', 'Ambient', 'Master_Mix'].forEach((name, i) => {
        const ids = i < 4 ? ['A' + (i + 1)] : []
        spec.push([
          name,
          { format: 'wav', audio: 'pcm_s24le', sample: 48000, channels: 2 },
          end,
          ids,
          0,
          undefined,
          { mixerTap: ids.length ? { ids, stage: 'postPan' } : undefined }
        ])
      })
      const log = (name: string, x: unknown) =>
        writeFileSync(join(reports, name + '.json'), JSON.stringify(x, null, 2))
      await example(
        id,
        () => {},
        spec,
        false,
        async (p) => {
          p.name = big ? 'BARA STUDIO — Long Form Production Demo 20M' : 'BARA STUDIO — Production Demo 03M'
          p.mediaAssets.push(...data.assets)
          const q = createNarrationPlan(p, d, { origin: 0, strategy: 'A1', captions: 'off', duck: false })
          q.timing = data.stamps
          const a = projectSchema.parse(applyNarrationPlan(p, q))
          const s = active(a),
            media = (name: string) => a.mediaAssets.find((m) => m.name === name)!.id
          const room = 'Room Tone.wav'
          for (let i = 0; i < end; i += 600)
            s.tracks
              .find((t) => t.id === 'A4')!
              .clips.push({
                ...base('A4', crypto.randomUUID(), room, i, 600),
                type: 'audio',
                assetId: media(room),
                audio: { gainDb: -10, muted: false, pan: 0, fadeIn: 0.08, fadeOut: 0.08 }
              })
          const board = boardFor(s)
          board.channels
            .find((t) => t.id === 'A1')!
            .inserts.push(makeEffect('highPass'), makeEffect('compressor'))
          Object.assign(s, writeBoard(s, board))
          s.transcript = reviewed(
            a,
            recognize(
              a,
              { id: 'A1', kind: 'narration', from: 0, to: raw.duration, offset: 0 },
              data.options,
              raw
            )
          )
          const c = preset()
          Object.assign(c, {
            master: 'fixed',
            target: end / 30,
            group: big ? 'sentence' : 'paragraph',
            song: media('Calm Documentary.wav'),
            repeat: true,
            effects: true,
            event: 'title',
            sound: media('Digital Pop.wav'),
            highlight: true,
            volume: -21,
            fade: 0.35,
            transitionTime: 0.2,
            imageMin: 2
          })
          const { blocks } = analyze(a, c)
          expect(blocks.length).toBe(big ? 300 : 7)
          const labels = [
            '산업 기술',
            '인공지능',
            '로봇 자동화',
            '차세대 반도체',
            '양자컴퓨팅',
            '항공 모빌리티',
            '기술의 연결'
          ]
          c.links = blocks.map(({ scene }, i) => {
            const k = Math.floor(i / 15),
              motion = [1, 2, 2, 1, 3, 4, 5, 5][Math.ceil(k / 3)]
            return {
              id: scene.id,
              start: big ? (i % 15 === 0 ? k * 1800 : undefined) : [0, 15, 45, 75, 105, 135, 165][i] * 30,
              assets: big
                ? [media(i % 2 ? 'Motion' + motion + '.mp4' : 'Topic' + k + '.png')]
                : [media('Field' + i + '.png'), ...(i > 0 && i < 6 ? [media('Motion' + i + '.mp4')] : [])],
              keyword: big
                ? undefined
                : ['미래', '인공지능', '로봇', '반도체', '양자컴퓨팅', '항공', '하늘'][i],
              label: big
                ? i % 5 === 0
                  ? topics[k][0]
                  : undefined
                : (i > 0 && i < 6 ? '0' + i + '   ' : '') + labels[i],
              musicDb: i % 3 === 0 ? -2 : 0
            }
          })
          const plan = build({ p: a, config: c })
          const { result, ...report } = plan
          log('AutoSync', report)
          expect(plan.issues.filter((v) => v.level === 'critical').slice(0, 6)).toEqual([])
          expect(plan.missing).toBe(0)
          expect(active(result).transitions?.length).toBeGreaterThan(0)
          expect(active(result).autoMix?.voiceRegions.length).toBeGreaterThan(0)
          expect(active(result).captions!.tracks[0].cues.length).toBeGreaterThanOrEqual(d.segments.length)
          expect(contentLength(active(result))).toBe(end)
          let next = apply(a, plan)
          if (big) {
            const mid = roundTrip(next, join(root, 'Before_edit.barastudio'))
            const config = structuredClone(active(mid).sync!.config)
            const item = config.links[151]
            item.assets = [mid.mediaAssets.find((m) => m.name === 'Motion5.mp4')!.id]
            const edit = build({ p: mid, config, scope: { ...all, mode: 'selected', ids: [item.id] } })
            log('Partial', { issues: edit.issues, ops: edit.ops, elapsed: edit.elapsed })
            expect(edit.issues.filter((v) => v.level === 'critical').slice(0, 6)).toEqual([])
            expect(edit.ops.length).toBeGreaterThan(0)
            next = apply(mid, edit)
            const h = record(startHistory(mid), mid, next, { type: 'edit', label: 'autoSync' }, defaults)
            const undo = navigate(h, next, 0)!
            expect(undo.project).toEqual(mid)
            expect(navigate(undo.history, mid, 1)!.project).toEqual(next)
          }
          roundTrip(a, join(root, 'Before.barastudio'))
          expect(
            active(next).captions!.tracks[0].cues.every((x) => (x.metadata?.lineBreaks?.length ?? 0) <= 1)
          ).toBe(true)
          next = projectSchema.parse(next)
          expect(boardFor(active(next)).autoMix).toBeDefined()
          const reading = await master(next, end)
          log('Mastering', { reading, stage: active(next).mastering })
          return projectSchema.parse(next)
        }
      )
      const restored = decode(readFileSync(join(root, id + '.barastudio'), 'utf8')),
        seq = active(restored),
        track = seq.captions!.tracks[0]
      expect(contentLength(seq)).toBe(end)
      for (const type of ['srt', 'vtt', 'txt', 'json'] as const) {
        const text = serialize(track, type, restored.settings.frameRate)
        const file = join(root, 'Exports', id + '.' + type)
        if (!existsSync(file)) writeFileSync(file, text, { flag: 'wx' })
        expect(readFileSync(file, 'utf8')).toBe(text)
        if (type === 'txt') continue
        const parsed = parseFile(text, type, track, restored.settings.frameRate)
        expect(parsed.errors).toEqual([])
        expect(parsed.track.cues.length).toBe(track.cues.length)
      }
    },
    10800000
  )
}
