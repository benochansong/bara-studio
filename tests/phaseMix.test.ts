import { expect, test } from 'vitest'
import { resolve, join } from 'node:path'
import { mkdirSync, copyFileSync, existsSync, readFileSync, writeFileSync, constants } from 'node:fs'
import { probe } from '../src/main/engine/probe'
import { detect, engineRoot, testHardware } from '../src/main/engine/binary'
import { example, type Spec } from './examplePipeline'
import { active } from '../src/shared/project'
import { boardFor, writeBoard } from '../src/shared/mixer/board'
import { makeEffect } from '../src/shared/mixer/schema'
import { stemNames } from '../src/shared/mixer/stems'
import { base } from '../src/shared/sync/draft'
import { run } from '../src/main/engine/runner'
const id = 'Phase3_Mix_검증',
  root = resolve('test-output', id),
  dir = join(root, 'Media'),
  output = join(root, 'Exports')
const bin = engineRoot(process.cwd(), false)
test('Hardware trial via installed FFmpeg', async () => {
  mkdirSync(root, { recursive: true })
  const caps = await detect(bin)
  await testHardware(caps, root, join(root, 'journal'), new AbortController().signal, () => {})
  writeFileSync(
    join(root, 'Hardware.json'),
    JSON.stringify(
      { runtime: caps.runtime, ffmpeg: caps.ffmpeg?.version, ffprobe: caps.ffprobe?.version },
      null,
      2
    )
  )
  expect(caps.runtime.libx264).toBe('supported')
}, 900000)
test('Render 18 mixed-rate PCM combinations, named stems and signal taps', async () => {
  mkdirSync(dir, { recursive: true })
  const tone = resolve('tests/fixtures/tone.wav')
  if (!existsSync(join(dir, 'Tone.wav'))) copyFileSync(tone, join(dir, 'Tone.wav'), constants.COPYFILE_EXCL)
  const ff = join(bin, 'ffmpeg.exe'),
    fp = join(bin, 'ffprobe.exe')
  for (const rate of [44100, 96000]) {
    const file = join(dir, '테스트 신호 ' + rate + '.wav')
    if (!existsSync(file))
      await run(ff, [
        '-v',
        'error',
        '-nostdin',
        '-i',
        tone,
        '-ar',
        String(rate),
        '-ac',
        rate === 44100 ? '1' : '2',
        '-c:a',
        rate === 44100 ? 'pcm_s16le' : 'pcm_f32le',
        file
      ])
  }
  const spec: Spec = []
  for (const sample of [44100, 48000, 96000] as const)
    for (const channels of [1, 2] as const)
      for (const audio of ['pcm_s16le', 'pcm_s24le', 'pcm_f32le'] as const)
        spec.push([[sample, channels, audio].join('_'), { format: 'wav', sample, audio, channels }, 60])
  const opt = { format: 'wav', audio: 'pcm_s24le', sample: 48000, channels: 2 } as const
  for (const [i, name] of stemNames.entries()) {
    const ids = i < 4 ? ['A' + (i + 1)] : []
    spec.push([
      name,
      opt,
      60,
      ids,
      0,
      undefined,
      ids.length ? { mixerTap: { ids, stage: 'postPan' } } : undefined
    ])
  }
  for (const stage of ['preGain', 'postFX', 'postFader'] as const)
    spec.push([stage, opt, 60, ['A1'], 0, undefined, { mixerTap: { ids: ['A1'], stage } }])
  await example(
    id,
    () => {},
    spec,
    false,
    (p) => {
      const s = active(p)
      for (let i = 0; i < 4; i++) {
        const t = s.tracks.find((t) => t.id === 'A' + (i + 1))!,
          a = p.mediaAssets[i % 3]
        expect(a.metadata.duration).toBeGreaterThanOrEqual(0.5)
        t.clips.push({
          ...base(t.id, 'snd' + i, a.name, i * 15, 15),
          type: 'audio',
          assetId: a.id,
          audio: { gainDb: -12, pan: i ? 20 : -20, muted: false, fadeIn: 0.01, fadeOut: 0.01 }
        })
      }
      const b = boardFor(s),
        a = b.channels.find((c) => c.id === 'A1')!
      a.faderDb = -6
      a.inserts.push(makeEffect('highPass'))
      Object.assign(s, writeBoard(s, b))
      return p
    }
  )
  for (const [name, v] of spec) {
    const file = join(output, name + '.wav'),
      s = (await probe(fp, file)).streams[0]
    expect([s.sample, s.channels, s.codec, Number(s.details.duration_ts)]).toEqual([
      v.sample,
      v.channels,
      v.audio,
      2 * v.sample!
    ])
    const data = JSON.parse(readFileSync(join(root, 'Reports', name + '.json'), 'utf8'))
    expect(data.outputLoudness.peak).toBeGreaterThan(0)
    expect(data.outputLoudness.clips).toBe(0)
  }
}, 1800000)
