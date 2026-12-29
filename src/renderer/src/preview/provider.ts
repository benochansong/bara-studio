import { clipTime } from '../../../shared/time/mapping'
import { CaptionIndex } from '../../../shared/subtitles/renderer'
import { linkFor, imageIds, type Link } from '../../../shared/titles/renderer'
import type { Title } from '../../../shared/titles/model'
import { extended } from '../../../shared/transitions/timing'
import { spans, byClip, type Side } from '../../../shared/transitions/timing'
import { sequenceManaged } from '../../../shared/color/pipeline'
import { cameraForClip } from '../../../shared/cinematic/clock'
import { planesFor } from '../../../shared/camera/optics'
import {
  active,
  sequenceSettings,
  type Transform,
  type TimelineClip,
  type FrameRate,
  type MediaAsset,
  type Project
} from '../../../shared/project'
import { fps, rational, framesToSeconds } from '../features/time'

export function assetRate(asset: MediaAsset, fallback: FrameRate) {
  const n = asset.metadata.frameRate
  return n && n >= 1 && n <= 240 ? rational(n) : fallback
}
export function assetCount(seconds: number, r: FrameRate) {
  const frames = seconds * fps(r)
  return Math.max(1, Math.abs(frames - Math.round(frames)) < 0.01 ? Math.round(frames) : Math.ceil(frames))
}
export type TitleFrame = {
  clip: Title
  follow?: Link
  sides?: Side[]
  layer: number
  start: number
  end: number
  images: MediaAsset[]
}
export interface Layer {
  remapped?: TimelineClip
  proxy?: boolean
  color?: import('../../../shared/color/model').Packet
  layer?: number
  sides?: Side[]
  duration?: number
  visibleStart?: number
  camera?: TimelineClip['camera']
  plane?: import('../../../shared/camera/model').Plane
  scene?: Layer[]
  hold?: number
  pitch?: boolean
  audioOnly?: boolean
  fade?: (frame: number) => number
  volume?: number
  pan?: number
  animation?: TimelineClip['animation']
  transform?: Transform
  asset: MediaAsset
  id: string
  muted: boolean
  start: number
  offset: number
  speed: number
  end: number
}
export interface Scene {
  layers?: Layer[]
  visual?: Layer
  audio?: Layer
}
export interface FrameProvider {
  mixProject?: Project
  titles?: (frame: number) => TitleFrame[]
  at(frame: number): Scene
}
export const mediaTime = (l: Layer, frame: number, r: FrameRate) =>
  l.remapped && !l.proxy
    ? clipTime(l.remapped, fps(r), frame - l.start)
    : (l.hold ?? l.offset + framesToSeconds(frame - l.start, r) * l.speed)
export const timelineTime = (l: Layer, seconds: number, r: FrameRate) =>
  framesToSeconds(l.start, r) + (seconds - l.offset) / l.speed
