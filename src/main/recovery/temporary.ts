import { readdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { atomic, bounded, exists } from '../services/files'
import { regular, file, unpack } from './disk'
import { restore } from './vault'

// Only rescue files belonging to an interrupted session. Never promote arbitrary
// JSON or delete an unverified temporary file.
export async function rescue(root: string, interrupted: string[]) {
  if (!interrupted.length) return
  for (const name of await readdir(root)) {
    if (!/^\.bara-[a-f0-9-]{36}\.tmp$/.test(name)) continue
    const path = join(root, name)
    try {
      await regular(path)
      const data = await bounded(path)
      const { meta } = unpack(data)
      if (!interrupted.includes(meta.instance)) continue
      const target = file(root, meta.id)
      if (!(await exists(target))) await atomic(target, data, unpack, false)
      await regular(target)
      if ((await bounded(target)) !== data) continue
      await restore(root, meta.id)
      await unlink(path)
    } catch {
      /* Keep unverified data separate for diagnostics. */
    }
  }
}
