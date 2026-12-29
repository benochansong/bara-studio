import type { MediaAsset, Project } from './project'

export type Recent = {
  path: string
  name: string
  opened: string
  modified: string
  resolution: string
  fps: number
  duration: number
  thumbnail: string | null
  lastOffline?: number
  pinned: boolean
  missing?: boolean
}
export type Backup = { id: string; source: string; file: string; date: string; bytes: number }
export type CreateOptions = { location: string; folder: boolean; subfolders: boolean; remember: boolean }
export type FileRequest =
  | { op: 'launch' | 'init' | 'browse' | 'open' | 'recent' | 'clear' | 'close' }
  | { op: 'example'; id: import('./starters').ExampleId }
  | { op: 'create'; project: Project; options: CreateOptions; lang: 'en' | 'ko' }
  | { op: 'archive' | 'copy'; project: Project }
  | {
      op: 'save' | 'saveAs'
      project: Project
      preview?: string
      lastOffline?: number
      changes?: import('./large/recovery').ChangeSet
    }
  | { op: 'pin' | 'remove' | 'locate' | 'show' | 'openRecent'; path: string }
  | { op: 'backups'; path?: string }
  | { op: 'backup'; id: string }

export type Issue =
  | 'invalid'
  | 'newer'
  | 'older'
  | 'access'
  | 'diskFull'
  | 'missing'
  | 'tooLarge'
  | 'backupError'
  | 'saveFailed'
  | 'unsupported'
  | 'ipcError'
  | 'ioError'
  | 'storageError'
  | 'error'
export type FileResult = {
  issue?: Issue
  detail?: string
  cancelled?: boolean
  location?: string
  recent?: Recent[]
  backups?: Backup[]
  path?: string
  project?: Project
  offline?: string[]
  assets?: MediaAsset[]
}
export const fileChannel = 'studio:project'
export const closeChannel = 'studio:confirm-close'
export const dropChannel = 'studio:drop'
export const extension = '.barastudio'
