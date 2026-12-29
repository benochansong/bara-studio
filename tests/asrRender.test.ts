import { expect, test } from 'vitest'
import { join, resolve } from 'node:path'
import { readFileSync, writeFileSync, existsSync, mkdirSync, copyFileSync } from 'node:fs'
import { active, projectSchema, contentLength } from '../src/shared/project'
import { decode, encode } from '../src/main/services/files'
import { createNarrationPlan, applyNarrationPlan } from '../src/shared/tts/plan'
import { narration } from '../src/shared/tts/model'
import { recognize } from '../src/shared/speech/transcript'
import { reviewed, compare } from '../src/shared/speech/compare'
import { accept, planCaptions } from '../src/shared/speech/captions'
import { workerResult, balanced } from '../src/shared/speech/model'
import { serialize } from '../src/shared/subtitles/formats'
import { example } from './examplePipeline'
import { industry } from './fixtures/industry'
import { reviseCue } from '../src/shared/subtitles/timing'
test('Speech recognition production demo', async () => {
  const id = 'BARA_SPEECH_RECOGNITION_DEMO',
    root = resolve('test-output', id),
    data = JSON.parse(readFileSync(join(root, 'Reports/Recognized.json'), 'utf8')),
    d = narration.parse(data.d),
    result = workerResult.parse(data.result)
  industry(join(root, 'Media'))
  const end = Math.ceil(data.source.to * 30)
  const cuts = [0, 9.29, 12.18, 15.46, 19.03, 21.4, 25.88, 29.65, 34.68].map((v) => Math.round(30 * v))
  await example(
    id,
    (put) => {
      cuts.forEach((f, i) => put('Field' + i, 'V1', f / 30, ((cuts[i + 1] ?? end) - f) / 30))
    },
    [[id, { width: 1920, height: 1080, fps: '30', crf: 19 }, end]],
    false,
    (p) => {
      p.name = 'BARA STUDIO — Speech Recognition Demo'
      p.mediaAssets.push(...data.assets)
      const a = applyNarrationPlan(
        p,
        createNarrationPlan(p, d, { origin: 0, strategy: 'A1', captions: 'off', duck: false })
      )
      const t = reviewed(a, recognize(a, data.source, data.options, result))
      t.caption.highlight.mode = 'current'
      t.caption.highlight.active = '#72e5cf'
      const plan = planCaptions(a, t, 0)
      const b = accept(a, t, plan, 0),
        track = active(b).captions!.tracks[0]
      const index = track.cues.findIndex((x) => x.text.includes('5천만'))
      expect(index).toBeGreaterThanOrEqual(0)
      const cue = track.cues[index]
      track.cues[index] = {
        ...reviseCue(cue, cue.text.replace('5천만', '5,000만').replace('원 입니다', '원입니다')),
        generated: false
      }
      for (const ext of ['srt', 'vtt'] as const)
        writeFileSync(join(root, 'Exports/Transcript.' + ext), serialize(track, ext, b.settings.frameRate))
      writeFileSync(join(root, 'Reports/Comparison.json'), JSON.stringify(compare(a, t), null, 2))
      return projectSchema.parse(b)
    }
  )
  const p = decode(readFileSync(join(root, id + '.barastudio'), 'utf8'))
  expect(active(p).captions!.tracks[0].cues.some((c) => c.text.includes('5,000만'))).toBe(true)
  expect(active(p).transcript!.segments.some((c) => c.text.includes('5천만'))).toBe(true)
}, 3600000)
for (const key of ['long', 'short'])
  test(
    'Whisper restore ' + key,
    async () => {
      const id = 'BARA_SPEECH_' + key.toUpperCase(),
        root = resolve('test-output', id),
        dir = join(root, 'Media')
      mkdirSync(dir, { recursive: true })
      if (!existsSync(join(dir, 'Voice.wav')))
        copyFileSync(resolve('.tools/speech/' + key + '.wav'), join(dir, 'Voice.wav'))
      const result = workerResult.parse(
        JSON.parse(readFileSync(resolve('.tools/speech/' + key + '.json'), 'utf8'))
      )
      await example(
        id,
        (put) => {
          put('Voice', 'A1', 0, result.duration)
        },
        [],
        false,
        (p) => {
          const t = recognize(
            p,
            { id: 'A1', kind: 'narration', from: 0, to: result.duration, offset: 0 },
            { ...balanced, language: key === 'short' ? '' : 'ko', device: 'cpu', precision: 'int8' },
            result
          )
          return projectSchema.parse(accept(p, t, planCaptions(p, t, 0), 0))
        }
      )
      const p = decode(readFileSync(join(root, id + '.barastudio'), 'utf8')),
        s = active(p)
      expect(contentLength(s)).toBe(result.duration * 30)
      expect(active(decode(encode(p))).transcript).toEqual(s.transcript)
      expect(s.transcript!.segments.flatMap((x) => x.words)).toHaveLength(
        result.parts.flatMap((x) => x.words).length
      )
      expect(
        s.captions!.tracks[0].cues.every(
          (x, i, a) => x.endFrame <= result.duration * 30 && x.startFrame >= (a[i - 1]?.endFrame ?? 0)
        )
      ).toBe(true)
    },
    300000
  )
