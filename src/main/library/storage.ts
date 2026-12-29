import { mkdir, readFile, writeFile, rename, unlink, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import {
  empty,
  annotation,
  preferences,
  collection,
  folderOptions,
  type Catalog,
  type Analysis
} from '../../shared/library/model'
import { mediaSchema } from '../../shared/project'
import { safeDirectory, writeIndex } from '../services/files'
export class Storage {
  readonly cache: string
  readonly file: string
  constructor(readonly root: string) {
    this.cache = join(root, 'Analysis')
    this.file = join(root, 'library-v1.json')
  }
  async read(): Promise<Catalog> {
    await mkdir(this.root, { recursive: true })
    let db: Catalog
    try {
      db = JSON.parse(await readFile(this.file, 'utf8'))
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return structuredClone(empty)
      throw e
    }
    if (db.version !== 1 || db.items.length > 50000) throw Error('invalid')
    preferences.parse(db.prefs)
    for (const f of db.folders) folderOptions.parse(f.options)
    for (const c of db.collections) collection.parse(c)
    for (const a of db.items) {
      if (a.asset.type !== 'audio' || !/^[a-f0-9]{64}$/.test(a.hash)) throw Error('invalid')
      mediaSchema.parse(a.asset)
      annotation.parse(a.note)
    }
    return db
  }
  async write(db: Catalog) {
    const tmp = join(this.root, randomUUID() + '.tmp')
    if (db.items.length > 50000) throw Error('tooLarge')
    const data = JSON.stringify(db)
    try {
      await writeFile(tmp, data, { flag: 'wx', flush: true })
      await rename(tmp, this.file)
    } finally {
      await unlink(tmp).catch(() => {})
    }
  }
  path(hash: string) {
    if (!/^[a-f0-9]{64}$/.test(hash)) throw Error('invalid')
    return join(this.cache, hash + '-v1.json')
  }
  async put(hash: string, v: Analysis) {
    await writeIndex(this.path(hash), v)
  }
  async get(hash: string): Promise<Analysis | undefined> {
    try {
      const v = JSON.parse(await readFile(this.path(hash), 'utf8'))
      if (v.version === 1 && v.wave?.length === 1024) return v
    } catch {
      return
    }
  }
  async trim(limit: number) {
    await safeDirectory(this.cache)
    const entries = []
    for (const f of await readdir(this.cache, { withFileTypes: true })) {
      if (!f.isFile() || !/^[a-f0-9]{64}-v1\.json$/.test(f.name)) continue
      const file = join(this.cache, f.name),
        s = await stat(file)
      entries.push({ file, size: s.size, time: s.mtimeMs })
    }
    let size = 0
    for (const e of entries.sort((a, b) => b.time - a.time)) {
      if (size + e.size > limit * 1048576) await unlink(e.file)
      else size += e.size
    }
    return size
  }
}
