import { boardFor } from '../mixer/board'
import { initialRoles, productionDuck } from '../duck/presets'
import {
  applyAudioAutomationPlan,
  createAudioAutomationPlan,
  regenerateAudioAutomationPlan,
  timing,
  duckOnly
} from '../duck/plan'
import { frameToSample } from '../audio/clock'
import { stable, type Block } from './model'
import { base, endOf, overlap, type Draft } from './draft'
import type { MediaAsset, TimelineClip } from '../project'
import type { Event } from './events'
function audio(
  d: Draft,
  m: MediaAsset,
  id: string,
  track: string,
  at: number,
  len: number,
  level: number,
  fade: number,
  offset = 0
): TimelineClip {
  const span = Math.min(m.metadata.duration ?? 0, offset + len / d.fps)
  return {
    ...base(track, id, m.name, at, len),
    type: 'audio',
    assetId: m.id,
    sourceInFrame: Math.floor(offset * d.fps),
    sourceOutFrame: Math.ceil(span * d.fps),
    sourceSeconds: { start: offset, end: span },
    audio: {
      gainDb: level,
      muted: false,
      pan: 0,
      fadeIn: Math.min(fade, len / d.fps / 2),
      fadeOut: Math.min(fade, len / d.fps / 2)
    }
  }
}
function musicLevel(d: Draft, x: TimelineClip, blocks: Block[]) {
  if (x.type !== 'audio' || !blocks.some((b) => b.link?.musicDb !== undefined)) return
  const hz = d.clock.sampleRate,
    r = d.clock.frameRate
  const local = (frame: number) => frameToSample(frame, r, hz) - frameToSample(x.startFrame, r, hz)
  const values = new Map<number, number>()
  let last = 0
  for (const { scene, link } of blocks) {
    if (!overlap(scene.start, scene.end, x.startFrame, endOf(x))) continue
    const at = local(Math.max(x.startFrame, scene.start)),
      value = link?.musicDb ?? 0
    if (at > 0 && last !== value) values.set(Math.max(0, at - Math.round(0.08 * hz)), last)
    values.set(at, value)
    last = value
  }
  if (values.size)
    x.audio.edit = {
      version: 1,
      hz,
      points: [...values]
        .sort(([a], [b]) => a - b)
        .map(([sample, valueDb]) => ({ id: stable(x.id, sample), sample, valueDb, mode: 'smooth' }))
    }
}
export function music(d: Draft, total: number, blocks: Block[]) {
  const c = d.c
  if (!d.target.has('global') || !c.music || !c.song) return
  const songs = [c.song, ...(c.otherSong ? [c.otherSong] : [])]
  let at = Math.round(c.musicFrom * d.fps)
  const end = c.musicTo ? Math.min(total, Math.round(c.musicTo * d.fps)) : total
  if (at >= end) {
    d.log('range', at, 'A2', 'critical')
    return
  }
  for (let i = 0; at < end && i < 5000; i++) {
    if (!c.repeat && i >= songs.length) break
    const m = d.assets.get(songs[i % songs.length])
    if (!m || m.type !== 'audio' || d.offline.has(m.id)) {
      d.log('offline', at, 'A2', 'critical')
      break
    }
    const loop = i >= songs.length ? m.audioLibrary?.note.loop : undefined
    const from = loop?.[0] ?? 0,
      limit = Math.min(loop?.[1] ?? Infinity, m.metadata.duration ?? 0)
    const length = Math.min(end - at, Math.floor((limit - from) * d.fps + 1e-5))
    if (length < 1) break
    const cross = Math.min(Math.round(c.cross * d.fps), Math.floor(length / 3))
    const track = c.cross && i % 2 ? 'A4' : 'A2'
    const id = stable(d.s.id, 'music', i)
    const x = audio(d, m, id, track, at, length, c.volume, cross ? cross / d.fps : c.fade, from)
    musicLevel(d, x, blocks)
    if (!d.put(x, undefined, 'UpdateMusicFade')) break
    at += length
    if (at < end && (c.repeat || i + 1 < songs.length)) at -= cross
  }
  if (at < end) d.log('music', at, String(end - at))
}
export function effects(d: Draft, events: Event[], total: number) {
  const c = d.c
  if (!c.effects) return
  const last = new Map<string, number>()
  for (const e of events.sort((a, b) => a.at - b.at)) {
    const sid = c.sounds.find((a) => a.event === e.type)?.id ?? (e.type === c.event ? c.sound : undefined)
    if (!sid || !d.target.has(e.block.scene.id)) continue
    const m = d.assets.get(sid)
    if (!m || m.type !== 'audio' || !m.metadata.duration || d.offline.has(sid)) {
      d.log('offline', e.at, 'A3', 'warning')
      continue
    }
    const len = Math.min(total - e.at, Math.ceil(m.metadata.duration * d.fps))
    const near = d.s.tracks.some(
      (t) =>
        (t.id === 'A3' || t.role === 'soundEffects') &&
        t.clips.some(
          (x) => x.assetId === sid && Math.abs(x.startFrame - e.at) < Math.max(1, c.minGap * d.fps)
        )
    )
    if (near || len < 1 || e.at - (last.get(sid) ?? -Infinity) < Math.max(1, c.minGap * d.fps)) {
      d.log('sound', e.at, m.name, 'info')
      continue
    }
    const tracks = d.s.tracks.filter((t) => t.id === 'A3' || t.role === 'soundEffects').slice(0, c.maxSounds)
    const track = tracks.find(
      (t) => !t.locked && !t.clips.some((x) => overlap(x.startFrame, endOf(x), e.at, e.at + len))
    )
    if (!track) {
      d.log('sound', e.at, m.name)
      continue
    }
    const id = stable(e.block.scene.id, sid, e.type, e.at)
    if (d.put(audio(d, m, id, track.id, e.at, len, -15, 0.025), e.block.scene, 'MoveSoundEffect', e.type)) {
      last.set(sid, e.at)
      e.block.scene.effects.push(id)
    }
  }
}
export function duck(d: Draft, blocks: Block[], total: number) {
  const c = d.c,
    s = d.s,
    hz = d.clock.sampleRate
  if (!c.duck || !d.target.has('global') || !s.tracks.some((t) => t.id === 'A2' && t.clips.length)) return
  if (s.autoMix || s.tracks.some((t) => t.kind === 'audio' && t.automation?.length)) {
    d.log('duck', 0, 'A2')
    return
  }
  const config = productionDuck(initialRoles(boardFor(s)))
  config.detectionMode = 'timestamps'
  const ranges = blocks.flatMap((b) =>
    b.lines.flatMap((a) =>
      a.track && a.end > a.start
        ? [
            {
              sourceTrackId: a.track,
              source:
                a.source === 'tts'
                  ? ('tts' as const)
                  : a.transcript.length
                    ? ('whisper' as const)
                    : ('import' as const),
              startSample: a.start,
              endSample: a.end
            }
          ]
        : []
    )
  )
  if (!ranges.length) {
    d.log('duck', 0, 'A1')
    return
  }
  for (const role of config.roles) if (ranges.some((x) => x.sourceTrackId === role.id)) role.kind = 'voice'
  const plan = createAudioAutomationPlan(s, config, hz, frameToSample(total, d.clock.frameRate, hz))
  plan.planId = stable(s.id, 'duck')
  plan.voiceRegions = timing(s, config, d.clock, ranges).map((x, i) => ({ ...x, id: stable(plan.planId, i) }))
  const adjusted = duckOnly(regenerateAudioAutomationPlan(plan))
  adjusted.generatedEnvelopes.forEach((x, i) => {
    x.id = stable(plan.planId, 'env', i)
    x.points.forEach((v, j) => {
      v.id = stable(x.id, j)
    })
  })
  const result = applyAudioAutomationPlan(adjusted, s)
  s.autoMix = result.autoMix
  if (s.autoMix) {
    d.remember(plan.planId, 'global', 'mix', { ...s.autoMix, id: plan.planId })
    d.ops.push({
      id: plan.planId,
      type: 'UpdateAudioAutomation',
      scene: 'global',
      track: 'A2',
      at: 0,
      length: total
    })
  }
}
