import { z } from 'zod'
import type { Project } from '../../../shared/project'
import type { Key } from '../i18n'

export const historyOptions = z.object({
  steps: z.literal([20, 50, 100, 200, 500, 1000]),
  memory: z.literal([64, 128, 256, 512, 1024]),
  maxSnapshots: z.int().min(1).max(100),
  delay: z.int().min(100).max(2000),
  merge: z.boolean(),
  selection: z.boolean(),
  switchSequence: z.boolean(),
  timestamps: z.boolean(),
  confirm: z.boolean()
})
export type Limits = z.infer<typeof historyOptions>
export const defaults: Limits = {
  steps: 200,
  memory: 256,
  maxSnapshots: 10,
  delay: 400,
  merge: true,
  selection: true,
  switchSequence: true,
  timestamps: false,
  confirm: true
}
export type Selection = {
  clipIds: string[]
  trackIds: string[]
  clipId: string | null
  anchor: string | null
  mediaId: string | null
  folderId: string | null
}
export const blank: Selection = {
  clipIds: [],
  trackIds: [],
  clipId: null,
  anchor: null,
  mediaId: null,
  folderId: null
}
export const commands = [
  'edit',
  'placement',
  'link',
  'create',
  'sequence',
  'duplicate',
  'removeSequence',
  'addTracks',
  'track',
  'moveUp',
  'moveDown',
  'duplicateTrack',
  'deleteTrack',
  'place',
  'enabled',
  'transform',
  'marker',
  'removeMarker',
  'work',
  'project',
  'import',
  'asset',
  'relink',
  'removeMedia',
  'bin',
  'batch',
  'ai',
  'snapshot'
] as const
export type Description = {
  type: (typeof commands)[number]
  label: Key
  count?: number
  name?: string
  mergeKey?: string
  operations?: number
  transactionId?: string
}
export type Entry = Description & {
  id: string
  sessionId: string
  projectId: string
  sequenceId: string
  sequenceName: string
  time: number
  beforeId: string
  afterId: string
  before: Project
  after: Project
  selectionBefore: Selection
  selectionAfter: Selection
  bytes: number
  tracks: string[]
  clips: string[]
  assets: string[]
}
export type Snapshot = {
  id: string
  sessionId: string
  project: Project
  name: string
  description: string
  time: number
  sourceId: string
  selection: Selection
  bytes: number
  clips: number
}
export type History = {
  sessionId: string
  projectId: string
  baseId: string
  initialId: string
  currentId: string
  savedId: string | null
  entries: readonly Entry[]
  cursor: number
  snapshots: readonly Snapshot[]
  bytes: number
  mergeKey?: string
}
export function startHistory(p: Project, dirty = false): History {
  const id = crypto.randomUUID()
  return {
    sessionId: crypto.randomUUID(),
    projectId: p.id,
    baseId: id,
    initialId: id,
    currentId: id,
    savedId: dirty ? null : id,
    entries: [],
    cursor: 0,
    snapshots: [],
    bytes: 0
  }
}
export const barrier = (h: History): History => (h.mergeKey ? { ...h, mergeKey: undefined } : h)
export const dirty = (h: History) => h.currentId !== h.savedId
export const undoable = (h: History) => h.cursor > 0
export const redoable = (h: History) => h.cursor < h.entries.length
export const maxBytes = (limits: Limits) => limits.memory * 1024 * 1024
export function saved(h: History, ticket: { sessionId: string; stateId: string }) {
  return h.sessionId === ticket.sessionId ? { ...h, savedId: ticket.stateId } : h
}
