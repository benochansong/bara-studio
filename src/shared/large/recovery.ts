import { z } from 'zod'
const ids = z.array(z.string().min(1).max(255)).max(50000)
export const changes = z.strictObject({
  revision: z.int().nonnegative(),
  state: z.uuid(),
  last: z.uuid().nullable(),
  dirtySequences: ids,
  dirtyEntities: ids,
  dirtyRanges: z
    .array(z.tuple([z.string().min(1).max(255), z.int().nonnegative(), z.int().nonnegative()]))
    .max(128),
  full: z.boolean()
})
export type ChangeSet = z.infer<typeof changes>
export interface ProjectRecoveryContext extends ChangeSet {
  projectId: string
  projectPath: string
  activeTransactions: number
  pendingSaveJobs: number
  backgroundJobs: number
  lastSnapshotRevision: string | null
  journalLocation: string | null
  lastCheckpoint: string | null
  lastSuccessfulSave: string | null
  missingMedia: string[]
  unsavedChanges: boolean
  recoveryStatus: 'saved' | 'dirty' | 'pending' | 'failed'
}
