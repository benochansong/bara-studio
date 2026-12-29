import { expect } from 'vitest'
import { resolve, join } from 'node:path'
import { readFileSync, copyFileSync, existsSync, writeFileSync, constants } from 'node:fs'
import { active, type MediaAsset, projectSchema } from '../src/shared/project'
import { narration } from '../src/shared/tts/model'
import { timing } from '../src/shared/tts/script'
import { applyNarrationPlan, createNarrationPlan } from '../src/shared/tts/plan'
import { serialize } from '../src/shared/subtitles/formats'
import { bounds } from '../src/shared/audio/clock'
import { isSound } from '../src/shared/audio/model'
import { decode } from '../src/main/services/files'
import { example, type Spec } from './examplePipeline'
import { boardFor } from '../src/shared/mixer/board'
export async function renderNarration(
  id: string,
  chapters: readonly string[],
  cards?: (dir: string) => void
) {
  const long = id === 'BARA_TTS_LONGFORM_TEST'
  const root = resolve('test-output', id),
    reports = join(root, 'Reports'),
    dir = join(root, 'Media')
  const report = JSON.parse(
    readFileSync(join(reports, cards ? 'Pronunciation_Report.json' : 'TTS_Generation_Report.json'), 'utf8')
  )
  const d = narration.parse(report.d),
    assets = report.assets as MediaAsset[],
    times = timing(d),
    end = Math.ceil(times.at(-1)!.end / 1600)
  console.log(report.stats, end)
  cards?.(dir)
  const spec: Spec = long
    ? [['Timeline', { format: 'wav', audio: 'pcm_s24le', sample: 48000, channels: 2 }, end]]
    : [[id, { width: 1920, height: 1080, fps: '30', crf: 20 }, end]]
  if (!long)
    for (const f of [
      ...chapters.map((_, i) => 'Card' + i + '.png'),
      'Calm Documentary.wav',
      'Office Hum.wav',
      'Rank Reveal.wav'
    ]) {
      if (!existsSync(join(dir, f)))
        copyFileSync(
          resolve(
            'test-output',
            f.endsWith('png') ? 'BARA_STUDIO_PRODUCTION_DEMO' : 'BARA_AUDIO_LIBRARY_DEMO',
            'Media',
            f
          ),
          join(dir, f),
          constants.COPYFILE_EXCL
        )
    }
  const frames = chapters.map((_, i) =>
    Math.round(times[d.segments.findIndex((s) => s.chapter === i)].start / 1600)
  )
  await example(
    id,
    (put) => {
      if (long) return
      frames.forEach((f, i) => {
        put('Card' + i, 'V1', f / 30, ((frames[i + 1] ?? end) - f) / 30)
        put('Rank Reveal', 'A3', f / 30, 1)
      })
      for (let f = 0; f < end; f += 360) {
        const len = Math.min(360, end - f) / 30
        put('Calm Documentary', 'A2', f / 30, len)
        put('Office Hum', 'A4', f / 30, len)
      }
    },
    spec,
    false,
    (p) => {
      p.name = id
      const s = active(p)
      p.mediaAssets.push(...assets)
      if (!long) {
        frames.forEach((frame, i) => s.markers.push({ id: crypto.randomUUID(), frame, name: chapters[i] }))
        for (const t of s.tracks.filter((t) => t.kind === 'audio')) {
          t.volume = t.id === 'A1' ? 0 : t.id === 'A2' ? -9 : -16
          for (const c of t.clips)
            if (isSound(c)) {
              c.audio.fadeIn = 0.05
              c.audio.fadeOut = 0.1
            }
        }
      }
      const q = createNarrationPlan(p, d, {
        origin: 0,
        strategy: 'A1',
        captions: 'original',
        duck: !long
      })
      const applied = projectSchema.parse(applyNarrationPlan(p, q)),
        seq = active(applied)
      writeFileSync(
        join(reports, 'Narration_Segment_Timing.json'),
        JSON.stringify(seq.narration!.placed, null, 2)
      )
      for (const ext of ['srt', 'vtt'] as const)
        writeFileSync(
          join(root, 'Exports', (cards ? 'Korean_Subtitles.' : 'Narration_Subtitles.') + ext),
          serialize(seq.captions!.tracks[0], ext, p.settings.frameRate)
        )
      if (!long) {
        expect(boardFor(seq).autoMix).toBeDefined()
        expect(seq.autoMix!.voiceRegions.length).toBeGreaterThan(15)
      }
      return applied
    }
  )
  const saved = decode(readFileSync(join(root, id + '.barastudio'), 'utf8')),
    s = active(saved)
  expect(s.narration!.original).toBe(d.original)
  expect(s.captions!.tracks[0].cues.length).toBe(times.length)
  const track = s.tracks.find((t) => t.id === 'A1')!
  for (const [i, c] of track.clips.entries()) {
    if (!isSound(c)) throw Error()
    const b = bounds(c, saved.settings)
    expect(b.start).toBe(times[i].start)
    expect(b.end).toBe(times[i].end)
  }
}
