import { test, expect } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { example } from './examplePipeline'
import { active, contentLength } from '../src/shared/project'
import { decode, encode } from '../src/main/services/files'
import { recognize, revision } from '../src/shared/speech/transcript'
import { workerResult } from '../src/shared/speech/model'
import { compare, reviewed } from '../src/shared/speech/compare'
import { apply, build } from '../src/shared/sync/engine'
import { serialize, parseFile } from '../src/shared/subtitles/formats'
for (const id of ['Production_Demo_03M', 'Production_Demo_20M'])
  test(
    id + ' recovers after a split phrase and preserves timed subtitles',
    async () => {
      const root = resolve('test-output', id)
      const data = JSON.parse(readFileSync(join(root, 'Reports', 'Voice.json'), 'utf8'))
      const before = decode(readFileSync(join(root, 'Before.barastudio'), 'utf8'))
      const original = decode(readFileSync(join(root, id + '.barastudio'), 'utf8'))
      expect(before.id).toBe(original.id)
      const raw = workerResult.parse(data.result)
      const t = recognize(
        before,
        { id: 'A1', kind: 'narration', from: 0, to: raw.duration, offset: 0 },
        data.options,
        raw
      )
      const prior = active(original).transcript!
      const rows = reviewed(before, t)
      expect(rows.segments.map((x) => x.text)).toEqual(prior.segments.map((x) => x.text))
      active(before).transcript = rows
      const { missing } = compare(before, t)
      const plan = build({ p: before, config: active(original).sync!.config })
      expect(plan.issues.filter((i) => i.level === 'critical' || i.code === 'stale').slice(0, 5)).toEqual([])
      const project = decode(encode(apply(before, plan)))
      const s = active(project)
      expect(s.transcript!.sourceRevision).toBe(revision(project, t.source))
      const track = s.captions!.tracks[0]
      const timed = track.cues.filter((c) => c.wordTimings?.length)
      const stats = (segments: typeof t.segments) =>
        Object.fromEntries(
          [...new Set(segments.map((x) => x.status))].map((k) => [
            k,
            segments.filter((x) => x.status === k).length
          ])
        )
      const report = {
        before: stats(prior.segments),
        after: stats(rows.segments),
        missing: missing.length,
        words: timed.reduce((n, x) => n + x.wordTimings!.length, 0),
        timed: timed.length,
        total: track.cues.length
      }
      console.log(id, report)
      const name = id.endsWith('03M') ? 'Phase3_Word_Check' : 'Phase3_Word_Long'
      const dir = resolve('test-output', name)
      mkdirSync(join(dir, 'Media'), { recursive: true })
      writeFileSync(join(dir, 'Review.json'), JSON.stringify(report, null, 2))
      expect(timed.length).toBeGreaterThan(track.cues.length / 2)
      expect(missing.length).toBeLessThan(track.cues.length / 3)
      expect(contentLength(s)).toBe(contentLength(active(original)))
      for (const format of ['srt', 'vtt', 'txt', 'json'] as const) {
        const text = serialize(track, format, project.settings.frameRate)
        if (format === 'txt') {
          expect(text.trim()).toBe(track.cues.map((x) => x.text).join('\n'))
          continue
        }
        const result = parseFile(text, format, track, project.settings.frameRate)
        expect(result.errors).toEqual([])
        const keys = (v: typeof track) => v.cues.map((c) => [c.startFrame, c.endFrame, c.text])
        expect(keys(result.track)).toEqual(keys(track))
      }
      s.mastering = active(original).mastering
      await example(
        name,
        () => {},
        id.endsWith('03M')
          ? [['Whisper_Captions', { width: 1920, height: 1080, fps: '30', crf: 19, speed: 'veryfast' }, 5400]]
          : [],
        false,
        () => project
      )
    },
    1800000
  )
