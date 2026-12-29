import {
  active,
  initialTransform,
  type Project,
  type TimelineTrack,
  type TimelineClip,
  type Sequence
} from '../project'
import { frameToSample, sampleToFrame, convert } from '../audio/clock'
import { emptyBook, freshTrack, makeCue } from '../subtitles/model'
import { boardFor } from '../mixer/board'
import { initialRoles, productionDuck } from '../duck/presets'
import {
  createAudioAutomationPlan,
  timing as regions,
  selectRegions,
  regenerateAudioAutomationPlan,
  applyAudioAutomationPlan
} from '../duck/plan'
import { digest } from '../duck/model'
import { current, getSpeaker, type Draft, type Stamp } from './model'
import { timing, request, estimateNarrationCost, changed } from './script'
export type Placement = {
  origin: number
  strategy: 'A1' | 'new' | 'speakers' | 'replace' | 'gap' | 'preserve'
  captions: 'off' | 'original' | 'spoken'
  duck: boolean
  fit?: boolean
}
const rev = (p: Project) =>
  digest([active(p), p.settings, p.mediaAssets.map((x) => [x.id, x.modifiedAt, x.bytes])])
export function createNarrationPlan(p: Project, d: Draft, options: Placement) {
  const q = d.segments.map((s) => request(d, s)),
    warnings = d.segments.filter((s) => changed(d, s)).map((s) => s.id)
  const ready = d.segments.length > 0 && d.segments.every((s) => !!current(s))
  const stamps = ready ? timing(d) : []
  return {
    schemaVersion: 1,
    planId: crypto.randomUUID(),
    sequenceId: active(p).id,
    sourceRevision: rev(p),
    scriptRevision: digest(d),
    options,
    draft: d,
    costEstimate: estimateNarrationCost(q),
    warnings,
    ready,
    timing: stamps,
    seconds: (stamps.at(-1)?.end ?? 0) / 48000,
    cancelled: false
  }
}
export type NarrationPlan = ReturnType<typeof createNarrationPlan>
export const serializeNarrationPlan = (q: NarrationPlan) => JSON.stringify(q)
export const cancelNarrationPlan = (q: NarrationPlan) => ({ ...q, cancelled: true })
export const regenerateNarrationPlan = createNarrationPlan
export function validateNarrationPlan(p: Project, q: NarrationPlan) {
  if (
    q.cancelled ||
    q.sourceRevision !== rev(p) ||
    q.scriptRevision !== digest(q.draft) ||
    q.sequenceId !== active(p).id
  )
    throw Error('stale')
  if (!q.ready || q.draft.pendingSplit || q.warnings.length) throw Error('missing')
}
function addTrack(s: Sequence, name: string) {
  let i = 1
  while (s.tracks.some((t) => t.id === 'A' + i)) i++
  const track: TimelineTrack = {
    id: 'A' + i,
    name,
    kind: 'audio',
    role: 'narration',
    locked: false,
    visible: true,
    solo: false,
    muted: false,
    clips: []
  }
  s.tracks.push(track)
  return track
}
function removeLinked(s: Sequence, d: Draft) {
  const old = d.placed
  if (!old) throw Error('missing')
  const ids = new Set(old.timing.map((t) => t.clip)),
    cues = new Set(old.timing.map((t) => t.cue))
  for (const t of s.tracks)
    t.clips = t.clips.filter((c) => {
      if (!ids.has(c.id) || c.metadata?.narration !== old.planId) return true
      if (t.locked || c.type !== 'audio' || c.audio.edit?.locked) throw Error('locked')
      return false
    })
  for (const t of s.captions?.tracks ?? [])
    t.cues = t.cues.filter((c) => {
      if (!cues.has(c.id) || c.metadata?.origin !== old.planId) return true
      if (t.locked || c.locked) throw Error('locked')
      return false
    })
}
import { attachPlacement } from '../script/links'
export function applyNarrationPlan(p: Project, q: NarrationPlan) {
  validateNarrationPlan(p, q)
  const out = structuredClone(p),
    s = active(out),
    clock = s.settings ?? p.settings,
    r = clock.frameRate,
    d = structuredClone(q.draft)
  const { origin, strategy, captions, duck, fit } = q.options,
    at = (f: number) => frameToSample(f, r, 48000),
    offset = at(origin)
  const replacing = ['replace', 'preserve'].includes(strategy)
  const prior = new Map(
    s.captions?.tracks.flatMap((t) =>
      t.cues
        .filter((c) => replacing && c.metadata?.origin === d.placed?.planId && c.metadata?.identifier)
        .map((c) => [c.metadata!.identifier!, c] as const)
    )
  )
  if (replacing && captions === 'off') prior.clear()
  if (replacing) removeLinked(s, d)
  const targets = new Map<string, TimelineTrack>(),
    stamps: Stamp[] = structuredClone(q.timing)
  const book = s.captions ?? emptyBook(s)
  let sub = book.tracks.find((t) => !t.cues.length && !t.locked)
  if (captions !== 'off') {
    if (!sub) {
      sub = freshTrack(s.id, book.tracks.length + 1, d.speakers[0].settings.locale.split('-')[0])
      book.tracks.push(sub)
    }
    s.captions = book
  }
  const assets = new Set(out.mediaAssets.filter((a) => a.type === 'audio').map((a) => a.id)),
    old = new Map(d.placed?.timing.map((t) => [t.id, t]))
  const first = s.tracks.find((t) => t.id === 'A1' && t.kind === 'audio')
  let shift = 0
  if (strategy === 'gap' && first)
    for (const c of [...first.clips].sort((a, b) => a.startFrame - b.startFrame)) {
      if (
        at(c.startFrame + c.durationFrames) > offset + shift &&
        at(c.startFrame) < offset + shift + stamps.at(-1)!.end
      )
        shift = at(c.startFrame + c.durationFrames) - offset
    }
  const images = fit ? s.tracks.find((t) => t.id === 'V1') : undefined
  if (
    fit &&
    (!images ||
      images.locked ||
      images.clips.length !== stamps.length ||
      images.clips.some((c) => c.type !== 'image' || c.linkedGroupId || c.animation || c.camera) ||
      s.transitions?.length)
  )
    throw Error('images')
  images?.clips.sort((a, b) => a.startFrame - b.startFrame)
  for (const [i, b] of stamps.entries()) {
    const a = d.segments[i],
      v = current(a)!,
      speaker = getSpeaker(d, a),
      key = strategy === 'speakers' ? a.speaker : replacing ? (old.get(a.id)?.track ?? 'A1') : 'A1'
    if (!assets.has(v.asset)) throw Error('media')
    let t = targets.get(key)
    if (!t) {
      const target = strategy === 'speakers' ? speaker.track : key
      t =
        (strategy !== 'new' && s.tracks.find((t) => t.id === target && t.kind === 'audio')) ||
        addTrack(s, 'Narration · ' + speaker.name)
      targets.set(key, t)
    }
    if (t.locked) throw Error('locked')
    let speed = 1
    if (strategy === 'preserve') {
      const was = old.get(a.id)
      if (!was) throw Error('missing')
      speed = (b.end - b.start) / (was.end - was.start)
      if (speed < 0.7 || speed > 2) throw Error('stretch')
      b.start = was.start
      b.end = was.end
      b.gap = was.gap
    }
    const from = offset + shift + b.start,
      to = offset + shift + b.end,
      startFrame = Math.floor(sampleToFrame(from, r, 48000)),
      endFrame = Math.ceil(sampleToFrame(to, r, 48000))
    if (
      t.clips.some(
        (c) =>
          c.metadata?.narration !== q.planId &&
          c.startFrame < endFrame &&
          c.startFrame + c.durationFrames > startFrame
      )
    )
      throw Error('conflict')
    const clip: TimelineClip = {
      type: 'audio',
      id: crypto.randomUUID(),
      name: speaker.name + ' · ' + (i + 1),
      assetId: v.asset,
      trackId: t.id,
      startFrame,
      durationFrames: endFrame - startFrame,
      sourceInFrame: 0,
      sourceOutFrame: Math.ceil(sampleToFrame(v.quality.samples, r, 48000)),
      sourceSeconds: { start: 0, end: v.quality.samples / 48000 },
      ...(speed !== 1 ? { playbackRate: speed, preservePitch: true } : {}),
      audio: {
        edit: { version: 1, hz: 48000, head: from - at(startFrame), tail: at(endFrame) - to },
        muted: false,
        gainDb: 0,
        pan: 0,
        fadeIn: 0,
        fadeOut: 0
      },
      transform: { ...initialTransform },
      effects: [],
      keyframes: [],
      enabled: true,
      metadata: {
        narration: q.planId,
        segment: a.id,
        voice: 'generated',
        speaker: a.speaker,
        language: v.settings.locale
      }
    }
    t.clips.push(clip)
    b.track = t.id
    b.clip = clip.id
    const f = Math.round(sampleToFrame(from, r, 48000)),
      e = Math.max(f + 1, Math.round(sampleToFrame(to, r, 48000)))
    if (sub && captions !== 'off') {
      const saved = prior.get(a.id)
      const reading = a.reading?.original === a.text ? a.reading : undefined
      const generatedText = old.get(a.id)?.generatedText
      const edited = saved && saved.text !== generatedText
      const display =
        (edited ? saved.text : undefined) ??
        (captions === 'spoken' ? v.spoken.replace(/\[\[\d+ms\]\]/g, '') : (reading?.display ?? a.text))
      const cue = makeCue(sub.id, display, f, e, 'TTS')
      const words =
        reading && reading.original === display
          ? reading.tokens
              .filter((t) => t.spoken.trim() && t.end > t.start)
              .map((t) => ({
                id: crypto.randomUUID(),
                text: t.original,
                characterStart: t.start,
                characterEnd: t.end,
                startTime: (from + ((to - from) * t.from) / reading.spoken.length) / 48,
                endTime: (from + ((to - from) * t.to) / reading.spoken.length) / 48,
                timingSource: 'Estimated' as const
              }))
          : undefined
      sub.cues.push({
        ...saved,
        ...cue,
        id: saved?.id ?? cue.id,
        wordTimings: words,
        styleId: saved?.styleId ?? 6,
        language: v.settings.locale,
        metadata: { origin: q.planId, identifier: a.id, voice: speaker.name }
      })
      b.cue = saved?.id ?? cue.id
      b.generatedText = edited ? generatedText : display
    }
    if (images) {
      const c = images.clips[i]
      c.startFrame = f
      c.durationFrames = e - f
      c.sourceOutFrame = c.sourceInFrame + e - f
    }
  }
  d.placed = {
    planId: q.planId,
    sourceRevision: q.sourceRevision,
    scriptRevision: q.scriptRevision,
    origin: Math.round(sampleToFrame(offset + shift, r, 48000)),
    strategy,
    captions,
    duck,
    timing: stamps
  }
  s.narration = d
  if (out.ai?.writer) attachPlacement(out.ai.writer.draft, d)
  if (duck) {
    const hz = clock.sampleRate,
      config = productionDuck(initialRoles(boardFor(s))),
      len = s.tracks.reduce(
        (n, t) => t.clips.reduce((k, c) => Math.max(k, c.startFrame + c.durationFrames), n),
        1
      )
    config.detectionMode = 'timestamps'
    for (const role of config.roles) if (stamps.some((a) => a.track === role.id)) role.kind = 'voice'
    const plan = createAudioAutomationPlan(s, config, hz, frameToSample(len, r, hz))
    const extra = regions(
      s,
      config,
      clock,
      stamps.map((b, i) => {
        const quality = current(d.segments[i])!.quality,
          k = (b.end - b.start) / quality.samples
        return {
          sourceTrackId: b.track!,
          speaker: b.speaker,
          source: 'tts' as const,
          startSample: convert(offset + shift + b.start + Math.round(quality.leading * k), 48000, hz),
          endSample: convert(offset + shift + b.end - Math.round(quality.trailing * k), 48000, hz)
        }
      })
    )
    plan.voiceRegions = selectRegions(plan, [], extra, s.autoMix?.voiceRegions ?? [])
    Object.assign(s, applyAudioAutomationPlan(regenerateAudioAutomationPlan(plan), s))
  }
  return out
}
export function previewNarrationPlan(p: Project, q: NarrationPlan) {
  try {
    return { project: applyNarrationPlan(p, q), error: '' }
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'error' }
  }
}
