import type { MediaAsset, TimelineClip } from '../project'
import { preset } from '../camera/presets'
import { base, endOf, overlap, type Draft } from './draft'
import { stable, type Block, type Config } from './model'
export interface MediaMatcher {
  rank: (text: string, a: MediaAsset, folder: string) => string[]
}
export const tagMatcher: MediaMatcher = {
  rank(text, m, folder) {
    const v = text.toLowerCase(),
      terms = (s: string) =>
        s
          .toLowerCase()
          .split(/[^a-z0-9가-힣]+/g)
          .filter((x) => x.length >= 2 && v.includes(x))
    return [
      ...new Set([
        ...m.tags.filter((x) => x && v.includes(x.toLowerCase())),
        ...terms(m.name.replace(/\.[^.]+$/, '')),
        ...terms(m.notes),
        ...terms(folder)
      ])
    ]
  }
}
export function suggest(d: Draft, b: Block, matcher = tagMatcher) {
  const text = b.lines.map((a) => a.display).join(' ') + ' ' + (b.link?.keyword ?? '')
  return [...d.assets.values()]
    .flatMap((m) => {
      if (!['video', 'image'].includes(m.type) || d.offline.has(m.id)) return []
      const why = matcher.rank(text, m, d.p.folders.find((f) => f.id === m.folderId)?.name ?? '')
      if (!why.length) return []
      const fit = (m.metadata.duration ?? 0) * d.fps >= b.scene.end - b.scene.start
      return [
        {
          m,
          why: why.join(', '),
          score: why.length * 10 + Number(fit) + Number((m.metadata.width ?? 0) >= d.clock.width)
        }
      ]
    })
    .sort((a, b) => b.score - a.score)
}
export function speed(c: Config, available: number, goal: number, protect: boolean) {
  const rate = available / goal
  if (c.speed === 'original' || protect || rate < c.min || rate > c.max) return 1
  return rate
}
export function visual(d: Draft, b: Block) {
  const { scene: s, link } = b,
    c = d.c,
    r = d.fps,
    t = d.s.tracks.find((t) => t.id === 'V1')
  if (!t || t.locked) {
    d.log('locked', s.start, 'V1', 'critical', s.id)
    return
  }
  const existing = t.clips
    .filter((x) => x.enabled && overlap(s.start, s.end, x.startFrame, endOf(x)))
    .sort((a, b) => a.startFrame - b.startFrame)
  const gaps: number[][] = []
  let cursor = s.start
  for (const x of existing) {
    if (
      c.useVideo &&
      link?.assets.includes(x.assetId ?? '') &&
      x.startFrame === s.start &&
      !x.metadata?.sync
    ) {
      if (
        x.linkedGroupId ||
        x.holdSeconds != null ||
        x.camera ||
        x.animation ||
        x.keyframes.length ||
        x.remap ||
        x.playbackRate ||
        x.metadata?.locked === 'true' ||
        x.effects.length ||
        x.grades?.length ||
        d.s.transitions?.some((a) => a.incomingClipId === x.id || a.outgoingClipId === x.id)
      )
        d.log('protected', x.startFrame, x.name, 'critical', s.id)
      else if (x.type === 'video' && x.assetId) {
        const media = d.assets.get(x.assetId),
          hz = media?.metadata.frameRate || r
        const from = x.sourceSeconds?.start ?? x.sourceInFrame / hz
        const available = (media?.metadata.duration ?? 0) - from
        if (available > 0 && media?.metadata.hasAudio === false && !x.audio && c.preset !== 8) {
          const length = Math.min(s.end - s.start, Math.floor(available * r + 1e-5))
          if (length > 0 && length !== x.durationFrames) {
            const to = from + length / r
            t.clips = t.clips.filter((a) => a !== x)
            d.old.set(x.id, x)
            const item = {
              ...x,
              durationFrames: length,
              sourceOutFrame: Math.ceil(to * hz),
              sourceSeconds: { start: from, end: to }
            }
            if (d.put(item, s, length > x.durationFrames ? 'ExtendClip' : 'TrimClip')) s.visual.push(x.id)
            cursor = endOf(item)
            continue
          }
        } else d.log('protected', x.startFrame, x.name, 'warning', s.id)
      } else if (x.type === 'image') {
        t.clips = t.clips.filter((a) => a !== x)
        const item = {
          ...x,
          durationFrames: s.end - s.start,
          sourceOutFrame: x.sourceInFrame + s.end - s.start
        }
        d.old.set(x.id, x)
        if (d.put(item, s, 'AdjustImageDuration')) s.visual.push(item.id)
        cursor = s.end
        continue
      }
    }
    if (x.startFrame > cursor) gaps.push([cursor, x.startFrame])
    cursor = Math.max(cursor, endOf(x))
    s.visual.push(x.id)
    if (x.assetId && d.offline.has(x.assetId)) d.log('offline', x.startFrame, x.name, 'critical', s.id)
  }
  if (cursor < s.end) gaps.push([cursor, s.end])
  if (!gaps.length) return
  const assigned = link?.assets ?? []
  const used = new Set(existing.map((x) => x.assetId))
  const candidates = assigned.filter((id) => !used.has(id))
  const list = assigned.length
    ? candidates.flatMap((id) => {
        const m = d.assets.get(id)
        if (!m || d.offline.has(id) || !['video', 'image'].includes(m.type)) {
          d.log('offline', s.start, m?.name ?? id, 'critical', s.id)
          return []
        }
        return [{ m, why: '↔' }]
      })
    : suggest(d, b).slice(0, 2)
  let count = 0
  for (const [lo, hi] of gaps) {
    let at = lo
    for (let i = 0; i < list.length && at < hi; i++) {
      const { m, why } = list[i],
        available = hi - at
      const size = Math.max(1, Math.round(available / (list.length - i)))
      const insert = (length: number, from: number, rate: number, hold = false) => {
        if (length < 1) return
        const id = stable(s.id, 'V1', count++),
          x = base('V1', id, m.name, at, length)
        let clip: TimelineClip
        if (m.type === 'image') {
          const ratio = (m.metadata.width ?? 0) / (m.metadata.height ?? 1)
          if (ratio && Math.abs(ratio - d.clock.width / d.clock.height) > 0.08)
            d.log('crop', at, m.name, 'info', s.id)
          const motion = c.camera >= 0 && length >= r * c.imageMin
          clip = {
            ...x,
            type: 'image',
            assetId: m.id,
            camera: motion ? preset(c.camera, length, d.clock, r, stable(id, 'cam'), 'subtle') : undefined
          }
          if (length > c.imageMax * r && !motion) d.log('still', at, m.name, 'warning', s.id)
        } else {
          const sr = m.metadata.frameRate || r,
            last = m.metadata.duration ?? 0,
            to = Math.min(last, from + (hold ? 1 / sr : (length * rate) / r)),
            first = Math.floor(from * sr)
          if (to <= from) return
          clip = {
            ...x,
            type: 'video',
            assetId: m.id,
            sourceSeconds: { start: from, end: to },
            sourceInFrame: first,
            sourceOutFrame: Math.max(first + 1, Math.ceil(to * sr)),
            playbackRate: rate !== 1 ? rate : undefined,
            holdSeconds: hold ? from : undefined,
            holdMode: hold ? 'replace' : undefined
          }
        }
        if (
          d.put(
            clip,
            s,
            hold
              ? 'Hold'
              : rate !== 1
                ? 'AdjustSpeed'
                : m.type === 'image'
                  ? 'AdjustImageDuration'
                  : length < (m.metadata.duration ?? 0) * r
                    ? 'TrimClip'
                    : 'InsertVisual',
            why
          )
        ) {
          s.visual.push(id)
          if (clip.camera) s.animations.push(id)
        }
        at += length
      }
      if (m.type === 'image') {
        insert(size, 0, 1)
        continue
      }
      const span = m.metadata.duration ?? 0
      if (!span) {
        d.log('missing', at, m.name)
        continue
      }
      const limit = Math.floor(span * r + 0.00001)
      const protect =
        m.metadata.hasAudio !== false ||
        c.preset === 8 ||
        m.tags.some((x) => /dialogue|interview|speech|대화|인터뷰|lip|locked|정밀/i.test(x))
      if (limit >= size) {
        const from = Math.min(span - size / r, Math.max(0, (link?.focus ?? span / 2) - size / (2 * r)))
        insert(size, Math.max(0, from), 1)
      } else if (i + 1 < list.length) insert(limit, 0, 1)
      else {
        const rate = speed(c, span, size / r, protect)
        if (rate !== 1) {
          insert(size, 0, rate)
          d.log('speed', at - size, rate.toFixed(3) + '×', 'info', s.id)
        } else {
          insert(limit, 0, 1)
          if (limit > 0 && c.loop && !protect)
            while (at < hi && count < 1000) insert(Math.min(limit, hi - at), 0, 1)
          if (at < hi && hi - at <= Math.round(c.hold * r) && !protect) {
            d.log('hold', at, m.name, 'info', s.id)
            insert(hi - at, Math.max(0, span - 1 / (m.metadata.frameRate || r)), 1, true)
          }
        }
      }
    }
    if (at < hi) {
      d.missing += hi - at
      d.log('gap', at, String(hi - at), 'warning', s.id)
    }
  }
}
