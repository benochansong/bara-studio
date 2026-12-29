import { validBins, type Bin, type MediaAsset, type Project } from '../../../shared/project'
import type { Key } from '../i18n'
export const filters = [
  'allMedia',
  'video',
  'image',
  'audio',
  'subtitle',
  'offline',
  'unsupportedMedia',
  'aiGenerated',
  'stock',
  'favorites',
  'used',
  'unused'
] as const
export type Filter = (typeof filters)[number]
export const columns = [
  'fileName',
  'byType',
  'length',
  'resolution',
  'rate',
  'bytes',
  'status',
  'importedAt',
  'path'
] as const
export type Column = (typeof columns)[number] | 'modifiedAt'
export function usedAssets(p: Project) {
  const used = new Map<string, number>()
  for (const seq of p.sequences)
    for (const track of seq.tracks)
      for (const clip of track.clips) {
        for (const id of new Set([clip.assetId, ...(clip.camera?.layers.map((l) => l.assetId) ?? [])]))
          if (id) used.set(id, (used.get(id) ?? 0) + 1)
      }
  return used
}
const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
export function sortedAssets(
  project: Project,
  folder: string | null,
  term: string,
  filter: Filter,
  column: Column,
  desc: boolean,
  offline: string[]
) {
  const query = term.trim().toLowerCase()
  const used = usedAssets(project),
    missing = new Set(offline)
  const names = new Map(project.folders.map((f) => [f.id, f.name]))
  const files = project.mediaAssets.filter((a) => {
    if (!query && filter === 'allMedia' && a.folderId !== folder) return false
    if (
      query &&
      ![a.name, a.originalName, a.extension, a.notes, ...a.tags, names.get(a.folderId ?? '') ?? ''].some(
        (n) => n.toLowerCase().includes(query)
      )
    )
      return false
    switch (filter) {
      case 'allMedia':
        return true
      case 'offline':
        return missing.has(a.id)
      case 'unsupportedMedia':
        return a.preview === 'unsupported'
      case 'favorites':
        return a.favorite
      case 'used':
        return used.has(a.id)
      case 'unused':
        return !used.has(a.id)
      case 'stock':
      case 'aiGenerated':
        return a.source.type === filter
      default:
        return a.type === filter
    }
  })
  function value(a: MediaAsset) {
    switch (column) {
      case 'fileName':
        return a.name
      case 'length':
        return a.metadata.duration ?? -1
      case 'resolution':
        return (a.metadata.width ?? 0) * (a.metadata.height ?? 0)
      case 'rate':
        return a.metadata.frameRate ?? -1
      case 'byType':
        return a.type
      case 'status':
        return missing.has(a.id) ? 'offline' : a.preview
      case 'path':
        return a.absolutePath
      default:
        return a[column] ?? ''
    }
  }
  return files.sort((a, b) => {
    const x = value(a),
      y = value(b)
    return (
      (desc ? -1 : 1) *
      (typeof x === 'number' && typeof y === 'number' ? x - y : compare.compare(String(x), String(y)))
    )
  })
}
export function selectIds(
  ids: string[],
  selected: string[],
  id: string,
  anchor: string | null,
  ctrl: boolean,
  shift: boolean
) {
  if (shift && anchor && ids.includes(anchor)) {
    const a = ids.indexOf(anchor),
      b = ids.indexOf(id)
    const range = ids.slice(Math.min(a, b), Math.max(a, b) + 1)
    return ctrl ? [...new Set([...selected, ...range])] : range
  }
  return ctrl ? (selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]) : [id]
}
export function createBin(name: string, parentId: string | null): Bin {
  return { name, parentId, id: crypto.randomUUID() }
}
export function binPath(bins: Bin[], id: string | null) {
  const path: Bin[] = []
  while (id && path.length <= 64) {
    const item = bins.find((b) => b.id === id)
    if (!item) break
    path.unshift(item)
    id = item.parentId
  }
  return path
}
export function changeBin(p: Project, id: string, op: Key, name: string, parentId: string | null) {
  const bin = p.folders.find((b) => b.id === id)
  if (!bin) return {}
  if (op === 'duplicateBin') {
    const children = p.folders.filter((b) => binPath(p.folders, b.id).some((x) => x.id === id))
    const copies = new Map(children.map((b) => [b.id, crypto.randomUUID()]))
    return {
      folders: [
        ...p.folders,
        ...children.map((b) => ({
          ...b,
          id: copies.get(b.id)!,
          name: b.id === id ? name : b.name,
          parentId: b.id === id ? b.parentId : copies.get(b.parentId!)!
        }))
      ],
      mediaAssets: [
        ...p.mediaAssets,
        ...p.mediaAssets
          .filter((a) => a.folderId && copies.has(a.folderId))
          .map((a) => ({
            ...a,
            id: crypto.randomUUID(),
            folderId: copies.get(a.folderId!)!,
            thumbnailKey: null
          }))
      ]
    }
  }
  if (op === 'deleteBin') {
    return {
      folders: p.folders
        .filter((b) => b.id !== id)
        .map((b) => (b.parentId === id ? { ...b, parentId: bin.parentId } : b)),
      mediaAssets: p.mediaAssets.map((a) => (a.folderId === id ? { ...a, folderId: bin.parentId } : a))
    }
  }
  const folders = p.folders.map((b) => (b.id === id ? { ...b, name, parentId } : b))
  return validBins(folders) ? { folders } : {}
}
export function visibleRange(count: number, columns: number, step: number, top: number, height: number) {
  const start = Math.max(0, Math.floor(top / step) - 2) * columns
  return {
    start,
    end: Math.min(count, start + (Math.ceil(height / step) + 5) * columns),
    height: Math.ceil(count / columns) * step
  }
}