export function layer(clip: TimelineClip, asset: MediaAsset, r: FrameRate, muted = false): Layer {
  const sr = clip.sourceRate ?? assetRate(asset, r),
    speed = clip.playbackRate ?? 1
  const offset = clip.sourceSeconds?.start ?? framesToSeconds(clip.sourceInFrame, sr)
  const end = Math.min(
    clip.sourceSeconds?.end ?? framesToSeconds(clip.sourceOutFrame, sr),
    asset.metadata.duration || Infinity
  )
  const usable =
    clip.remap || clip.holdSeconds !== undefined || asset.type === 'image'
      ? Infinity
      : Math.ceil(((end - offset) * fps(r)) / speed - 1e-6)
  return {
    id: clip.id,
    remapped: clip.remap ? clip : undefined,
    hold: clip.holdSeconds,
    pitch: clip.preservePitch,
    audioOnly: clip.type === 'audio',
    transform: clip.transform,
    animation: clip.animation,
    camera: cameraForClip(clip, r.num / r.den),
    asset,
    muted:
      clip.remap?.audio === 'mute' ||
      clip.holdSeconds !== undefined ||
      muted ||
      ('audio' in clip && !!clip.audio?.muted),
    speed,
    start: clip.startFrame,
    offset,
    end: clip.startFrame + Math.min(usable, clip.durationFrames)
  }
}
export class SourceProvider implements FrameProvider {
  private scene: Scene = {}
  constructor(asset: MediaAsset | null) {
    if (asset && asset.type !== 'subtitle')
      this.scene[asset.type === 'audio' ? 'audio' : 'visual'] = {
        asset,
        id: asset.id,
        start: 0,
        end: Infinity,
        speed: 1,
        offset: 0,
        muted: false
      }
  }
  at() {
    return this.scene
  }
}
// Compile clip boundaries once. Each lookup costs O(log clips) per track, even in long gaps.
export class SequenceProvider implements FrameProvider {
  private tracks: { items: Layer[]; end: number[] }[] = []
  private captions?: CaptionIndex
  private overlays: TitleFrame[] = []
  private ends: number[] = []
  titles(frame: number) {
    const result: TitleFrame[] = []
    let l = 0,
      h = this.overlays.length
    while (l < h) {
      const m = (l + h) >>> 1
      if (this.overlays[m].start <= frame) l = m + 1
      else h = m
    }
    for (let i = l - 1; i >= 0 && this.ends[i] > frame; i--)
      if (this.overlays[i].end > frame) result.push(this.overlays[i])
    for (const c of this.captions?.at(frame) ?? [])
      result.push({
        clip: c,
        start: c.startFrame,
        end: c.startFrame + c.durationFrames,
        images: [],
        layer: -1
      })
    return result
  }
  mixProject?: Project
  constructor(p: Project, audio = false) {
    const sounds = active(p).tracks.filter((t) => t.kind === 'audio')
    if (
      sounds.some((t) => t.clips.length) &&
      (audio ||
        !!active(p).mixer ||
        !!active(p).mastering ||
        !!active(p).autoMix?.config.enabled ||
        sounds.some(
          (t) =>
            t.strip ||
            (t.volume ?? 0) < -60 ||
            t.automation?.length ||
            !!t.pan ||
            (t.volume ?? 0) > 6 ||
            t.clips.some(
              (c) =>
                c.type === 'audio' &&
                (c.audio.rack?.length ||
                  c.audio.edit ||
                  c.audio.gainDb > 12 ||
                  !!c.audio.pan ||
                  !!c.audio.fadeIn ||
                  !!c.audio.fadeOut)
            )
        ))
    )
      this.mixProject = p
    const seqColor = active(p)
    const hasColor = sequenceManaged(seqColor, p.settings)
    const book = active(p).captions
    if (book) this.captions = new CaptionIndex(book, sequenceSettings(p))
    const assets = new Map(p.mediaAssets.map((a) => [a.id, a]))
    const tracks = active(p).tracks,
      links = byClip(active(p), fps(sequenceSettings(p).frameRate))
    const solo = tracks.some((t) => t.kind === 'audio' && t.enabled !== false && t.solo),
      rate = sequenceSettings(p).frameRate
    for (const [order, t] of tracks.entries()) {
      if (t.enabled === false || (t.kind === 'video' ? !t.visible : t.muted || (solo && !t.solo))) continue
      const items: Layer[] = [],
        end: number[] = []
      for (const c of t.clips) {
        if (!c.enabled) continue
        if (c.type === 'text') {
          const sides = links.get(c.id)
          this.overlays.push({
            clip: c,
            follow: linkFor(c, p),
            sides,
            layer: order,
            ...extended(c, sides),
            images: imageIds(c).flatMap((id) => assets.get(id) ?? [])
          })
          continue
        }
        if (!c.assetId) continue
        const a = assets.get(c.assetId)
        if (!a) continue
        const l = layer(c, a, rate, t.muted || (t.kind === 'video' && solo))
        l.layer = order
        if (hasColor && t.kind === 'video')
          l.color = {
            clip: c,
            fps: fps(rate),
            grades: c.grades,
            luts: p.colors?.luts,
            adjustments: seqColor.adjustments,
            track: t.id,
            video: c.type === 'video',
            id: c.id,
            info: a.metadata.colorInfo
          }
        if (l.audioOnly && l.muted) continue
        l.pan = (t.pan ?? 0) + ('audio' in c ? (c.audio?.pan ?? 0) : 0)
        if (c.type === 'audio' && (c.audio.fadeIn || c.audio.fadeOut)) {
          const start = c.startFrame,
            duration = c.durationFrames
          const first = Math.min(duration, (c.audio.fadeIn ?? 0) * fps(rate)),
            last = Math.min(duration, (c.audio.fadeOut ?? 0) * fps(rate))
          l.fade = (n) =>
            Math.max(
              0,
              (first ? Math.min(1, (n - start) / first) : 1) *
                (last ? Math.min(1, (start + duration - n) / last) : 1)
            )
        }
        l.volume = (t.volume ?? 0) + ('audio' in c ? (c.audio?.gainDb ?? 0) : 0)
        if (c.camera?.enabled && c.camera.layers.length) {
          l.scene = planesFor(c).map(({ clip, plane }) => ({
            ...layer(clip, assets.get(clip.assetId!)!, rate, true),
            color: l.color ? { ...l.color, id: clip.id + '-' + (plane?.id ?? 'base') } : undefined,
            plane,
            layer: order
          }))
        }
        const sides = links.get(c.id)
        if (sides) {
          for (const part of spans(p, c, sides)) {
            const props = {
              sides,
              duration: c.durationFrames,
              visibleStart: part.start,
              end: part.end,
              remapped: part.clip.remap ? part.clip : undefined,
              hold: part.clip.holdSeconds
            }
            items.push({ ...l, ...props, scene: l.scene?.map((plane) => ({ ...plane, ...props })) })
          }
        } else items.push(l)
      }
      items.sort((a, b) => (a.visibleStart ?? a.start) - (b.visibleStart ?? b.start))
      for (const item of items) end.push(Math.max(end.at(-1) ?? 0, item.end))
      if (items.length) this.tracks.push({ items, end })
    }
    this.overlays.sort((a, b) => a.start - b.start)
    for (const item of this.overlays) this.ends.push(Math.max(item.end, this.ends.at(-1) ?? 0))
  }
  at(frame: number) {
    const result: Scene = { layers: [] }
    for (const { items, end } of this.tracks) {
      let lo = 0,
        hi = items.length
      while (lo < hi) {
        const m = (lo + hi) >>> 1
        if ((items[m].visibleStart ?? items[m].start) <= frame) lo = m + 1
        else hi = m
      }
      for (let i = lo - 1; i >= 0 && end[i] > frame; i--) {
        const item = items[i]
        if (frame >= item.end) continue
        result.layers!.push(...(item.scene ?? [item]))
        if (item.audioOnly) result.audio ??= item
        else result.visual ??= item.scene ? item.scene[0] : item
        if (!item.sides) break
      }
    }
    return result
  }
}
