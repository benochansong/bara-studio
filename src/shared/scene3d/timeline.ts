import {
  initialTransform,
  active,
  sequenceSettings,
  type Project,
  type TimelineTrack,
  type MediaAsset
} from '../project'
import { mapFrame, type Link, type Rate } from './model'
export function place(
  p: Project,
  assets: MediaAsset[],
  start: number,
  count: number,
  rate: Rate,
  link?: Link,
  replace = false
) {
  const s = active(p),
    id = crypto.randomUUID(),
    to = sequenceSettings(p).frameRate
  const frames = (i: number) => Math.round(mapFrame(i, rate, to))
  const track: TimelineTrack = {
    id,
    name: link?.current.name ?? assets[0].name,
    kind: 'video',
    locked: false,
    muted: false,
    solo: false,
    visible: true,
    clips: []
  }
  for (const [i, a] of assets.entries()) {
    if (a.type !== 'video' && a.type !== 'image') throw Error('badSource')
    const duration = frames(assets.length === 1 ? count : i + 1) - frames(i)
    if (duration <= 0) continue
    track.clips.push({
      id: crypto.randomUUID(),
      trackId: id,
      type: a.type,
      name: track.name,
      assetId: a.id,
      enabled: true,
      startFrame: start + frames(i),
      durationFrames: duration,
      sourceInFrame: 0,
      sourceOutFrame: duration,
      transform: { ...initialTransform },
      effects: [],
      keyframes: []
    })
  }
  if (!track.clips.length) throw Error('badSource')
  let tracks = [track, ...s.tracks]
  if (replace) {
    const last = link?.takes.at(-2)
    if (!last || assets.length !== 1 || assets[0].type !== 'video') throw Error('conflict')
    let hits = 0
    tracks = s.tracks.map((t) =>
      t.locked
        ? t
        : {
            ...t,
            clips: t.clips.map((c) => {
              if (c.type !== 'video' || c.assetId !== last.assetId) return c
              if (c.sourceOutFrame > frames(count)) throw Error('conflict')
              hits++
              return { ...c, assetId: assets[0].id }
            })
          }
    )
    if (!hits) throw Error('conflict')
  }
  return {
    ...p,
    mediaAssets: [...p.mediaAssets, ...assets],
    sequences: p.sequences.map((v) => (v === s ? { ...s, tracks } : v)),
    sceneLibrary: link ? p.sceneLibrary?.map((v) => (v.id === link.id ? link : v)) : p.sceneLibrary
  }
}
