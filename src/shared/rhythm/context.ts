import { active, contentLength, sequenceSettings, type Project, type TimelineClip as Clip } from '../project'
import { end, rate } from '../transitions/timing'
import { editingContext } from '../ranking/quality'
import { digest } from '../duck/model'
import type { Config, EditingContext, Signal, Signature, Region } from './model'

export function revision(p: Project) {
  const s = active(p)
  return digest([
    p.id,
    sequenceSettings(p),
    { ...s, rhythm: undefined, updatedAt: undefined },
    p.mediaAssets.map((m) => [
      m.id,
      m.absolutePath,
      m.modifiedAt,
      m.bytes,
      m.metadata.duration,
      m.tags,
      m.license
    ])
  ])
}
export const overlap = (a: number, b: number, x: Region) => a < x.end && b > x.start
export const picture = (c: Clip) => c.type === 'video' || c.type === 'image'
export const fixed = (c: Clip) => {
  const g = c.type === 'text' && c.text.motionGraphic
  return !!(
    c.metadata?.locked ||
    c.keyframes.length ||
    c.animation ||
    c.camera?.locked ||
    c.camera?.excluded ||
    c.camera?.layers.length ||
    c.effects.length ||
    c.grades?.length ||
    c.remap ||
    c.holdSeconds !== undefined ||
    (c.playbackRate ?? 1) !== 1 ||
    (c.type === 'audio' &&
      (c.audio.edit?.locked ||
        c.audio.edit?.points?.length ||
        c.audio.edit?.crossIn ||
        c.audio.edit?.crossOut)) ||
    (g && (g.timeLocked || g.locked || g.layers.some((l) => l.locked)))
  )
}
export function reading(c: Clip, hz: number, floor: number) {
  if (c.type !== 'text') return 0
  const g = c.text.motionGraphic,
    value =
      g?.layers
        .filter((l) => l.visible)
        .map((l) => l.text)
        .join(' ')
        .trim() || c.text.value
  const seconds =
    Math.max(floor, value.length / 12, value.split(/\s+/).length / 3) +
    (value.match(/\d[\d,.]*/g)?.length ?? 0) * 0.25 +
    (value.split('\n').length - 1) * 0.18 +
    Math.min(16, g?.visualization?.data.rows.length ?? 0) * 0.42
  return Math.ceil(seconds * hz) + (g?.entry ?? 0) + (g?.exit ?? 0)
}
export function matchScore(a: Signature, b: Signature) {
  const dist = (x: number[], y: number[]) => x.reduce((sum, v, i) => sum + Math.abs(v - y[i]), 0) / x.length
  return Math.max(
    0,
    1 -
      (dist(a.rgb, b.rgb) * 0.22 +
        Math.abs(a.luma - b.luma) * 0.12 +
        Math.abs(a.edge - b.edge) * 0.16 +
        Math.abs(a.center - b.center) * 0.15 +
        dist(a.shape, b.shape) * 0.24 +
        Math.abs(a.motion - b.motion) * 0.11)
  )
}
export function analyzeSequence(
  p: Project,
  opt: Config,
  signals: Signal[] = [],
  offline: string[] = []
): EditingContext {
  const s = active(p),
    fps = rate(p),
    duration = contentLength(s),
    regions = [...opt.regions],
    notes: EditingContext['notes'] = [],
    profile = opt.profile
  const byId = new Map(signals.map((x) => [x.id, x])),
    all = s.tracks.flatMap((t) => t.clips).sort((a, b) => a.startFrame - b.startFrame)
  const protect = (start: number, end: number, reason: string, locked = false) => {
    if (end > start) regions.push({ start, end, reason, locked })
  }
  const issue = (at: number, reason: string, target: string) => notes.push({ at, reason, target })
  const seen = new Map<string, number>(),
    shots: number[] = [],
    density = Array<number>(80).fill(0)
  let repeated = 0,
    short = 0
  const assets = new Set(p.mediaAssets.map((m) => m.id))
  for (const c of all) {
    const track = s.tracks.find((t) => t.id === c.trackId)!,
      a = c.startFrame,
      b = end(c),
      sig = byId.get(c.id)
    if (track.locked || fixed(c) || !c.enabled) protect(a, b, 'Locked', true)
    if (c.assetId && (!assets.has(c.assetId) || offline.includes(c.assetId))) {
      protect(a, b, 'Offline', true)
      issue(a, 'Offline', c.id)
    }
    const graphic = c.type === 'text' && c.text.motionGraphic
    if (c.type === 'text') {
      protect(a, b, graphic && graphic.visualization ? 'Chart' : 'Title')
      if (c.durationFrames < reading(c, fps, profile.reading)) {
        issue(a, 'Read', c.id)
        short++
      }
    }
    if (
      c.type === 'audio' &&
      (track.role === 'narration' || c.metadata?.narration || opt.speech === c.trackId)
    ) {
      let t = a
      for (const gap of sig?.silence ?? []) {
        protect(t, gap.start, 'Speech')
        t = gap.end
      }
      protect(t, b, 'Speech')
    }
    if (picture(c)) {
      shots.push(c.durationFrames / fps)
      if (c.durationFrames / fps > profile.maximum) issue(a, 'Static', c.id)
      if (c.durationFrames / fps < profile.minimum) issue(a, 'Fast', c.id)
      if (c.camera?.poses.some((v) => v.zoom > 1.2)) issue(a, 'Zoom', c.id)
      const signature = sig?.first
      if (signature && signature.edge > 0.01) {
        const k = 'shape' + signature.shape.map((n) => (n > signature.luma ? 1 : 0)).join('')
        if (seen.has(k)) issue(a, 'Similar', c.id)
        seen.set(k, a)
      }
    }
    const key = c.type === 'text' ? c.text.value.trim() : c.assetId + '/' + c.sourceInFrame
    if (key && seen.has(key)) {
      issue(a, 'Repeat', c.id)
      repeated++
    }
    if (key) seen.set(key, a)
    if (c.type !== 'audio') density[Math.floor((80 * a) / duration)]++
  }
  for (const m of s.markers)
    if (
      !m.name.startsWith('Rhythm ·') &&
      !s.ranking?.chapters.some(
        (ch) =>
          ch.start === m.frame &&
          ch.frames === m.durationFrames &&
          !m.comment &&
          m.name ===
            (
              (ch.rank ? '#' + ch.rank + '  ' : '') +
                (ch.item
                  ? s.ranking!.snapshot.find((row) => row.id === ch.item)?.title
                  : ch.scenes[0]?.heading) || ch.id
            ).slice(0, 100)
      )
    )
      protect(m.frame, m.frame + Math.max(1, m.durationFrames ?? 1), 'Manual', true)
  for (const t of s.captions?.tracks ?? [])
    for (const q of t.cues) protect(q.startFrame, q.endFrame, 'Caption', !!(t.locked || q.locked))
  for (const q of s.transcript?.segments ?? []) {
    const a = Math.floor(q.start * fps),
      b = Math.ceil(q.end * fps)
    protect(a, b, 'Transcript', q.locked)
    const text = q.edited ?? q.text
    if (seen.has(text) || /(^|\s)(um+|uh+|음+|어+)(\s|$)/i.test(text)) issue(a, 'Retake', q.id)
    seen.set(text, a)
  }
  const ranked = s.ranking ? editingContext(s.ranking, p) : []
  for (const scene of ranked) {
    const c = s
      .ranking!.chapters.find((c) => c.id === scene.chapterId)!
      .scenes.find((v) => v.id === scene.sceneId)!
    protect(c.start, c.start + c.frames, 'Ranking', !!scene.lockedCutPoints.length)
    if (c.frames < Math.max(scene.dataReadingDuration, c.delay + c.voiceFrames)) issue(c.start, 'Read', c.id)
  }
  for (const [i, t] of (s.transitions ?? []).entries()) {
    protect(t.startFrame, t.endFrame, 'Transition', t.locked)
    if (
      i > 1 &&
      s.transitions![i - 1].presetId === t.presetId &&
      s.transitions![i - 2].presetId === t.presetId
    )
      issue(t.cutFrame, 'RepeatFX', t.id)
  }
  shots.sort((a, b) => a - b)
  const n = shots.length
  return {
    sequenceId: s.id,
    revision: revision(p),
    fps,
    duration,
    regions,
    signals,
    notes,
    stats: {
      shots: n,
      mean: shots.reduce((a, b) => a + b, 0) / (n || 1),
      median: n ? (shots[Math.floor(n / 2)] + shots[Math.floor((n - 1) / 2)]) / 2 : 0,
      cpm: (Math.max(0, n - 1) * 60 * fps) / (duration || 1),
      transitions: s.transitions?.length ?? 0,
      repeated,
      reading: short,
      ranked: ranked.length,
      density
    }
  }
}
