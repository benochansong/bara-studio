import { test, expect } from 'vitest'
import { existsSync, copyFileSync, readFileSync, mkdirSync, writeFileSync, constants } from 'node:fs'
import { join, resolve } from 'node:path'
import { example, type Spec } from './examplePipeline'
import { active, type Project, projectSchema } from '../src/shared/project'
import { boardFor, createBus, writeBoard } from '../src/shared/mixer/board'
import { BufferPool, type Channel } from '../src/main/audio/mix'
import { isSound } from '../src/shared/audio/model'
import { initialRoles, preset } from '../src/shared/duck/presets'
import { applyAudioAutomationPlan, createAudioAutomationPlan } from '../src/shared/duck/plan'
import { isSpeech } from '../src/shared/duck/detect'
import { revision } from '../src/shared/duck/model'
import { analyze } from '../src/main/duck/analyze'
import { makeCue, emptyBook } from '../src/shared/subtitles/model'
import { template } from '../src/shared/titles/templates'
import { titleClip } from '../src/shared/titles/plan'
import { decode } from '../src/main/services/files'
const lines = readFileSync('tests/fixtures/library.ko.txt', 'utf8').trim().split(/\r?\n/)
const music = [
    'Calm Documentary',
    'Technology Pulse',
    'Industrial Rhythm',
    'Corporate Light',
    'Minimal Piano'
  ],
  beds = ['Machine Drone', 'Technical Laboratory', 'Industrial Hum', 'Office Hum', 'Soft Wind']
