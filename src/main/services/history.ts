import { stat, unlink, mkdir } from 'node:fs/promises'
import { join, dirname, basename } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { z } from 'zod'
import { active, contentLength, type Project } from '../../shared/project'
import type { Recent, Backup } from '../../shared/files'
import {
  atomic,
  bounded,
  decode,
  encode,
  rebase,
  exists,
  keyOf,
  locateMedia,
  ProjectError,
  readIndex,
  safeDirectory,
  writeIndex
} from './files'

const item = z.object({
  name: z.string(),
  path: z
    .string()
    .endsWith('.barastudio', { error: 'extension' })
    .or(z.string().regex(/\.barastudio$/i)),
  opened: z.string(),
  modified: z.string(),
  resolution: z.string(),
  fps: z.number(),
  duration: z.number(),
  thumbnail: z.string().nullable(),
  lastOffline: z.number().int().min(0).optional(),
  pinned: z.boolean()
})
const backup = z.object({
  id: z.uuid(),
  source: z.string(),
  file: z.string(),
  date: z.string(),
  bytes: z.number()
})
const order = (a: Recent, b: Recent) =>
  Number(b.pinned) - Number(a.pinned) || b.opened.localeCompare(a.opened)
export function record(list: Recent[], path: string, p: Project, preview?: string, lastOffline?: number) {
  const { width, height, frameRate } = p.settings
  const old = list.find((r) => keyOf(r.path) === keyOf(path))
  const entry: Recent = {
    name: p.name,
    path,
    opened: new Date().toISOString(),
    modified: p.updatedAt,
    resolution: width + ' × ' + height,
    fps: frameRate.num / frameRate.den,
    duration: contentLength(active(p)),
    thumbnail: preview ?? (old?.modified === p.updatedAt ? old.thumbnail : null),
    lastOffline,
    pinned: old?.pinned ?? false
  }
  return [entry, ...list.filter((r) => r !== old)].sort(order).slice(0, 20)
}
export class History {
  recent: Recent[] = []
  backups: Backup[] = []
  constructor(readonly root: string) {}
  async load() {
    await mkdir(this.root, { recursive: true })
    this.recent = await readIndex(join(this.root, 'recent.json'), z.array(item).max(20), [])
    this.backups = await readIndex(join(this.root, 'backups.json'), z.array(backup), [])
  }
  async update(items: Recent[]) {
    this.recent = items.sort(order)
    await writeIndex(join(this.root, 'recent.json'), this.recent)
  }
  async status() {
    return Promise.all(
      this.recent.map(async (r) => {
        const missing = await Promise.race([
          stat(r.path).then(
            (i) => !i.isFile(),
            () => true
          ),
          new Promise<boolean>((s) => setTimeout(() => s(true), 650))
        ])
        return { ...r, missing }
      })
    )
  }
  list(file: string) {
    return this.backups.filter((b) => keyOf(b.source) === keyOf(file))
  }
  async backup(source: string, data: string) {
    decode(data)
    const group = this.list(source)
    const local = join(dirname(source), 'Backups')
    const destination = (await exists(local))
      ? local
      : join(this.root, 'Backups', createHash('sha256').update(keyOf(source)).digest('hex').slice(0, 24))
    await safeDirectory(destination)
    const id = randomUUID(),
      date = new Date().toISOString()
    const file = join(
      destination,
      basename(source).slice(0, 65) + '_' + date.replace(/[^0-9]/g, '') + '_' + id + '.barastudio.bak'
    )
    await atomic(file, data, decode, false)
    const retired = group.slice(4)
    const records = [
      { id, file, date, source, bytes: Buffer.byteLength(data) },
      ...this.backups.filter((b) => !retired.includes(b))
    ]
    await writeIndex(join(this.root, 'backups.json'), records)
    this.backups = records
    for (const b of retired) {
      if (b.file.endsWith('_' + b.id + '.barastudio.bak') && keyOf(dirname(b.file)) === keyOf(destination))
        await unlink(b.file).catch(() => {})
    }
  }
  async recover(id: string) {
    const b = this.backups.find((b) => b.id === id)
    if (!b || !b.file.endsWith('_' + id + '.barastudio.bak')) throw new ProjectError('missing')
    const p = decode(await bounded(b.file))
    const now = new Date().toISOString()
    return locateMedia({ ...p, id: randomUUID(), createdAt: now, updatedAt: now }, b.source)
  }
}
export class ProjectFiles {
  private tail = Promise.resolve()
  constructor(readonly history: History) {}
  save(path: string, project: Project, replace: boolean, expected?: string) {
    const task = this.tail.then(async () => {
      const snapshot = rebase(project, path)
      const data = encode(snapshot)
      await atomic(path, data, decode, replace, async () => {
        if (!(await exists(path))) {
          if (expected) throw new ProjectError('missing')
          return
        }
        const previous = await bounded(path)
        if (expected && createHash('sha256').update(previous).digest('hex') !== expected)
          throw new ProjectError('saveFailed')
        decode(previous)
        try {
          await this.history.backup(path, previous)
        } catch {
          throw new ProjectError('backupError')
        }
        return previous
      })
      if ((await bounded(path)) !== data) throw new ProjectError('saveFailed')
      return snapshot
    })
    this.tail = task.then(
      () => {},
      () => {}
    )
    return task
  }
}
