import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { type ChangeSet } from '../../shared/large/recovery'
import { bounded, keyOf, atomic, safeDirectory } from '../services/files'
const hash = (data: string) => createHash('sha256').update(data).digest('hex')
export async function checkpoint(root: string, file: string, id: string, saved: string, delta: ChangeSet) {
  const dir = join(root, 'Checkpoints')
  await safeDirectory(dir)
  const path = join(dir, hash(keyOf(file)) + '.json')
  const record = { projectId: id, saved, sha256: hash(await bounded(file)), delta }
  const value = JSON.stringify(record)
  await atomic(
    path,
    value,
    (text) => {
      if (JSON.parse(text).sha256 !== record.sha256) throw Error('verify')
    },
    true
  )
  return path
}
