import { resolve, join } from 'node:path'
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import {
  active,
  initialTransform,
  newProject,
  type Project,
  type TimelineClip
} from '../../src/shared/project'
import { emptyBook, makeCue } from '../../src/shared/subtitles/model'
import { inspectMedia } from '../../src/main/media/analysis'
import { decode } from '../../src/main/services/files'
import { probe, selectStream } from '../../src/main/engine/probe'
import { sample } from '../../src/main/services/rhythm'
import { analyzeBlock } from '../../src/shared/rhythm/signal'
import { initial } from '../../src/shared/rhythm/profiles'
import type { Signal } from '../../src/shared/rhythm/model'
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
const folder = resolve('test-output/Editing46/Source')
const media = resolve('test-output/Camera42/Source')
export function clicks(seconds: number, bpm: number) {
  const data = new Float32Array(seconds * 8000)
  for (let i = 0; 0.25 + (i * 60) / bpm < seconds; i++) {
    const n = Math.round((0.25 + (i * 60) / bpm) * 8000)
    for (let j = 0; j < 56; j++) data[n + j] = (j % 2 ? -0.4 : 0.4) * (1 - j / 56) * (i % 4 ? 0.6 : 1)
  }
  return data
}
export function wave(data: Float32Array) {
  const file = Buffer.alloc(44 + data.length * 2)
  file.write('RIFF')
  file.writeUInt32LE(file.length - 8, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(8000, 24)
  file.writeUInt32LE(16000, 28)
  file.writeUInt16LE(2, 32)
  file.writeUInt16LE(16, 34)
  file.write('data', 36)
  file.writeUInt32LE(data.length * 2, 40)
  data.forEach((v, i) => file.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, v))), 44 + 2 * i))
  return file
}
export function item(
  p: Project,
  index: number,
  trackId: string,
  startFrame: number,
  durationFrames: number,
  sourceInFrame = 0
): TimelineClip {
  const asset = p.mediaAssets[index],
    base = {
      trackId,
      id: crypto.randomUUID(),
      startFrame,
      durationFrames,
      sourceInFrame,
      sourceOutFrame: sourceInFrame + durationFrames,
      sourceSeconds: { start: sourceInFrame / 30, end: (sourceInFrame + durationFrames) / 30 },
      assetId: asset.id,
      enabled: true,
      name: asset.name,
      effects: [],
      keyframes: [],
      transform: { ...initialTransform }
    }
  const c: TimelineClip =
    asset.type === 'audio'
      ? { ...base, type: 'audio', audio: { gainDb: 0, muted: false, pan: 0 } }
      : { ...base, type: asset.type === 'image' ? 'image' : 'video' }
  active(p)
    .tracks.find((t) => t.id === trackId)!
    .clips.push(c)
  return c
}
export const cases = [
  'Original',
  'SmartCut',
  'SilenceRemoval',
  'BeatSync',
  'Transitions',
  'JCut_LCut',
  'MatchCut',
  'BRoll',
  'SpeedRamp'
]
export async function fixture(name: string) {
  mkdirSync(folder, { recursive: true })
  const p = newProject('Editing ' + name, {
      ...newProject().settings,
      width: 1280,
      height: 720,
      frameRate: { num: 30, den: 1 }
    }),
    s = active(p),
    opt = initial(),
    signals: Signal[] = []
  const pulse = join(folder, 'Pulse.wav'),
    voice = join(folder, 'Voice.wav'),
    combo = join(folder, 'Scenes.mp4')
  if (!existsSync(pulse)) writeFileSync(pulse, wave(clicks(16, 120)), { flag: 'wx' })
  if (!existsSync(combo))
    execFileSync(
      ff,
      [
        '-v',
        'error',
        '-n',
        '-i',
        join(media, 'Cycle.mp4'),
        '-vf',
        "negate=enable='between(t,3,5.999)'",
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        combo
      ],
      { windowsHide: true }
    )
  const src = decode(readFileSync('test-output/Ranking45/Ranking_Sample_Project.barastudio', 'utf8'))
  if (!existsSync(voice)) {
    const pcm = await sample(
      ff,
      src.mediaAssets[12].absolutePath,
      {
        id: 'speech',
        start: 0,
        seconds: 3,
        stream: -1,
        token: crypto.randomUUID(),
        op: 'sample',
        kind: 'audio',
        hz: 30
      },
      new AbortController().signal
    )
    const words = new Float32Array(pcm.buffer),
      sound = new Float32Array(13 * 8000)
    sound.set(words)
    sound.set(
      words.map((n) => n * 0.064),
      5 * 8000
    )
    sound.set(words, 10 * 8000)
    for (let i = 80000; i < sound.length; i++) sound[i] += 0.005 * Math.sin(i * 0.137)
    writeFileSync(voice, wave(sound), { flag: 'wx' })
  }
  const add = async (path: string) => {
    const m = await inspectMedia(path)
    if (m.type === 'video' && !m.metadata.duration) {
      const meta = await probe(resolve('resources/ffmpeg/win32-x64/ffprobe.exe'), path),
        v = selectStream(meta, 'video')
      Object.assign(m.metadata, {
        duration: meta.duration,
        width: v?.width,
        height: v?.height,
        frameRate: 30,
        hasAudio: !!selectStream(meta, 'audio')
      })
    }
    m.preview = 'supported'
    p.mediaAssets.push(m)
    return p.mediaAssets.length - 1
  }
  const scan = async (c: TimelineClip, kind: 'voice' | 'music' | 'picture') => {
    const m = p.mediaAssets.find((a) => a.id === c.assetId)!
    const data = await sample(
      ff,
      m.absolutePath,
      {
        id: m.id,
        start: c.sourceInFrame / 30,
        seconds: c.durationFrames / 30,
        stream: -1,
        token: crypto.randomUUID(),
        op: 'sample',
        kind: kind === 'picture' ? 'video' : 'audio',
        hz: 30
      },
      new AbortController().signal
    )
    signals.push(
      analyzeBlock({ id: c.id, profile: opt.profile, data, kind, at: c.startFrame, fps: 30, hz: 30 })
    )
  }
  const sensor = await add(join(media, 'Sensor.mp4'))
  opt.profile.frequency = 1
  switch (name) {
    case 'Original':
    case 'SmartCut': {
      const c = item(p, await add(combo), 'V1', 0, 300)
      await scan(c, 'picture')
      opt.features = ['Scene']
      break
    }
    case 'SilenceRemoval': {
      item(p, sensor, 'V1', 0, 390)
      const c = item(p, await add(voice), 'A1', 0, 390)
      s.captions = emptyBook(s)
      const t = s.captions.tracks[0],
        text = active(src).captions!.tracks[0].cues[2].text
      t.cues = [0, 150, 300].map((a) => makeCue(t.id, text, a, a + 87))
      opt.features = ['Silence']
      opt.regions = [{ start: 240, end: 300, locked: false, reason: 'Pause' }]
      await scan(c, 'voice')
      break
    }
    case 'BeatSync': {
      const pts = [0, 65, 130, 185, 250, 305, 360]
      for (let i = 1; i < pts.length; i++) item(p, sensor, 'V1', pts[i - 1], pts[i] - pts[i - 1], i * 160)
      await scan(item(p, await add(pulse), 'A2', 0, 360), 'music')
      opt.features = ['Beat']
      opt.profile.strength = 1
      opt.profile.shift = 8
      opt.regions = [{ start: 180, end: 190, reason: 'Manual', locked: true }]
      break
    }
    case 'JCut_LCut':
    case 'Transitions': {
      const tone = await add(pulse)
      for (let i = 0; i < 3; i++) {
        item(p, sensor, 'V1', 90 * i, 90, 45 + 240 * i)
        if (name === 'JCut_LCut') item(p, tone, 'A4', 90 * i, 90, 30 + 120 * i)
      }
      opt.features = name === 'Transitions' ? ['Transition'] : ['J', 'L']
      break
    }
    case 'MatchCut': {
      await scan(item(p, sensor, 'V1', 0, 90, 30), 'picture')
      await scan(item(p, await add(join(media, 'Cycle.mp4')), 'V1', 90, 90, 120), 'picture')
      opt.features = ['Match']
      break
    }
    case 'BRoll': {
      const clip = item(p, sensor, 'V1', 0, 210)
      clip.name = 'Cycle · movement'
      const m = p.mediaAssets[await add(join(media, 'Cycle.mp4'))]
      opt.features = ['BRoll']
      opt.allowed = [m.id]
      opt.pip = true
      break
    }
    default:
      item(p, sensor, 'V1', 0, 240)
      opt.features = ['Ramp']
  }
  return { p, opt, signals }
}
