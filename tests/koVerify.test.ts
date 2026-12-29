import { expect, test } from 'vitest'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { decode } from '../src/main/services/files'
import { waveInfo } from '../src/main/audio/wav'
import { pcm, data, analyzePCM } from '../src/main/tts/audio'
import { active } from '../src/shared/project'
import { current } from '../src/shared/tts/model'
import { request, timing, splitScript } from '../src/shared/tts/script'
import { checkMapping, validateNumbers } from '../src/shared/korean/quality'
import { createPronunciationPlan, serializePronunciationPlan } from '../src/shared/korean/plan'
import { examples, demo, long } from './fixtures/ko'
const projects = [
  ['BARA_KOREAN_PRONUNCIATION_TEST', 'Korean_Narration_Corrected.wav', examples],
  ['BARA_KOREAN_NARRATION_DEMO', 'Korean_Narration_Full.wav', demo],
  ['BARA_KOREAN_LONGFORM_TEST', 'Korean_Narration_Full.wav', long.split('\n\n').slice(0, 8).join('\n\n')]
]
for (const [id, name, source] of projects)
  test(
    id + ' saved text, numeric readings, cues, exact samples and pause boundaries',
    async () => {
      const dir = resolve('test-output', id),
        file = join(dir, id + '.barastudio')
      const p = decode(await readFile(file, 'utf8')),
        seq = active(p),
        d = seq.narration!,
        cfg = d.korean!
      expect(d.original).toBe(source)
      expect(d.segments.map((s) => s.text)).toEqual(splitScript(source).map((s) => s.text))
      const wav = pcm(await readFile(join(dir, 'Exports', name)))
      const next = createPronunciationPlan(p.id, d, cfg)
      expect(next.conflicts).toEqual([])
      const stamps = timing(d)
      const records = []
      let previous = 0,
        edge = 0,
        maxDrift = 0
      for (const [i, s] of d.segments.entries()) {
        const { start, end } = stamps[i],
          reading = s.reading!,
          t = current(s)!
        const clip = d.placed!.timing[i]
        expect([clip.start, clip.end, clip.id, clip.take]).toEqual([start, end, s.id, t.id])
        const cue = seq.captions!.tracks[0].cues.find((c) => c.id === clip.cue)!
        expect(cue.text).toBe(s.text)
        maxDrift = Math.max(maxDrift, Math.abs(cue.startFrame * 1600 - start))
        expect(reading.original).toBe(s.text)
        expect(checkMapping(s.text, reading.spoken, reading.tokens)).toBe(true)
        const issues = validateNumbers(s.text, reading.spoken, cfg.options)
        expect(issues, s.text).toEqual([])
        expect(request(d, s).spoken).toBe(t.spoken)
        const asset = p.mediaAssets.find((x) => x.id === t.asset)!
        const buf = await data(join(dir, asset.relativePath!))
        expect(buf.length / 3).toBe(end - start)
        const metadata = await waveInfo(join(dir, asset.relativePath!))
        expect(metadata?.streams[0]).toMatchObject({
          sample: 48000,
          channels: 1,
          codec: 'pcm_s24le',
          duration: (end - start) / 48000
        })
        expect(wav.subarray(start * 3, end * 3).equals(buf)).toBe(true)
        expect(wav.subarray(previous * 3, start * 3).equals(Buffer.alloc((start - previous) * 3))).toBe(true)
        const q = analyzePCM(buf)
        expect(q.clipped).toBe(0)
        for (const at of [start, end])
          if (at > 0 && at < wav.length / 3)
            edge = Math.max(
              edge,
              Math.abs(wav.readIntLE(3 * at, 3) - wav.readIntLE(3 * (at - 1), 3)) / 8388608
            )
        records.push({
          id: s.id,
          original: s.text,
          spoken: reading.spoken,
          display: reading.display,
          rules: reading.tokens.map((t) => t.rule),
          alternatives: reading.tokens.flatMap((t) => t.alternatives ?? []),
          values: reading.tokens.flatMap((t) => (t.value ? [t.value] : [])),
          numericIssues: issues,
          file: asset.relativePath,
          seconds: (end - start) / 48000,
          start,
          end,
          review: reading.flags,
          quality: q.warnings
        })
        previous = end
      }
      expect(wav.length / 3).toBe(previous)
      expect(maxDrift).toBeLessThanOrEqual(800)
      const summary = {
        id,
        count: records.length,
        signalWarnings: records.filter((r) => r.quality.length).length,
        maxDrift,
        edge,
        samples: previous,
        changed: next.rows.filter((x) => x.changed).length
      }
      console.log(summary)
      await writeFile(
        join(dir, 'Reports', 'Pronunciation_Validation.json'),
        JSON.stringify({ summary, records }, null, 2)
      )
      await writeFile(join(dir, 'Reports', 'PronunciationPlan.json'), serializePronunciationPlan(next))
    },
    150000
  )
