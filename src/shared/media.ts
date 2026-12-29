import type { MediaAsset, MediaType } from './project'

export type Availability = 'online' | 'offline' | 'inaccessible' | 'invalid'
export type Processing = 'pending' | 'analyzing' | 'ready' | 'failed'
export type MediaDragPayload = { kind: 'bara-media'; projectId: string; assetIds: string[] }
export type Candidate = {
  token: string
  name: string
  folders: string[]
  bytes: number
  type?: MediaType
  problem?: string
}
export type Collision = 'skip' | 'autoRename' | 'cancel'
export type Scan = {
  recursive: boolean
  structure: boolean
  skipDuplicates: boolean
  copy: boolean
  types: MediaType[]
  collision: Collision
}
export type MediaRequest =
  | { op: 'restore'; assets: MediaAsset[] }
  | { op: 'pick'; folder: boolean; lang: 'en' | 'ko' }
  | { op: 'cancel' | 'cache' | 'clearCache' | 'finish' }
  | { op: 'register'; token: string; copy: boolean; collision: Collision; skipDuplicates: boolean }
  | { op: 'clone'; id: string; newId: string }
  | { op: 'release'; ids: string[] }
  | { op: 'thumbnail'; id: string; image: string }
  | { op: 'check' | 'reveal' | 'copyPath' | 'refresh'; id: string }
  | { op: 'limit'; mb: number }
  | { op: 'subtitle'; id: string; encoding: string }
  | {
      op: 'confirmReplacement'
      id: string
      width: number | null
      height: number | null
      duration: number | null
      lang: 'en' | 'ko'
    }
  | { op: 'replacement'; asset: MediaAsset; lang: 'en' | 'ko' }
export interface CacheInfo {
  path: string
  size: number
  mb: number
}
export interface Cue {
  start: number
  end: number
  text: string
}
export type MediaResponse = {
  offline?: string[]
  files?: Candidate[]
  asset?: MediaAsset
  cache?: CacheInfo
  cached?: boolean
  issue?: string
  cancelled?: boolean
  existingId?: string
  skipped?: boolean
  cues?: Cue[]
  candidates?: string[]
}
export const mediaChannel = 'studio:media'
export const mediaDropChannel = 'studio:media-drop'
export const mediaProgressChannel = 'studio:media-scan'
export const assetUrl = (id: string, key: string | null, kind = 'asset') =>
  'bara-media://' + kind + '/' + encodeURIComponent(id) + '?v=' + (key ?? '')
export function duration(n: number | null) {
  if (n === null || !Number.isFinite(n)) return '—'
  const sec = Math.floor(n)
  return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
    .slice(sec >= 3600 ? 0 : 1)
    .map((v) => String(v).padStart(2, '0'))
    .join(':')
}
export function fileSize(n: number) {
  const i = Math.min(4, Math.max(0, Math.floor(Math.log(n || 1) / Math.log(1024))))
  return (n / 1024 ** i).toFixed(i ? 1 : 0) + ' ' + ['B', 'KB', 'MB', 'GB', 'TB'][i]
}
