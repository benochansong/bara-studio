import { join } from 'node:path'
import { unlink, readdir, stat } from 'node:fs/promises'
import { z } from 'zod'
import { writeIndex, readIndex, bounded } from '../services/files'
import { result, type CacheEntry, type Result } from '../../shared/ai/ipc'
import { settings, preferences, type Settings } from '../../shared/ai/config'
import type { AIRequest } from '../../shared/ai/tasks'
import { guard } from './security'
const entry = z.strictObject({ project: z.string().max(256), text: z.string().max(512000) })
const max = 3900000
export class Journal {
  private serial = Promise.resolve()
  private sessions = new Map<string, z.infer<typeof entry>>()
  data: z.infer<typeof preferences> = { settings: settings.parse({}), templates: [], conversations: [] }
  history: Result[] = []
  constructor(private root: string) {}
  private path(s: string) {
    return join(this.root, s + '.json')
  }
  async load() {
    this.data = await readIndex(this.path('preferences'), preferences, this.data)
    this.history = await readIndex(this.path('history'), z.array(result), [])
  }
  private write(fn: () => Promise<void>) {
    const p = this.serial.then(fn)
    this.serial = p.catch(() => {})
    return p
  }
  change(fn: (p: typeof this.data) => typeof this.data) {
    return this.write(async () => {
      const p = preferences.parse(fn(this.data))
      guard(p, max)
      await writeIndex(this.path('preferences'), p)
      this.data = p
    })
  }
  record(o: Result, r?: AIRequest) {
    return this.write(async () => {
      const c = this.data.settings
      if (!c.history) return
      const item = result.parse({
        ...o,
        text: c.responses ? o.text : undefined,
        input: c.prompts ? r : undefined
      })
      guard(item, max)
      const list = [item, ...this.history].slice(0, 500)
      let size = 2
      const stop = list.findIndex((x) => (size += Buffer.byteLength(JSON.stringify(x)) + 1) > max)
      if (stop >= 0) list.splice(stop)
      await writeIndex(this.path('history'), list)
      this.history = list
    })
  }
  delete(id: string) {
    return this.write(async () => {
      const list = this.history.filter((v) => id !== 'all' && v.id !== id)
      await writeIndex(this.path('history'), list)
      this.history = list
    })
  }
  private cachePath(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw Error('invalid')
    return this.path('cache/' + id)
  }
  async cached(id: string, session: boolean) {
    if (session) return this.sessions.get(id)?.text
    return (await readIndex(this.cachePath(id), entry.optional(), undefined))?.text
  }
  async list() {
    const all: CacheEntry[] = []
    const files = await readdir(join(this.root, 'cache')).catch(() => [] as string[])
    for (const f of files) {
      if (!/^[a-f0-9]{64}\.json$/.test(f)) continue
      const id = f.slice(0, -5),
        file = this.cachePath(id)
      try {
        const { size, mtimeMs } = await stat(file)
        const header = (await bounded(file, 1000000)).slice(0, 2000)
        const project = JSON.parse(header.slice(0, header.indexOf(',"text":')) + '}').project
        all.push({ id, project, size, time: mtimeMs })
      } catch {
        continue
      }
    }
    return all.sort((a, b) => b.time - a.time)
  }
  private async prune(c: Settings, remove?: string) {
    let size = 0,
      i = 0
    for (const v of await this.list()) {
      if (
        remove === 'all' ||
        remove === v.id ||
        (remove === 'old' && v.time < Date.now() - 2592000000) ||
        ++i > 128 ||
        (size += v.size) > c.cacheMB * 1048576
      )
        await unlink(this.cachePath(v.id))
    }
  }
  clear(remove?: string) {
    return this.write(async () => {
      if (remove) this.sessions.clear()
      await this.prune(this.data.settings, remove)
    })
  }
  cache(id: string, r: AIRequest, text: string) {
    return this.write(async () => {
      if (!this.data.settings.cache) return
      const value = { project: r.projectId, text }
      guard(value)
      if (r.policy === 'session') {
        this.sessions.set(id, value)
        if (this.sessions.size > 12) this.sessions.delete(this.sessions.keys().next().value!)
      } else {
        await writeIndex(this.cachePath(id), value)
        await this.prune(this.data.settings)
      }
    })
  }
}
