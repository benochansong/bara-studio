import { active, contentLength, sequenceSettings, type Project } from '../project'
import { shorts } from '../oneclick/report'
import { outputKey } from '../production/pipeline'
import { digest } from '../duck/model'
import {
  input,
  settings,
  uid,
  type Options,
  type Point,
  type ShortsProductionRequest,
  section
} from './schema'
export type Analysis = {
  focus?: Record<string, number>
  boundaries: number[]
  energy: number[]
  beats: number[]
  tracking: Point[]
  hits: number
  blocks: number
  elapsed: number
  transcript?: { start: number; end: number; text: string; confidence?: number }[]
}
export function revision(p: Project) {
  const s = active(p)
  return digest([
    outputKey(p),
    s.markers,
    s.transcript,
    s.ranking,
    p.ai?.production?.creator?.scenes,
    p.mediaAssets.map((a) => [a.id, a.license, a.source])
  ])
}
export function request(p: Project, v: Partial<Options> = {}): ShortsProductionRequest {
  const s = active(p),
    o = settings.parse(v),
    a = p.mediaAssets.find((x) => x.id === o.asset)
  const sourceRate = sequenceSettings(p).frameRate
  return input.parse({
    id: uid(),
    schemaVersion: 1,
    createdAt: Date.now(),
    sourceProjectId: p.id,
    sourceSequenceId: s.id,
    sourceRevision: revision(p),
    sourceRate,
    sourceFrames: a
      ? Math.round(((a.metadata.duration ?? o.duration) * sourceRate.num) / sourceRate.den)
      : contentLength(s),
    options: o
  })
}
export function context(p: Project, r: ShortsProductionRequest, scan?: Analysis) {
  const s = active(p),
    o = r.options,
    fps = r.sourceRate.num / r.sourceRate.den,
    clips = s.tracks.flatMap((t) => t.clips.filter((c) => c.enabled))
  const ctx =
    !o.asset &&
    p.ai?.production?.creator &&
    p.ai.production.sequence === s.id &&
    p.ai.production.creator.revision === outputKey(p)
      ? shorts(p)
      : undefined
  const subs = o.asset
    ? []
    : (s.captions?.tracks.filter((t) => t.enabled)[0]?.cues.filter((c) => !c.disabled) ?? [])
  const refs = [o.source, ...(ctx?.sourceReferences ?? [])].filter(Boolean)
  const at = (f: number) => s.markers.filter((m) => m.frame <= f).sort((a, b) => b.frame - a.frame)[0]
  const picture = s.tracks
    .filter((t) => t.kind === 'video' && t.enabled !== false && t.visible)
    .reverse()
    .flatMap((t) => t.clips.filter((c) => c.enabled && c.assetId))
  const voices =
    s.tracks
      .find((t) => t.id === 'A1' && !t.muted && t.enabled !== false)
      ?.clips.filter((c) => c.enabled && c.type === 'audio' && !c.audio.muted) ?? []
  const media = p.mediaAssets.find((v) => v.id === o.asset)
  const transcript = s.transcript
  const timed =
    scan?.transcript ??
    (!o.asset &&
    transcript &&
    ['sequence', 'range', 'master'].includes(transcript.source.kind) &&
    transcript.sequenceId === s.id
      ? transcript.segments
          .filter((x) => x.status !== 'ignored')
          .map((x) => ({
            start: Math.round(x.start * fps),
            end: Math.round(x.end * fps),
            text: x.edited ?? x.text
          }))
      : [])
  const bounds = [
    0,
    ...new Set(
      [
        ...(scan?.boundaries ?? []),
        ...Array.from({ length: Math.min(5000, Math.floor(r.sourceFrames / fps / 5)) }, (_, i) =>
          Math.round((i + 1) * 5 * fps)
        )
      ].filter((x) => x > 0 && x < r.sourceFrames)
    )
  ].sort((a, b) => a - b)
  // Match each cue independently. A late cue must not detach the other takes.
  const matched = subs.map((cue, i) => {
    const v = voices[i]
    return v &&
      Math.abs(cue.startFrame - v.startFrame) <= Math.ceil(fps * 0.25) &&
      cue.endFrame > v.startFrame
      ? v
      : undefined
  })
  const aligned =
    !o.asset &&
    subs.length > 0 &&
    voices.length === subs.length &&
    matched.filter(Boolean).length >= 0.8 * subs.length
  const raw = aligned
    ? subs.map((cue, i) => ({
        from: matched[i]?.startFrame ?? cue.startFrame,
        to: matched[i + 1]?.startFrame ?? subs[i + 1]?.startFrame ?? r.sourceFrames,
        text: cue.text
      }))
    : media
      ? timed.length
        ? timed.map((x) => ({ from: x.start, to: x.end, text: x.text }))
        : bounds.map((from, i) => ({ from, to: bounds[i + 1] ?? r.sourceFrames, text: '' }))
      : ctx?.scenes.length
        ? ctx.scenes.map((x) => ({ from: x.start, to: x.start + x.frames, text: x.script }))
        : subs.length
          ? subs.map((x) => ({ from: x.startFrame, to: x.endFrame, text: x.text }))
          : timed.length
            ? timed.map((x) => ({ from: x.start, to: x.end, text: x.text }))
            : picture.length
              ? picture.map((c) => ({ from: c.startFrame, to: c.startFrame + c.durationFrames, text: '' }))
              : bounds.map((from, i) => ({ from, to: bounds[i + 1] ?? r.sourceFrames, text: '' }))
  const spans = raw
    .map(({ from, to, text }, i) => {
      const x = aligned ? undefined : ctx?.scenes[i],
        slot = picture.find(
          (c) =>
            from + (aligned ? Math.floor((to - from) * 0.35) : 0) >= c.startFrame &&
            from + (aligned ? Math.floor((to - from) * 0.35) : 0) < c.startFrame + c.durationFrames
        )
      const a = media ?? p.mediaAssets.find((m) => m.id === (x?.media || slot?.assetId))
      const voice = aligned
        ? matched[i]
        : (voices.find((c) => c.startFrame === from) ??
          voices.find(
            (c) => !o.asset && Math.abs(c.startFrame - from) <= Math.ceil(fps * 0.25) && c.startFrame < to
          ))
      const fullVoice =
        voice?.sourceInFrame === 0 && p.mediaAssets.find((m) => m.id === voice.assetId)?.type === 'audio'
      const spoken = fullVoice && a?.type === 'image' ? (voice?.assetId ?? '') : ''
      const mark = at(from),
        title = media ? o.title || media.name : mark?.name || x?.heading || p.name
      return section({
        from,
        to,
        kind: media || (aligned && !voice) ? 'Source' : a?.type === 'image' ? 'Still' : 'Source',
        title: title.slice(0, 300),
        text: text.slice(0, 4000),
        visual: a?.id ?? '',
        voice: spoken,
        chapter: media ? String(Math.floor(from / (fps * o.duration))) : (mark?.id ?? x?.chapter ?? ''),
        sourceId: x?.id ?? subs[i]?.id ?? slot?.id ?? o.asset,
        reference: refs.join(' · ').slice(0, 4000),
        locked: x?.locked ?? false
      })
    })
    .filter((x) => x.from < x.to)
  return {
    p,
    r,
    ctx,
    fps,
    spans,
    chapters: s.markers,
    clips,
    media,
    subs,
    voices,
    scan,
    sourceReferences: refs,
    sourceFrameRate: r.sourceRate,
    sourceDuration: r.sourceFrames,
    transcript: s.transcript,
    narrationSegments: s.narration?.segments,
    wordTimings: subs.flatMap((c) => c.wordTimings ?? []),
    emotionalArc: ctx?.emotionalArc ?? [],
    audioEnergy: scan?.energy ?? [],
    beatMarkers: scan?.beats ?? [],
    subjectTracking: scan?.tracking ?? [],
    cameraData: ctx?.cameraData ?? [],
    graphicData: ctx?.graphicData ?? [],
    chartData: clips.flatMap((c) =>
      c.type === 'text' && c.text.motionGraphic?.visualization ? [c.text.motionGraphic.visualization] : []
    ),
    rankingData: s.ranking,
    protectedRegions: ctx?.protectedRegions ?? [],
    mediaPermissions: ctx?.mediaPermissions ?? []
  }
}
export type Context = ReturnType<typeof context>
