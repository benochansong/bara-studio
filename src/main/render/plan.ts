import { duckOnly } from '../../shared/duck/plan'
import { runtime, mediaRevision } from '../../shared/duck/model'
import { boardFor } from '../../shared/mixer/board'
import { MixerEngine } from '../../shared/mixer/engine'
import { matte } from '../../shared/color/composite'
import { maskValid, protection } from '../../shared/color/mask'
import { reviewed } from '../../shared/time/tracking'
import { continuity } from '../../shared/mixer/preflight'
import { range as mediaRange, validateTimeMapping, clipTime } from '../../shared/time/mapping'
import { GlobalFonts } from '@napi-rs/canvas'
import { linkFor } from '../../shared/titles/renderer'
import { sequenceManaged } from '../../shared/color/pipeline'
import { decodeData } from '../../shared/color/lut'
import { activeGrade } from '../../shared/color/correction'
import { describe, unsupported } from '../../shared/color/space'
import { spans, extended, byClip, checkLinks } from '../../shared/transitions/timing'
import { cameraForClip } from '../../shared/cinematic/clock'
import { planesFor } from '../../shared/camera/optics'
import { hasMotion } from '../../shared/animation/model'
import { active, sequenceSettings, type TimelineClip, type FrameRate } from '../../shared/project'
import { audioFormats, ratio, type Capabilities, type Probe } from '../../shared/engine'
import type { RenderInput, RenderItem, RenderPlan } from '../../shared/render'
import { allowed, audioCodec, encoder, has, videoCodec } from '../engine/codec'
import { selectStream } from '../engine/probe'
import { Fault } from '../engine/runner'
export const sec = (n: number, r: FrameRate) => (n * r.den) / r.num
export const frameAt = (n: number, r: FrameRate, fps: number) => Math.round((n * r.den * fps) / r.num)
// Each presentation time belongs to exactly one half-open source range.
export function outputIndex(p: RenderPlan, n: number) {
  if (n === p.range.end) return p.frames
  const r = p.settings.frameRate,
    rate = ratio(p.output.fps)
  return Math.min(p.frames, Math.ceil(((n - p.range.start) * r.den * rate) / r.num - 1e-8))
}
export function timeAt(c: TimelineClip, n: number, r: FrameRate) {
  if (c.remap) return clipTime(c, r.num / r.den, n - c.startFrame)
  const edit = c.type === 'audio' ? c.audio.edit : undefined
  const elapsed = sec(n - c.startFrame, r)
  const audible = edit
    ? Math.max(
        0,
        Math.min(elapsed, sec(c.durationFrames, r) - (edit.tail ?? 0) / edit.hz) - (edit.head ?? 0) / edit.hz
      )
    : elapsed
  return (
    c.holdSeconds ??
    (c.sourceSeconds?.start ?? sec(c.sourceInFrame, c.sourceRate ?? r)) + audible * (c.playbackRate ?? 1)
  )
}
export function scope(item: RenderItem) {
  return [item.track.name, item.clip.name, item.start + '–' + item.end].join(' · ')
}
export function plan(input: RenderInput): RenderPlan {
  const { project, output: o, tracks, clips } = input
  const range = { ...input.range }
  const seq = active(project),
    settings = sequenceSettings(project),
    r = settings.frameRate
  const sound = has(audioFormats, o.format),
    audio: RenderItem[] = [],
    video: RenderItem[] = [],
    warnings: string[] = [],
    errors: string[] = []
  const mixer =
    o.audio !== 'none' &&
    (seq.autoMix?.config.enabled ||
      seq.mixer ||
      seq.mastering ||
      input.mixerTap ||
      seq.tracks.some(
        (t) =>
          t.strip || (t.volume ?? 0) < -60 || t.clips.some((c) => c.type === 'audio' && c.audio.rack?.length)
      ))
      ? boardFor(seq)
      : undefined
  if (mixer && input.autoMode === 'original') delete mixer.autoMix
  if (mixer?.autoMix && input.autoMode === 'duck' && seq.autoMix)
    mixer.autoMix = runtime(duckOnly(seq.autoMix))
  if (
    input.autoMode !== 'original' &&
    o.audio !== 'none' &&
    seq.autoMix?.config.enabled &&
    (!mixer?.autoMix ||
      (seq.autoMix.mediaRevision && seq.autoMix.mediaRevision !== mediaRevision(project))) &&
    !input.raw
  )
    errors.push('staleAutoMix')
  let warm = 0
  if (mixer) {
    try {
      warm = Math.ceil((new MixerEngine(mixer, o.sample, input).tail * r.num) / r.den / o.sample)
    } catch {
      errors.push('mixerInvalid')
    }
    if (mixer.channels.some((c) => c.inputGainDb + c.faderDb > 6)) warnings.push('excessGain')
    if (mixer.channels.some((c) => c.solo) && !input.ignoreSolo) warnings.push('solo')
    if (mixer.channels.some((c) => c.type === 'master' && c.muted) && !input.includeMuted)
      warnings.push('masterMuted')
  }
  const solo =
    !mixer && !input.ignoreSolo && seq.tracks.some((t) => t.kind === 'audio' && t.enabled !== false && t.solo)
  const extraFrames =
    sound && input.tail && !input.raw ? Math.min(warm, Math.ceil((input.tail.seconds * r.num) / r.den)) : 0
  range.end += extraFrames
  const duration = sec(range.end - range.start, r)
  if (solo) warnings.push('solo')
  if (
    !sound &&
    (!ratio(o.fps) || settings.width > 8192 || settings.height > 8192 || o.pixel === 'yuva444p10le')
  )
    errors.push('dimensions')
  if (
    o.audio === 'copy' ||
    (sound && o.audio === 'none') ||
    (!sound && !allowed[o.format]?.includes(videoCodec[o.video])) ||
    (o.audio !== 'none' && !allowed[o.format]?.includes(audioCodec[o.audio]))
  )
    errors.push('incompatible')
  const selected = new Set(clips)
  const links = byClip(seq, r.num / r.den)
  if (!sound && (!checkLinks(project) || seq.rejectedTransitions?.length)) errors.push('transitionInvalid')
  for (const [layer, t] of seq.tracks.entries()) {
    const a = t.kind === 'audio'
    if (
      t.enabled === false ||
      (!a && (sound || !t.visible)) ||
      (a &&
        (o.audio === 'none' ||
          (!mixer && t.muted && !input.includeMuted) ||
          (solo && !t.solo) ||
          (tracks.length &&
            !tracks.includes(t.id) &&
            !(input.mixerTap && mixer?.autoMix && mixer.autoMix.config.mode === 'external'))))
    )
      continue
    const track = { ...t, clips: undefined }
    for (const sourceClip of t.clips) {
      const bound = cameraForClip(sourceClip, r.num / r.den)
      const c = bound === sourceClip.camera ? sourceClip : { ...sourceClip, camera: bound }
      const sides = links.get(c.id)
      const bounds = extended(c, sides)
      const start = Math.max(bounds.start, range.start - (a ? warm : 0)),
        end = Math.min(bounds.end, range.end)
      if (
        !c.enabled ||
        end <= start ||
        (a &&
          ((c.type === 'audio' && c.audio.muted && !input.includeMuted) ||
            (selected.size && !selected.has(c.id))))
      )
        continue
      const item = { clip: c, track, layer, start, end }
      const flag = (code: string) => errors.push(code + '|' + scope(item) + '|' + c.id)
      const depth = c.camera?.direction?.depth
      if (
        !sound &&
        c.camera?.enabled &&
        depth &&
        (c.type !== 'image' ||
          c.camera.layers.length ||
          (depth.asset && !project.mediaAssets.some((m) => m.type === 'image' && m.id === depth.asset)))
      )
        flag('cameraDepth')
      if (c.type === 'text') {
        if (c.text.rejectedDesign !== undefined) flag('titleInvalid')
        const doc = c.text.motionGraphic
        if (doc?.visualization) {
          const { data } = doc.visualization
          if (data.sources.some((x) => x.status !== 'Verified'))
            warnings.push(
              (data.sources.some((x) => x.status === 'Sample') ? 'sampleData' : 'chartSource') +
                '|' +
                scope(item) +
                '|' +
                c.id
            )
          if (!GlobalFonts.has(doc.brand.font) || !GlobalFonts.has(doc.brand.numberFont))
            warnings.push('missingFont|' + scope(item) + '|' + c.id)
        }
        if (doc?.layers.some((l) => l.visible && l.type === 'text' && !GlobalFonts.has(l.font)))
          warnings.push('missingFont|' + scope(item) + '|' + c.id)
        if (doc?.layers.some((l) => l.visible && l.space !== 'screen') && !linkFor(c, project))
          flag('titleImage')
        if (doc?.layers.some((l) => l.visible && l.type === 'image' && !l.asset)) flag('titleImage')
        if (c.effects.some((e) => e.enabled)) flag('effect')
        if (c.keyframes.length || c.transform.animate) flag('keyframes')
        if (c.transform.blend !== 'normal') flag('blend')
        video.push({ ...item, sides, follow: linkFor(c, project) })
        continue
      }
      if (c.effects.some((e) => e.enabled) && !(a && input.raw)) flag('effect')
      if (c.keyframes.length || c.transform.animate) flag('keyframes')
      const tr = c.transform
      if (!a && tr.blend !== 'normal' && sides?.length) flag('blend')
      if (
        !a &&
        (tr.left + tr.right >= 100 ||
          tr.top + tr.bottom >= 100 ||
          Math.min(tr.left, tr.top, tr.right, tr.bottom) < 0 ||
          Math.abs(tr.scaleX) > 2000 ||
          Math.abs(tr.scaleY) > 2000 ||
          [tr.anchorX, tr.anchorY, tr.x, tr.y, tr.rotation].some((x) => Math.abs(x) > 1e6))
      )
        flag('dimensions')
      if ((a && c.type !== 'audio') || (!a && c.type === 'audio')) flag('invalid')
      if (!a && (!tr.scaleX || !tr.scaleY || (!tr.opacity && !hasMotion(c.animation)))) continue
      if (a && (c.holdSeconds !== undefined || c.remap?.audio === 'mute')) continue
      if (c.remap)
        try {
          validateTimeMapping(c.remap, mediaRange(c, r.num / r.den), c.durationFrames)
        } catch {
          flag('range')
        }
      if (
        !c.remap &&
        c.type !== 'image' &&
        c.holdSeconds === undefined &&
        timeAt(c, Math.min(c.startFrame + c.durationFrames, end), r) >
          (c.sourceSeconds?.end ?? sec(c.sourceOutFrame, c.sourceRate ?? r)) +
            sec(1, r) * (c.playbackRate ?? 1) +
            1e-6
      )
        flag('range')
      if (a) audio.push(item)
      else {
        if (!sides) {
          for (const plane of planesFor(c).reverse()) video.push({ ...item, ...plane })
        } else
          for (const part of spans(project, c, sides)) {
            const left = Math.max(start, part.start),
              right = Math.min(end, part.end)
            if (left >= right) continue
            for (const plane of planesFor(part.clip).reverse())
              video.push({ ...item, ...plane, sides, start: left, end: right })
          }
      }
    }
  }
  const adjustments = seq.adjustments?.filter(
    (v) => v.enabled && v.opacity && v.end > range.start && v.start < range.end
  )
  const grades = [
    ...video.flatMap((i) => i.clip.grades ?? []),
    ...(adjustments ?? []).flatMap((a) => a.grades)
  ].filter(activeGrade)
  const managed = !sound && sequenceManaged(seq, project.settings)
  const luts = project.colors?.luts.filter((l) => grades.some((g) => g.lut.id === l.id))
  if (
    video.some(
      (v) =>
        !reviewed(v.clip, r.num / r.den) ||
        v.clip.grades?.some(
          (g) =>
            !maskValid(g) ||
            (g.mask &&
              protection(g.mask) &&
              (g.animationChannels.some((c) => c.path === 'intensity') ||
                (g.mask.kind === 'tracking' &&
                  (v.start < v.clip.startFrame ||
                    v.end > v.clip.startFrame + v.clip.durationFrames ||
                    (v.clip.remap && !['sample', 'nearest'].includes(v.clip.remap.interpolation.method))))))
        )
    ) ||
    (!sound &&
      adjustments?.some((a) =>
        a.grades.some(
          (g) =>
            g.mask?.kind === 'tracking' ||
            !maskValid(g) ||
            (g.mask && protection(g.mask) && g.animationChannels.some((c) => c.path === 'intensity'))
        )
      ))
  )
    errors.push('maskSource')
  for (const g of grades) {
    if (!sound && !maskValid(g) && !errors.includes('maskSource')) errors.push('maskSource')
    if (g.inputColorSpace === 'log' || g.inputColorSpace === 'hdr') errors.push('unsupportedColor')
    if (
      g.lut.id &&
      (g.lut.intensity || g.animationChannels.some((x) => x.path === 'lut.intensity')) &&
      !g.muted.includes('lut')
    ) {
      const ref = luts?.find((x) => x.id === g.lut.id)
      if (!ref) errors.push('missingLut')
      else if (ref.input === 'log' || ref.input === 'hdr') errors.push('unsupportedColor')
      else
        try {
          decodeData(ref)
        } catch {
          errors.push('missingLut')
        }
    }
  }
  if (
    managed &&
    project.mediaAssets.some(
      (m) => m.metadata.colorInfo?.icc === 'embedded' && video.some((i) => i.clip.assetId === m.id)
    )
  )
    warnings.push('colorIcc')
  if (
    managed &&
    project.mediaAssets.some(
      (m) =>
        m.metadata.colorInfo &&
        unsupported(m.metadata.colorInfo) &&
        video.some((i) => i.clip.assetId === m.id)
    )
  )
    errors.push('unsupportedColor')
  const captions = !sound && !input.raw && seq.captions?.mode !== 'off' ? seq.captions : undefined
  if (captions?.mode === 'embed' && !['mp4', 'mov', 'mkv'].includes(o.format)) errors.push('captionContainer')
  if (captions && captions.mode !== 'burn') warnings.push('captionPlain')
  if (!sound && seq.rejectedCaptions !== undefined) warnings.push('captionBroken')
  if (!audio.length && o.audio !== 'none') warnings.push('silence')
  if (!video.length && !sound) warnings.push('background')
  if (!sound)
    for (const m of seq.markers)
      if (m.id.startsWith('sb-') && m.comment)
        for (const gap of (m.comment.split('|')[1] ?? '').split(',')) {
          const [a, b] = gap.split('-').map(Number)
          if (a < range.end && b > range.start) warnings.push('storyboardMissing|' + a + '–' + b)
        }
  if (!sound && !input.raw) warnings.push(...continuity(input, video, audio))
  if (!video.length && !audio.length && !sound && !captions) warnings.push('empty')
  if (sound && !audio.length && !tracks.length) errors.push('noAudio')
  if (range.end <= range.start || !duration) errors.push('range')
  video.sort((a, b) => b.layer - a.layer || a.start - b.start)
  for (const v of video)
    if (matte(v.clip.transform.blend)) {
      const below = video.filter((i) => i.layer === v.layer + 1 && v.start < i.end && v.end > i.start)
      if (
        v.plane ||
        below.length !== 1 ||
        below[0].start > v.start ||
        below[0].end < v.end ||
        below[0].sides?.length ||
        below[0].clip.type === 'text' ||
        below[0].clip.transform.blend !== 'normal'
      )
        errors.push('mattePair')
    }
  return {
    mixer,
    mixerTap: input.mixerTap,
    tailFade: input.tail?.fade ? extraFrames : 0,
    ignoreSolo: input.ignoreSolo,
    includeMuted: input.includeMuted,
    sequenceId: seq.id,
    managed,
    adjustments,
    luts,
    captions,
    video,
    audio,
    settings,
    range,
    warnings,
    errors,
    sound,
    duration,
    frames: sound ? 0 : Math.max(1, frameAt(range.end - range.start, r, ratio(o.fps))),
    samples: frameAt(range.end - range.start, r, o.sample),
    output: o
  }
}
export function capabilities(p: RenderPlan, c: Capabilities) {
  const o = p.output
  if (!c.ffmpeg || !c.ffprobe) throw new Fault('missing')
  if (!p.sound) encoder(o, c)
  if (o.audio !== 'none' && !c.encoders.includes(o.audio)) throw new Fault('codec')
  if (!c.filters.includes('overlay') || !c.filters.includes('amix')) throw new Fault('unsupported')
}
export type InputFile = {
  probe: Probe
  path: string
  revision: string
  bytes: number
  mtime: number
  ino: number
}
export type Sources = Map<string, InputFile>
export function streamFor(item: RenderItem, f: InputFile) {
  const a = item.clip.type === 'audio'
  const s = selectStream(f.probe, a ? 'audio' : 'video', item.clip.streams?.[a ? 'a' : 'v'])
  if (!s) throw new Fault(a ? 'noAudio' : 'noVideo', scope(item))
  return s
}
export function verifyItem(item: RenderItem, f: InputFile, r: FrameRate) {
  const s = streamFor(item, f),
    c = item.clip
  if ((c.type !== 'audio' && unsupported(describe(s.details, c.type === 'video'))) || s.details.HDR)
    throw new Fault('hdr', scope(item))
  if (c.type === 'image') {
    if (s.codec === 'gif' || (s.frames && s.frames > 1)) throw new Fault('animated', scope(item))
  } else {
    const len = s.duration ?? f.probe.duration
    if (c.remap && (!len || mediaRange(c, r.num / r.den).end > len + 0.08))
      throw new Fault('range', scope(item))
    if (
      !len ||
      timeAt(c, item.start, r) >= len ||
      timeAt(c, item.end, r) > len + Math.max(0.08, sec(1, r) * (c.playbackRate ?? 1))
    )
      throw new Fault('range', scope(item))
  }
}
export type Span = { managed?: boolean; burn?: boolean; start: number; end: number; items: RenderItem[] }
export function segments(p: RenderPlan, maxInputs = 26) {
  const { range, settings } = p,
    r = settings.frameRate
  const result: Span[] = []
  const items = [...p.video, ...p.audio]
  const split = (start: number, end: number, list: RenderItem[]) => {
    const load = p.mixer ? list.filter((i) => i.clip.type !== 'audio').length : list.length
    if (load <= maxInputs && sec(end - start, r) <= 300) {
      result.push({
        start,
        end,
        items: list,
        ...(p.managed ? { managed: true } : {}),
        ...(p.captions?.mode === 'burn' ? { burn: true } : {})
      })
      return
    }
    const cuts = list.flatMap((x) => [x.start, x.end]).filter((t) => t > start && t < end)
    const mid = Math.floor((start + end) / 2)
    const cut = cuts.length ? cuts.reduce((a, b) => (Math.abs(mid - a) < Math.abs(mid - b) ? a : b)) : mid
    if (cut <= start || cut >= end || (load > maxInputs && !cuts.length)) throw new Fault('complex')
    split(
      start,
      cut,
      list.filter((i) => i.start < cut)
    )
    split(
      cut,
      end,
      list.filter((i) => i.end > cut)
    )
  }
  split(range.start, range.end, items)
  return result
}
