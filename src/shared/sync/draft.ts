import {
  active,
  initialTransform,
  sequenceSettings,
  type Project,
  type TimelineClip,
  type MediaAsset
} from '../project'
import { digest } from '../duck/model'
import { fps } from '../subtitles/timing'
import { stable, type Log, type Config, type Item, type Op, type Scene } from './model'
export const endOf = (x: TimelineClip) => x.startFrame + x.durationFrames
export const overlap = (a: number, b: number, c: number, d: number) => a < d && c < b
export function base(trackId: string, id: string, name: string, startFrame: number, durationFrames: number) {
  return {
    id,
    trackId,
    name: name.slice(0, 255),
    startFrame,
    durationFrames,
    sourceInFrame: 0,
    sourceOutFrame: durationFrames,
    enabled: true,
    effects: [],
    keyframes: [],
    transform: { ...initialTransform }
  }
}
export const revision = (p: Project) =>
  digest([
    p.id,
    p.activeSequenceId,
    sequenceSettings(p),
    active(p),
    p.mediaAssets.map((m) => [
      m.id,
      m.name,
      m.absolutePath,
      m.folderId,
      m.type,
      m.metadata.frameRate,
      m.tags,
      m.notes,
      m.modifiedAt,
      m.bytes,
      m.metadata.duration,
      m.metadata.height,
      m.metadata.width,
      m.metadata.hasAudio,
      m.audioLibrary
    ]),
    p.folders,
    p.scriptScenes
  ])
export class Draft {
  s: ReturnType<typeof active>
  clock: ReturnType<typeof sequenceSettings>
  fps: number
  assets: Map<string, MediaAsset>
  ops: Op[] = []
  owned: Item[] = []
  old = new Map<string, TimelineClip>()
  priorTrack?: string
  previousCues = new Map<string, import('../subtitles/model').Cue>()
  missing = 0
  constructor(
    readonly p: Project,
    readonly c: Config,
    readonly offline: Set<string>,
    readonly log: Log,
    readonly target: Set<string>,
    readonly all: boolean
  ) {
    this.s = active(p)
    this.clock = sequenceSettings(p)
    this.fps = fps(this.clock.frameRate)
    this.assets = new Map(p.mediaAssets.map((a) => [a.id, a]))
  }
  remember(id: string, scene: string, kind: Item['kind'], value: unknown) {
    this.owned.push({ id, scene, kind, hash: digest(value) })
  }
  remove(only?: import('./model').Scope['only']) {
    const s = this.s,
      owned = s.sync?.owned ?? []
    const ids = new Set(owned.filter((x) => x.kind === 'cue').map((x) => x.id))
    this.priorTrack = s.captions?.tracks.find(
      (t) => t.languageCode === this.c.lang && t.cues.some((a) => ids.has(a.id))
    )?.id
    const keep = new Map(owned.map((x) => [x.id, x]))
    const removable = (value: { id: string }, locked: boolean, at: number, kind: Item['kind']) => {
      const item = keep.get(value.id)
      const c = this.c
      if (only && kind === 'marker' && (only !== 'music' || item?.scene !== 'global')) return false
      if (kind === 'clip' && 'trackId' in value) {
        if (value.id === stable(s.id, 'voice')) return false
        if (
          (value.trackId === 'V1' && (!c.visual || c.master === 'video')) ||
          (value.trackId === 'V4' && !c.motion)
        )
          return false
        if (
          'type' in value &&
          value.type === 'audio' &&
          (item?.scene === 'global' ? !c.music || !c.song : !c.effects)
        )
          return false
      }
      if ((kind === 'transition' && (!c.visual || c.master === 'video')) || (kind === 'mix' && !c.duck))
        return false
      if (!item || item.kind !== kind || !this.target.has(item.scene)) return false
      if (locked || digest(value) !== item.hash) {
        this.log(locked ? 'locked' : 'edited', at, value.id, 'critical', item.scene)
        return false
      }
      keep.delete(value.id)
      return true
    }
    for (const track of s.tracks)
      track.clips = track.clips.filter((x) => {
        if (
          !removable(
            x,
            track.locked || x.metadata?.locked === 'true' || (x.type === 'audio' && !!x.audio.edit?.locked),
            x.startFrame,
            'clip'
          )
        )
          return true
        this.old.set(x.id, x)
        return false
      })
    if (this.c.subtitle === 'new')
      for (const t of s.captions?.tracks ?? [])
        if (t.id === this.priorTrack)
          t.cues = t.cues.filter((x) => {
            if (!removable(x, t.locked || !!x.locked, x.startFrame, 'cue')) return true
            if (s.sync?.config.preset === this.c.preset) this.previousCues.set(x.id, x)
            return false
          })
    s.markers = s.markers.filter((x) => !removable(x, false, x.frame, 'marker'))
    if (s.transitions)
      s.transitions = s.transitions.filter(
        (x) =>
          !removable(
            x,
            x.locked || !!s.tracks.find((t) => t.id === x.trackId)?.locked,
            x.cutFrame,
            'transition'
          )
      )
    if (s.autoMix && removable({ ...s.autoMix, id: s.autoMix.planId }, false, 0, 'mix')) s.autoMix = undefined
    this.owned = [...keep.values()]
  }
  put(x: TimelineClip, scene: Scene | undefined, type: string, reason = '') {
    const track = this.s.tracks.find((t) => t.id === x.trackId),
      id = scene?.id ?? 'global'
    if (!track || track.locked || track.enabled === false || !track.visible) {
      this.log('locked', x.startFrame, x.trackId, 'critical', id)
      return false
    }
    if (x.durationFrames < 1 || x.startFrame < 0 || (x.assetId && this.offline.has(x.assetId))) {
      this.log('offline', x.startFrame, x.name, 'critical', id)
      return false
    }
    if (track.clips.some((a) => a.id === x.id || overlap(a.startFrame, endOf(a), x.startFrame, endOf(x)))) {
      this.log('overlap', x.startFrame, x.trackId, 'critical', id)
      return false
    }
    const prior = this.old.get(x.id)
    if (!prior || prior.metadata?.sync) {
      x.metadata = { ...x.metadata, sync: id }
      this.remember(x.id, id, 'clip', x)
    }
    track.clips.push(x)
    if (!prior || digest(prior) !== digest(x))
      this.ops.push({
        id: x.id,
        scene: id,
        type:
          prior && prior.durationFrames === x.durationFrames && prior.startFrame !== x.startFrame
            ? 'MoveClip'
            : type,
        track: track.id,
        at: x.startFrame,
        length: x.durationFrames,
        before: prior?.startFrame,
        prior: prior?.durationFrames,
        rate: x.playbackRate,
        reason
      })
    return true
  }
  marker(scene: string, at: number, label: string, kind: string) {
    const id = stable(this.s.id, scene, kind, at),
      m = { id, name: label.slice(0, 255), frame: at, color: kind === 'beat' ? '#42b883' : '#4285ff' }
    if (this.s.markers.some((a) => a.id === id)) return
    this.s.markers.push(m)
    this.remember(id, scene, 'marker', m)
    this.ops.push({ id, scene, type: 'CreateMarker', track: 'M', at, length: 0 })
  }
}
