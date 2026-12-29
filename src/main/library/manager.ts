import { watch, type FSWatcher } from 'node:fs'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { join, basename, extname } from 'node:path'
import { createHash } from 'node:crypto'
import { discover } from '../media/folders'
import { localFile } from '../media/analysis'
import { keyOf } from '../services/files'
import {
  type Item,
  type Options,
  type Catalog,
  type Recipe,
  initial,
  summary,
  seconds
} from '../../shared/library/model'
import type { Progress, Response } from '../../shared/library/ipc'
import { generatedNote } from '../../shared/library/generator'
import { generatedNames } from '../../shared/library/labels'
import { thumbnail } from './audition'
import { createSound } from './generate'
import { type Tools, inspect, analyze, safe } from './assets'
import { Storage } from './storage'
export class Manager {
  storage: Storage
  db?: Catalog
  private load?: Promise<Catalog>
  private watchers = new Map<string, FSWatcher>()
  private wait = new Map<string, ReturnType<typeof setTimeout>>()
  private disposed = false
  private busy = false
  cache = 0
  progress: Progress = { done: 0, total: 0, label: '' }
  controller = new AbortController()
  constructor(
    root: string,
    readonly tools: () => Tools,
    readonly notify: (p: Progress | null) => void
  ) {
    this.storage = new Storage(root)
  }
  async open() {
    if (!this.load)
      this.load = this.storage.read().then(async (db) => {
        this.db = db
        this.cache = await this.storage.trim(db.prefs.limit)
        this.watchFolders()
        return db
      })
    await this.load
    return this.db!
  }
  private watchFolders() {
    for (const watcher of this.watchers.values()) watcher.close()
    this.watchers.clear()
    if (this.disposed) return
    for (const f of this.db!.folders)
      if (f.options.watch) {
        const schedule = () => {
          clearTimeout(this.wait.get(f.id))
          this.wait.set(
            f.id,
            setTimeout(async () => {
              if (this.disposed) return
              if (this.busy) {
                schedule()
                return
              }
              try {
                await this.change(async (db, signal) => {
                  const cur = db.folders.find((v) => v.id === f.id)
                  if (!cur || !cur.options.watch) return {}
                  return this.scan(db, [cur.path], cur.options, signal, cur.id)
                })
                this.notify(null)
              } catch {
                this.notify({ label: 'watchError', done: 0, total: 0 })
              }
            }, 1250)
          )
        }
        try {
          const w = watch(f.path, { recursive: f.options.recursive, persistent: false }, schedule)
          w.on('error', () => {
            w.close()
            this.notify({ label: 'watchError', done: 0, total: 0 })
          })
          this.watchers.set(f.id, w)
        } catch {
          this.notify({ label: 'watchError', done: 0, total: 0 })
        }
      }
  }
  close() {
    this.disposed = true
    this.cancel()
    for (const v of this.wait.values()) clearTimeout(v)
    for (const w of this.watchers.values()) w.close()
  }
  tick(done: number, total: number, label: string) {
    this.progress = { done, total, label }
    this.notify(this.progress)
  }
  cancel() {
    this.controller.abort()
  }
  async change(fn: (db: Catalog, signal: AbortSignal) => Promise<Response>): Promise<Response> {
    if (this.busy) throw Error('busy')
    this.busy = true
    this.controller = new AbortController()
    const signal = this.controller.signal
    try {
      const prev = await this.open()
      const db = {
        ...prev,
        items: prev.items.slice(),
        folders: prev.folders.slice(),
        collections: prev.collections.slice()
      }
      const out = await fn(db, signal)
      signal.throwIfAborted()
      if (out.cancelled || out.error) return out
      this.cache = await this.storage.trim(db.prefs.limit)
      await this.storage.write(db)
      this.db = db
      if (JSON.stringify(prev.folders) !== JSON.stringify(db.folders)) this.watchFolders()
      return { ...out, catalog: db, cache: this.cache }
    } finally {
      this.busy = false
    }
  }
  async scan(db: Catalog, paths: string[], o: Options, signal: AbortSignal, folder?: string) {
    const entries = (await discover(paths, signal, (n) => this.tick(n, 0, 'scan'), o.recursive)).filter(
      (v) => v.type === 'audio' && o.extensions.includes(extname(v.path).slice(1).toLowerCase())
    )
    signal.throwIfAborted()
    const map = new Map(db.items.map((a, i) => [keyOf(a.asset.absolutePath), i])),
      byHash = new Map(db.items.map((v, i) => [v.hash, i])),
      seen = new Set<string>()
    let duplicates = 0,
      added = 0
    const issues: string[] = [],
      selected: string[] = []
    for (let j = 0; j < entries.length; j++) {
      const e = entries[j],
        key = keyOf(e.path),
        n = map.get(key),
        prev = n === undefined ? undefined : db.items[n]
      signal.throwIfAborted()
      if (!(j % 10) || entries.length <= 50) this.tick(j, entries.length, 'scan')
      try {
        if (prev) {
          const s = await stat(e.path)
          if (
            (folder || o.duplicates !== 'separate') &&
            s.size === prev.asset.bytes &&
            s.mtime.toISOString() === prev.asset.modifiedAt
          ) {
            seen.add(prev.id)
            const row = { ...prev, offline: false, folder: prev.folder ?? folder }
            db.items[n!] = row
            if ((o.wave || o.bpm) && !prev.summary) {
              try {
                db.items[n!] = await this.analysis(row, signal)
              } catch {
                signal.throwIfAborted()
                issues.push(e.name + ' · analysis')
              }
            }
            selected.push(prev.id)
            duplicates++
            continue
          }
        }
        let a = await inspect(e.path, o, signal, this.tools().fp, folder)
        if (prev && folder && prev.folder === folder) {
          const changed = a.hash !== prev.hash
          a = {
            ...a,
            id: prev.id,
            uses: prev.uses,
            last: prev.last,
            note: prev.note,
            asset: { ...a.asset, id: prev.asset.id }
          }
          if (!changed) {
            a.summary = prev.summary
            a.thumbnail = prev.thumbnail
          }
          if (changed) {
            if (byHash.get(prev.hash) === n) byHash.delete(prev.hash)
            a.note = { ...a.note, rights: { ...a.note.rights, status: 'Needs Review' } }
            issues.push(e.name + ' · changed')
          }
        } else {
          const duplicate = byHash.get(a.hash)
          if (duplicate !== undefined && o.duplicates !== 'separate') {
            duplicates++
            const v = db.items[duplicate]
            if (o.duplicates === 'merge') db.items[duplicate] = { ...v, meta: mergeFields(v.meta, a.meta) }
            selected.push(v.id)
            seen.add(v.id)
            continue
          }
        }
        if (o.wave || o.bpm) {
          try {
            a = await this.analysis(a, signal)
          } catch {
            signal.throwIfAborted()
            issues.push(e.name + ' · analysis')
          }
        }
        const index = map.get(key)
        const target = index !== undefined && db.items[index].id === a.id ? index : db.items.length
        if (target === db.items.length) added++
        db.items[target] = a
        map.set(key, target)
        byHash.set(a.hash, target)
        seen.add(a.id)
        selected.push(a.id)
      } catch {
        signal.throwIfAborted()
        issues.push(e.name)
      }
    }
    if (folder)
      db.items = db.items.map((v) => (v.folder === folder && !seen.has(v.id) ? { ...v, offline: true } : v))
    this.tick(entries.length, entries.length, 'scan')
    return { duplicates, added, selected, issues }
  }
  async analysis(a: Item, signal: AbortSignal, start = 0, force = false) {
    if (!force) {
      const v = await this.storage.get(a.hash)
      if (v && v.start === start) return { ...a, summary: summary(v) }
    }
    const row = { ...a },
      result = await analyze(row, this.tools(), signal, start)
    await this.storage.put(a.hash, result)
    row.summary = summary(result)
    return row
  }
  async generate(db: Catalog, recipes: Recipe[], signal: AbortSignal) {
    const root = join(this.storage.root, 'Generated')
    await mkdir(root, { recursive: true })
    const selected: string[] = []
    let added = 0
    for (const [i, r] of recipes.entries()) {
      signal.throwIfAborted()
      const key = createHash('sha256').update(JSON.stringify(r)).digest('hex')
      const dir = join(root, key),
        file = join(dir, generatedNames[r.index] + '.wav')
      this.tick(i, recipes.length, 'generate')
      const found = db.items.find((x) => keyOf(x.asset.absolutePath) === keyOf(file))
      if (found && !found.offline) {
        try {
          await safe(found)
          selected.push(found.id)
          continue
        } catch {
          /* restore missing generated file */
        }
      }
      await mkdir(dir, { recursive: true })
      await localFile(dir)
      const bytes = await createSound(
        r,
        signal,
        recipes.length === 1 ? (f) => this.tick(f, 1, 'generate') : undefined
      )
      try {
        await writeFile(file, bytes, { flag: 'wx' })
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
      }
      const a = await inspect(file, { ...initial, metadata: false }, signal, '')
      if (a.hash !== createHash('sha256').update(bytes).digest('hex')) throw Error('changedSource')
      a.note = generatedNote(r)
      a.recipe = r
      a.thumbnail = thumbnail(new Int16Array(bytes.buffer, bytes.byteOffset + 44, (bytes.length - 44) / 2))
      a.provider = 'Generated'
      if (found) {
        a.id = found.id
        a.note = found.note
        db.items[db.items.indexOf(found)] = a
      } else {
        db.items.push(a)
        added++
      }
      selected.push(a.id)
    }
    return { added, selected }
  }
}
export function mergeFields<T extends object>(a: T, b: T) {
  const out = { ...a }
  for (const k of Object.keys(a) as (keyof T)[]) if (!a[k] && b[k]) out[k] = b[k]
  return out
}
export function merge(db: Catalog, from: Item, into: Item) {
  if (from.id === into.id || from.hash !== into.hash) throw Error('duplicate')
  const n = { ...into.note }
  for (const k of ['tags', 'genre', 'instruments', 'scene', 'mood'] as const)
    n[k] = [...new Set([...n[k], ...from.note[k]])].slice(0, 128)
  n.favorite ||= from.note.favorite
  n.rating = Math.max(n.rating, from.note.rating)
  n.title ||= from.note.title
  n.description ||= from.note.description
  if (JSON.stringify(n.rights) !== JSON.stringify(from.note.rights)) throw Error('rightsConflict')
  db.items = db.items
    .filter((x) => x !== from)
    .map((x) =>
      x === into ? { ...x, note: n, meta: mergeFields(x.meta, from.meta), uses: x.uses + from.uses } : x
    )
  db.collections = db.collections.map((c) => ({
    ...c,
    ids: [...new Set(c.ids.map((id) => (id === from.id ? into.id : id)))]
  }))
}
export function collectionData(db: Catalog, ids: string[]) {
  const set = new Set(ids)
  return db.items
    .filter((x) => set.has(x.id))
    .map((v) => ({
      hash: v.hash,
      name: basename(v.asset.absolutePath),
      title: v.note.title,
      duration: seconds(v)
    }))
}