async function build(p: Project, long: boolean, id: string, length: number) {
  const s = active(p),
    hz = 48000
  p.name = id
  s.captions = emptyBook(s)
  const audio = s.tracks.filter((t) => t.kind === 'audio')
  audio.forEach((t, i) => {
    t.volume = [-2, -9, -12, -13][i]
    t.name = ['Narration', 'Background Music', 'Sound Effects', 'Ambient Sound'][i]
  })
  const add = (idx: number, at: number, seconds: number, from: number, name: string) => {
    const t = audio[idx],
      asset = p.mediaAssets.find((a) => a.name === name + '.wav')!,
      clip = structuredClone(audio[0].clips[0])
    if (!isSound(clip)) throw Error()
    const frames = Math.round(seconds * 30),
      first = Math.round(from * 30)
    Object.assign(clip, {
      id: crypto.randomUUID(),
      trackId: t.id,
      name,
      assetId: asset.id,
      startFrame: Math.round(at * 30),
      durationFrames: frames,
      sourceInFrame: first,
      sourceOutFrame: first + frames,
      sourceSeconds: undefined
    })
    clip.audio.fadeIn = idx === 1 || idx === 3 || idx === 5 || idx === 7 ? 0.25 : 0.008
    clip.audio.fadeOut = idx === 1 || idx === 3 || idx === 5 || idx === 7 ? 0.35 : 0.04
    t.clips.push(clip)
  }
  if (long)
    for (let i = 0; i < 4; i++) {
      const t = { ...audio[i], id: 'A' + (5 + i), name: audio[i].name + ' II', clips: [] }
      audio.push(t)
      s.tracks.push(t)
    }
  const cues = s.captions.tracks[0].cues
  const cue = (i: number, at: number, len: number, second = false) => {
    add(second ? 4 : 0, at, len, 1.8 + 7.5 * i, 'Narrator')
    cues.push({ ...makeCue('S1', lines[i], Math.round(at * 30), Math.round((at + len) * 30)), styleId: 6 })
  }
  if (long) for (let i = 0; i < 300; i++) cue(2, i * 4 + 0.2, 3.5, i % 2 === 1)
  else
    for (const [at, first, count] of [
      [10, 0, 4],
      [45, 5, 5],
      [90, 11, 5],
      [135, 18, 5]
    ])
      for (let j = 0; j < count; j++) cue(first + j, at + 6 * j, 5.6)
  for (let i = 0; i < length / 12; i++) {
    const bank = long && i % 2 ? 4 : 0
    add(1 + bank, 12 * i, 12, 0, music[i % 5])
    add(3 + bank, 12 * i, 12, 0, beds[i % 5])
  }
  for (let i = 0; i < length / 10; i++) add(long && i % 2 ? 6 : 2, 10 * i + 0.5, 1, 0, 'Rank Reveal')
  audio[0].clips.shift()
  const f = template(1, '미래 산업 기술과 새로운 직업')
  f.size = 45
  f.color = '#ffffff'
  s.tracks.find((t) => t.id === 'V4')!.clips.push(titleClip(f, 'V4', 0, 210))
  for (const [i, at] of [0, 10, 35, 45, 75, 90, 120, 135, 165].entries())
    s.markers.push({
      id: crypto.randomUUID(),
      frame: at * 30,
      name: [
        'Opening',
        'Narration',
        'Recovery',
        'Industry',
        'Transition',
        'Ranking',
        'Recovery II',
        'Careers',
        'Closing'
      ][i]
    })
  const b = createBus(createBus(boardFor(s), 'VO', 'bus', ['A1', 'A5']), 'Beds', 'bus', [
    'A2',
    'A4',
    'A6',
    'A8'
  ])
  Object.assign(s, writeBoard(s, b))
  const checked = projectSchema.parse(p),
    seq = active(checked),
    board = boardFor(seq)
  const channels: Channel[] = seq.tracks.flatMap((track) =>
    track.clips.filter(isSound).map((clip) => {
      const a = p.mediaAssets.find((f) => f.id === clip.assetId)!
      return {
        clip,
        track,
        source: {
          path: a.absolutePath,
          stream: 0,
          mono: a.metadata.channels === 1,
          duration: a.metadata.duration ?? undefined
        }
      }
    })
  )
  const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe'),
    pool = new BufferPool(),
    start = performance.now(),
    cpu = process.cpuUsage()
  const config = preset(initialRoles(board))
  config.thresholdDb = -40
  const seed = createAudioAutomationPlan(seq, config, hz, length * hz)
  let last = -1
  const plan = await analyze(
    { ff, pool, clock: p.settings, hz, signal: new AbortController().signal },
    channels,
    board,
    seed,
    [],
    (x) => {
      if (Math.floor(10 * x) > last) {
        last = Math.floor(10 * x)
        console.log('analysis', last, performance.now() - start, process.memoryUsage().rss)
      }
    }
  )
  const stats = {
    elapsed: performance.now() - start,
    cpu: process.cpuUsage(cpu),
    rss: process.resourceUsage().maxRSS,
    points: plan.generatedEnvelopes.reduce((n, e) => n + e.points.length, 0),
    speech: plan.voiceRegions.filter(isSpeech).length,
    levels: plan.levelingAdjustments.length,
    conflicts: plan.conflicts.length,
    loud: plan.loudnessResults,
    tracks: audio.map((t) => t.clips.length),
    cues: cues.length
  }
  console.log(stats)
  expect(stats.speech).toBeGreaterThanOrEqual(long ? 300 : 15)
  const next = applyAudioAutomationPlan(plan, seq)
  expect(seq.autoMix).toBeUndefined()
  Object.assign(seq, next)
  const verify = active(projectSchema.parse(checked))
  expect(revision(verify)).toBe(plan.sourceRevision)
  writeFileSync(resolve('test-output', id, 'Reports', 'Analysis.json'), JSON.stringify(stats, null, 2))
  return checked
}
for (const long of [true, false])
  test(
    long ? 'duck long' : 'duck short',
    async () => {
      const length = long ? 1200 : 180,
        n = length * 30,
        id = long ? 'BARA_AUTO_MIX_LONGFORM' : 'BARA_AUTO_DUCKING_DEMO'
      const dir = resolve('test-output', id, 'Media')
      mkdirSync(dir, { recursive: true })
      for (const file of [...music, ...beds, 'Rank Reveal', 'Narrator']
        .map((f) => f + '.wav')
        .concat(Array.from({ length: 7 }, (_, i) => 'Panel' + i + '.png'))) {
        if (!existsSync(join(dir, file)))
          copyFileSync(
            resolve('test-output/BARA_AUDIO_LIBRARY_DEMO/Media', file),
            join(dir, file),
            constants.COPYFILE_EXCL
          )
      }
      const specs: Spec = [[id, { width: 1920, height: 1080, fps: '30', crf: 20 }, n]]
      for (const [i, name] of [
        'Narration_Processed',
        'Music_Ducked',
        'Ambient_Ducked',
        'Sound_Effects',
        'Master_AutoMix',
        'BARA_AUTO_MIX_BEFORE',
        'BARA_AUTO_MIX_AFTER',
        'Music_Original',
        'Ambient_Original',
        'Narration_Original',
        'Master_Original'
      ].entries()) {
        if (long && i > 4) continue
        const tr = [1, 2, 4, 3, 0, 0, 0, 2, 4, 1, 0][i]
        specs.push([
          name,
          { format: 'wav', audio: 'pcm_s24le', sample: 48000, channels: 2 },
          n,
          [],
          0,
          undefined,
          {
            autoMode: i === 5 || i >= 7 ? 'original' : 'processed',
            mixerTap: tr
              ? { ids: long ? ['A' + tr, 'A' + (tr + 4)] : ['A' + tr], stage: 'postPan' }
              : undefined
          }
        ])
      }
      await example(
        id,
        (put) => {
          put('Narrator', 'A1', 0, 1)
          for (let i = 0; i < length / 12; i++)
            put('Panel' + (long ? i % 7 : Math.min(6, Math.floor(i / 2))), 'V1', i * 12, 12)
        },
        specs,
        false,
        (p) => build(p, long, id, length)
      )
      const restored = active(decode(readFileSync(join(dir, '..', id + '.barastudio'), 'utf8')))
      expect(boardFor(restored).autoMix).toBeDefined()
    },
    10800000
  )
