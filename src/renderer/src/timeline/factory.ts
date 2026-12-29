import {
  active,
  initialTransform,
  sequenceSettings,
  trackNames,
  type Project,
  type TimelineClip as Clip,
  type TimelineTrack as Track
} from '../../../shared/project'
import type { MediaDragPayload } from '../../../shared/media'
import { assetRate, assetCount } from '../preview/provider'
import type { SourceSelection } from '../preview/transport'
import { framesToSeconds, fps } from '../features/time'

const uuid = () => crypto.randomUUID()
const catalogs = new WeakMap<Project['mediaAssets'], Map<string, Project['mediaAssets'][number]>>()
export function catalog(p: Project) {
  const a = p.mediaAssets
  if (!catalogs.has(a)) catalogs.set(a, new Map(a.map((x) => [x.id, x])))
  return catalogs.get(a)!
}
export type Placement = {
  payload: MediaDragPayload
  start: number
  video: string
  audio: string
  mode: 'bothAV' | 'videoOnly' | 'audioOnly'
  seconds: number
  selection?: SourceSelection | null
  offline?: string[]
}
export const colors = ['#8257BE', '#B97835', '#287F83', '#356DB7', '#34865E', '#998335', '#AB653C', '#6956A7']
export function makeTrack(kind: Track['kind'], index: number): Track {
  const n = kind === 'video' ? 3 - index : 4 + index
  return {
    id: uuid(),
    kind,
    name: trackNames[n] ?? (kind === 'video' ? 'V' : 'A') + (index + 1),
    color: colors[n] ?? (kind === 'video' ? colors[3] : colors[4]),
    visible: true,
    locked: false,
    muted: false,
    solo: false,
    clips: []
  }
}
export function overlaps(c: Clip, start: number, end: number) {
  return c.startFrame < end && c.startFrame + c.durationFrames > start
}
export function checkTrack(t: Track | undefined, kind: Track['kind']): asserts t is Track {
  if (!t || t.kind !== kind) throw Error('missingTarget')
  if (t.locked) throw Error('trackLocked')
}
export function place(p: Project, input: Placement, draft = false) {
  const { payload, mode, seconds, selection } = input,
    r = sequenceSettings(p).frameRate
  const assets = catalog(p)
  if (
    payload.kind !== 'bara-media' ||
    payload.projectId !== p.id ||
    !payload.assetIds.length ||
    !Number.isInteger(input.start) ||
    input.start < 0
  )
    throw Error('missingSource')
  const tracks = active(p).tracks
  let start = input.start
  const clips: Clip[] = []
  for (const id of payload.assetIds) {
    const a = assets.get(id)
    if (!a || a.type === 'subtitle' || a.preview === 'unsupported' || input.offline?.includes(id))
      throw Error('missingSource')
    const marks = selection?.assetId === id && a.type !== 'image' ? selection : null
    const sr = marks?.frameRate ?? assetRate(a, r)
    const length = a.type === 'image' ? seconds : a.metadata.duration
    if (!length || length <= 0) throw Error('missingSource')
    const first = marks?.sourceInFrame ?? 0,
      last = marks?.sourceOutFrame ?? assetCount(length, sr)
    const from = framesToSeconds(first, sr),
      to = Math.min(length, framesToSeconds(last, sr))
    if (from >= to || first < 0 || last > assetCount(length, sr)) throw Error('invalidRange')
    const durationFrames = Math.max(1, Math.round((to - from) * fps(r)))
    const visual = a.type !== 'audio' && mode !== 'audioOnly'
    const audio =
      a.type !== 'image' && mode !== 'videoOnly' && (a.type === 'audio' || a.metadata.hasAudio !== false)
    if (!visual && !audio) throw Error('missingSource')
    const linkedGroupId = visual && audio ? uuid() : undefined
    function base(kind: Track['kind']) {
      const t = tracks.find((t) => t.id === (kind === 'video' ? input.video : input.audio))
      if (!draft) checkTrack(t, kind)
      if (!draft && t!.clips.some((c) => overlaps(c, start, start + durationFrames)))
        throw Error('clipOverlap')
      return {
        id: uuid(),
        trackId: kind === 'video' ? input.video : input.audio,
        assetId: id,
        ...(a!.streams ? { streams: a!.streams } : {}),
        name: a!.name,
        enabled: true,
        startFrame: start,
        durationFrames,
        sourceRate: sr,
        sourceInFrame: first,
        sourceOutFrame: last,
        sourceSeconds: { start: from, end: to },
        linkedGroupId,
        transform: { ...initialTransform },
        effects: [],
        keyframes: []
      }
    }
    if (visual)
      clips.push(
        a.type === 'image'
          ? { ...base('video'), type: 'image' }
          : { ...base('video'), type: 'video', audio: { gainDb: 0, pan: 0, muted: true } }
      )
    if (audio) clips.push({ ...base('audio'), type: 'audio', audio: { gainDb: 0, pan: 0, muted: false } })
    start += durationFrames
  }
  return clips
}
