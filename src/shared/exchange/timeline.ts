import {
  active,
  initialTransform,
  sequenceSettings,
  type Project,
  type TimelineTrack,
  type TimelineClip,
  type Transform
} from '../project'
import { empty, type Field } from '../animation/model'
import { upsert } from '../animation/commands'
import type { Link, Part, Sheet, Material, Fit, Role, Version } from './model'
const id = () => crypto.randomUUID()
export const presets = [
  'still',
  'reveal',
  'sequence',
  'parallax',
  'character',
  'background',
  'infographic',
  'logo',
  'news',
  'ranking',
  'education',
  'float',
  'explode',
  'dynamic',
  'depth',
  'poster'
] as const
export type Preset = (typeof presets)[number]
export function motion(preset: Preset, i: number, length: number) {
  if (preset === 'still' || length < 2) return
  const a = empty(),
    end = length - 1
  const delay = Math.min(end - 1, Math.round(end / 2), i * 6)
  const put = (key: Field, from: number, to: number, at = 0, last = end) => {
    upsert(a, key, at, from, 'ease-in-out')
    upsert(a, key, last, to)
  }
  const zoom = (v: number, w: number, stop = end) => {
    put('scaleX', v, w, 0, stop)
    put('scaleY', v, w, 0, stop)
  }
  const enter = Math.max(1, Math.min(20, end - delay))
  const stagger = () => put('opacity', 0, 1, delay, delay + enter)
  switch (preset) {
    case 'reveal':
      put('right', 99, 0, 0, enter)
      break
    case 'sequence':
      stagger()
      break
    case 'parallax':
      zoom(115, 119)
      put('x', -16 * (1 + (i % 5)), 16 * (1 + (i % 5)))
      break
    case 'character':
      put('x', -270, 0, 0, enter)
      stagger()
      break
    case 'background':
      zoom(100, 118)
      break
    case 'infographic':
      put('bottom', 98, 0, delay, delay + enter)
      stagger()
      break
    case 'logo':
      zoom(60, 100, enter)
      put('rotation', -9, 0, 0, enter)
      stagger()
      break
    case 'news':
      put('y', 100, 0, 0, enter)
      break
    case 'ranking':
      put('x', 160, 0, delay, delay + enter)
      stagger()
      break
    case 'education':
      put('left', 98, 0, delay, delay + enter)
      break
    case 'float':
      put('y', -12 - (i % 7), 12 + (i % 7))
      break
    case 'explode':
      put('x', 0, Math.cos(i * 2.4) * 115)
      put('y', 0, Math.sin(i * 2.4) * 115)
      break
    case 'dynamic':
      put('rotation', 6, 0, 0, enter)
      put('y', -80, 0, 0, enter)
      stagger()
      break
    case 'depth':
      zoom(125 + (i % 10), 100)
      put('opacity', 0, 1, 0, enter)
      break
    case 'poster':
      zoom(106, 100)
      stagger()
      if (delay + enter < end) put('opacity', 1, 0, Math.max(delay + enter, end - 16), end)
      break
  }
  return a
}
export type Placement = {
  at: number
  duration: number
  role: Role
  preset: Preset
  placement: 'library' | 'overlay' | 'background' | 'replace'
  clip?: string
  embedded?: boolean
}
export function snapshot(sheet: Sheet, { asset, part }: Material, affected: string[] = []): Version {
  return {
    id: id(),
    assetId: asset.id,
    origin: sheet.documentId,
    source: sheet.source,
    hash: sheet.hash,
    partHash: part.partHash,
    revision: sheet.revision,
    at: new Date().toISOString(),
    modified: sheet.modified,
    width: part.width,
    height: part.height,
    layerId: part.layerId,
    name: part.name,
    parent: part.parent,
    order: part.order,
    blend: part.blend,
    visible: part.visible,
    locked: part.locked,
    affected
  }
}
export function insert(p: Project, sheet: Sheet, items: Material[], options: Placement): Project {
  const seq = active(p),
    tracks: TimelineTrack[] = [],
    links = [...(p.canvasLinks ?? [])]
  const replaced = seq.tracks.find(
    (t) => !t.locked && t.clips.some((c) => c.id === options.clip && c.type === 'image')
  )
  if (options.placement === 'replace' && (!replaced || items.length !== 1)) throw Error('conflict')
  const next = items.map(({ asset, part }, i) => {
    const affected: string[] = []
    if (options.placement === 'overlay' || options.placement === 'background') {
      const trackId = id()
      const c: TimelineClip = {
        type: 'image',
        id: id(),
        trackId,
        name: part.name,
        assetId: asset.id,
        enabled: part.visible,
        startFrame: options.at,
        durationFrames: options.duration,
        sourceInFrame: 0,
        sourceOutFrame: options.duration,
        transform: { ...initialTransform, blend: part.blend },
        animation: motion(options.preset, i, options.duration),
        effects: [],
        keyframes: []
      }
      tracks.unshift({
        kind: 'video',
        id: trackId,
        locked: part.locked,
        visible: true,
        muted: false,
        solo: false,
        name: part.name,
        clips: [c]
      })
      affected.push(c.id)
    } else if (options.placement === 'replace') affected.push(options.clip!)
    links.push({
      id: id(),
      role: options.role,
      documentId: sheet.documentId,
      application: sheet.application,
      mode: part.locked ? 'locked' : 'ask',
      handle: options.embedded ? null : sheet.handle,
      current: snapshot(sheet, { asset, part }, affected),
      versions: []
    })
    return asset
  })
  const existing = seq.tracks.map((t) =>
    options.placement === 'replace' && t === replaced
      ? {
          ...t,
          clips: t.clips.map((c) =>
            c.id === options.clip && c.type === 'image' ? { ...c, assetId: next[0].id } : c
          )
        }
      : t
  )
  const at = options.placement === 'background' ? existing.filter((t) => t.kind === 'video').length : 0
  existing.splice(at, 0, ...tracks)
  return {
    ...p,
    mediaAssets: [...p.mediaAssets, ...next],
    canvasLinks: links,
    sequences: p.sequences.map((s) => (s === seq ? { ...seq, tracks: existing } : s))
  }
}
export function usage(p: Project) {
  const map = new Map<string, { clip: string; sequence: string; name: string; locked: boolean }[]>()
  for (const seq of p.sequences)
    for (const t of seq.tracks)
      for (const c of t.clips) {
        if (c.type !== 'image') continue
        if (!map.has(c.assetId)) map.set(c.assetId, [])
        map.get(c.assetId)!.push({ clip: c.id, sequence: seq.id, name: seq.name, locked: t.locked })
      }
  return map
}
export function compare(link: Link, sheet: Sheet) {
  const a = link.current,
    b = sheet.parts.find((v) => v.layerId === a.layerId)
  if (!b) return 'removed'
  if (link.documentId !== sheet.documentId) return 'conflict'
  if (a.width !== b.width || a.height !== b.height) return 'resized'
  if (
    b.blend !== (a.blend ?? 'normal') ||
    b.locked !== a.locked ||
    b.visible !== a.visible ||
    b.order !== a.order ||
    b.name !== a.name ||
    b.parent !== a.parent
  )
    return 'structure'
  return a.partHash === b.partHash ? 'current' : 'modified'
}
function adjust(
  t: Transform,
  prev: Version,
  part: Pick<Part, 'width' | 'height'>,
  size: { width: number; height: number },
  fit: Fit,
  custom: number
) {
  const sx = size.width / part.width,
    sy = size.height / part.height,
    k = Math.min(sx, sy)
  if (fit === 'scale') return t
  if (fit === 'visual') {
    const a = Math.min(size.width / prev.width, size.height / prev.height)
    return {
      ...t,
      scaleX: (t.scaleX * prev.width * a) / (part.width * k),
      scaleY: (t.scaleY * prev.height * a) / (part.height * k)
    }
  }
  const scale =
    fit === 'original'
      ? 100 / k
      : fit === 'fill'
        ? (100 * Math.max(sx, sy)) / k
        : fit === 'custom'
          ? custom
          : 100
  return { ...t, scaleX: scale, scaleY: scale }
}
export type Scope = 'project' | 'sequence' | 'clip'
export function update(
  p: Project,
  link: Link,
  version: Version,
  scope: Scope,
  clipId: string | null,
  fit: Fit = 'visual',
  custom = 100,
  handle = link.handle
): Project {
  if (link.mode === 'locked' || !p.mediaAssets.some((a) => a.id === version.assetId && a.type === 'image'))
    throw Error('conflict')
  const affected: string[] = []
  let preserve = false,
    used = false
  const sequences = p.sequences.map((s) => {
    let changed = false
    const tracks = s.tracks.map((t) => {
      let touched = false
      const clips = t.clips.map((c) => {
        if (c.type !== 'image' || c.assetId !== link.current.assetId) return c
        used = true
        if (
          t.locked ||
          (scope !== 'project' && s.id !== p.activeSequenceId) ||
          (scope === 'clip' && c.id !== clipId)
        ) {
          preserve = true
          return c
        }
        touched = changed = true
        affected.push(c.id)
        const transform = adjust(
          c.transform,
          link.current,
          version,
          s.settings ?? sequenceSettings(p),
          fit,
          custom
        )
        return { ...c, assetId: version.assetId, transform }
      })
      return touched ? { ...t, clips } : t
    })
    return changed ? { ...s, tracks } : s
  })
  if ((used || scope !== 'project') && !affected.length) throw Error('conflict')
  const next: Link = {
    ...link,
    id: preserve ? id() : link.id,
    handle,
    documentId: version.origin,
    ignored: undefined,
    current: { ...version, affected },
    versions: [...link.versions.filter((v) => v.id !== version.id), link.current]
  }
  return {
    ...p,
    sequences,
    canvasLinks: [
      ...(p.canvasLinks ?? []).flatMap((l) =>
        l.id !== link.id ? [l] : preserve ? [{ ...l, mode: 'locked' as const }] : []
      ),
      next
    ]
  }
}
