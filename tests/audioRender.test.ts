import { test, expect } from 'vitest'
import { resolve } from 'node:path'
import { writeFile, mkdir } from 'node:fs/promises'
import { example, type Spec } from './examplePipeline'
import { active } from '../src/shared/project'
import { makeCue, emptyBook } from '../src/shared/subtitles/model'
import { type Point, isSound, palette } from '../src/shared/audio/model'
import { edit, setFade, crossfade, trim } from '../src/shared/audio/edit'
import { gainToDb, normalized } from '../src/shared/audio/dsp'
import { analyzeSelection } from '../src/main/audio/waveform'
import { silenceDefaults } from '../src/shared/audio/wave'
import { validate } from '../src/renderer/src/history/content'
const names = ['Narration', 'Background_Music', 'Sound_Effects', 'Ambient_Sound']
const hz = 48000
const pt = (seconds: number, valueDb: number): Point => ({
  sample: Math.round(seconds * hz),
  valueDb,
  id: crypto.randomUUID(),
  mode: 'smooth'
})
for (const long of [false, true])
  test(
    long ? 'Twenty minute clock' : 'Sixty second stems',
    async () => {
      const id = long ? 'BARA_AUDIO_LONGFORM_20MIN' : 'BARA_AUDIO_ENGINE_DEMO',
        d = long ? 1200 : 60,
        cut = long ? 600 : 32
      const spec: Spec = [
        ...([...(long ? [] : names), 'Master_Mix'].map((name, i) => [
          name,
          { format: 'wav', audio: 'pcm_s24le', channels: 2, sample: hz },
          d * 30,
          long || i === 4 ? [] : ['A' + (i + 1)]
        ]) as Spec),
        [id, { ab: 256, crf: 19 }, d * 30]
      ]
      const dir = resolve('verification/audio')
      await mkdir(dir, { recursive: true })
      const signal = new AbortController().signal
      const analysis = await analyzeSelection(
        {
          ff: resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
          path: resolve('test-output', id, 'Media/Pulse.wav'),
          hz,
          stream: 0,
          mono: true,
          key: id
        },
        signal,
        { start: 0, end: long ? 10 : d, loud: true, settings: silenceDefaults }
      )
      await writeFile(resolve(dir, id + '-analysis.json'), JSON.stringify(analysis))
      expect(analysis.peak.peak).toBeCloseTo(0.62, 4)
      await example(
        id,
        (put) => {
          put('Reference', 'V1', 0, d)
          put('Pulse', 'A1', 0, d)
          put('Music', 'A2', 0, cut)
          put('Music', 'A2', cut, d - cut, 2)
          for (const at of long
            ? Array.from({ length: 100 }, (_, i) => i * 12 + 2)
            : [15, 17, 35, 38, 50, 52, 54])
            put('Chime', 'A3', at, 1)
          put('Air', 'A4', long ? 0 : 20, long ? d : 40)
        },
        spec,
        false,
        (p) => {
          p.name = id
          const seq = active(p),
            clock = p.settings,
            tracks = seq.tracks.filter((t) => t.kind === 'audio')
          for (const [i, t] of tracks.entries()) {
            t.name = names[i].replaceAll('_', ' ')
            t.color = palette[i]
          }
          const [voice, music, fx, air] = tracks
          const a = voice.clips.filter(isSound)[0]
          const norm = normalized(
            'peak',
            gainToDb(analysis.peak.peak),
            analysis.loud.truePeak ?? gainToDb(analysis.peak.peak),
            -5,
            6,
            -1
          )!
          const main = edit(a, clock, { silences: analysis.silences })
          voice.clips = [main]
          if (!long) {
            const n = trim(main, clock, 45 * hz, 50 * hz)
            n.id = crypto.randomUUID()
            n.audio.gainDb = norm
            n.audio.edit!.normalization = { target: -5, ceiling: -1, method: 'peak', maxGain: 6 }
            const tail = trim(main, clock, 50 * hz, d * hz)
            tail.id = crypto.randomUUID()
            voice.clips = [trim(main, clock, 0, 45 * hz), n, tail]
          }
          const [l, r] = music.clips.filter(isSound)
          const first = setFade(
            edit(l, clock, {
              points: long ? undefined : [pt(0, 0), pt(10, 0), pt(13, -9), pt(25, -9), pt(27, 0), pt(29, -5)]
            }),
            clock,
            'in',
            hz * 5,
            { type: 'power' }
          )
          const last = setFade(r, clock, 'out', hz * 5, { type: 's' })
          music.clips = crossfade(first, last, clock, d + 4, {
            samples: 2 * hz,
            curve: { type: 'power' },
            align: 'center',
            policy: 'cancel'
          })
          music.volume = -5
          if (long) {
            music.automation = Array.from({ length: 601 }, (_, i) => pt(i * 2, -4 + 4 * Math.sin(i * 0.1)))
            music.automationHz = hz
          }
          fx.clips = fx.clips.filter(isSound).map((c, i) => {
            const v = setFade(setFade(c, clock, 'in', 48), clock, 'out', 960)
            v.audio.pan = i % 2 ? 85 : -85
            return v
          })
          air.clips = air.clips
            .filter(isSound)
            .map((c) => setFade(setFade(c, clock, 'in', hz), clock, 'out', hz * 5))
          seq.captions = emptyBook(seq)
          seq.captions.mode = 'off'
          const t = seq.captions.tracks[0]
          t.cues = Array.from({ length: long ? 20 : 3 }, (_, i) => ({
            ...makeCue(
              t.id,
              '시간 기준 신호  ' + (i + 1),
              i * (long ? 1800 : 300) + 150,
              i * (long ? 1800 : 300) + 210,
              'Estimated'
            ),
            audioId: main.id
          }))
          seq.audioMarkers = Array.from({ length: long ? 20 : 12 }, (_, i) => ({
            id: crypto.randomUUID(),
            scope: 'sequence',
            hz,
            kind: 'chapter',
            name: 'Section ' + (i + 1),
            color: '#4285ff',
            sample: i * hz * (long ? 60 : 5)
          }))
          validate(p)
          return p
        }
      )
    },
    7200000
  )

test('Audio variants', async () => {
  const id = 'BARA_AUDIO_ENGINE_DEMO'
  await example(id, () => {
    throw Error('Create the 60s project first')
  }, [
    ['Mono_44100', { format: 'wav', audio: 'pcm_s16le', sample: 44100, channels: 1 }, 60],
    ['Float_96000', { format: 'wav', audio: 'pcm_f32le', sample: 96000, channels: 2 }, 60]
  ])
}, 120000)
