import { watch, type FSWatcher } from 'node:fs'
import { stat } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { keyOf } from '../services/files'
export class SourceWatch {
  private folders = new Map<string, FSWatcher>()
  private pending = new Map<string, NodeJS.Timeout>()
  private stamps = new Map<string, string>()
  private paths = new Map<string, string>()
  private timer?: NodeJS.Timeout
  private busy = false
  private expected: Record<string, string> = {}
  constructor(private notify: (handle: string) => void) {}
  private schedule(id: string) {
    clearTimeout(this.pending.get(id))
    this.pending.set(
      id,
      setTimeout(() => {
        this.pending.delete(id)
        if (this.paths.has(id)) this.notify(id)
      }, 650)
    )
  }
  async poll() {
    if (this.busy) return
    this.busy = true
    try {
      for (const [id, path] of this.paths) {
        const file = await stat(path).catch(() => null)
        const next = file ? [file.ino, file.mtimeMs, file.size].join('/') : '-'
        if (this.paths.get(id) !== path) continue
        if (
          this.stamps.has(id)
            ? next !== this.stamps.get(id)
            : this.expected[id] && file?.mtime.toISOString() !== this.expected[id]
        )
          this.schedule(id)
        this.stamps.set(id, next)
      }
    } finally {
      this.busy = false
    }
  }
  sync(paths: Map<string, string>, stamps: Record<string, string> = {}) {
    this.expected = stamps
    for (const [id, t] of this.pending)
      if (!paths.has(id)) {
        clearTimeout(t)
        this.pending.delete(id)
      }
    const groups = new Map<string, string[]>()
    this.paths = paths
    for (const [key, path] of paths) {
      const dir = dirname(path)
      if (!groups.has(dir)) groups.set(dir, [])
      groups.get(dir)!.push(key)
    }
    for (const id of this.stamps.keys()) if (!paths.has(id)) this.stamps.delete(id)
    for (const w of this.folders.values()) w.close()
    this.folders.clear()
    for (const [dir, ids] of groups) {
      if (this.folders.size >= 128) break
      try {
        const w = watch(dir, { persistent: false, recursive: false }, (_, file) => {
          for (const id of ids) {
            const path = paths.get(id)!
            if (!file || keyOf(basename(path)) === keyOf(file)) this.schedule(id)
          }
        })
        w.on('error', () => {
          w.close()
          this.folders.delete(dir)
        })
        this.folders.set(dir, w)
      } catch {
        /* Periodic stat still covers the source. */
      }
    }
    clearInterval(this.timer)
    if (paths.size) {
      void this.poll()
      this.timer = setInterval(() => void this.poll(), 15000)
      this.timer.unref()
    }
  }
  get count() {
    return this.folders.size
  }
  close() {
    this.sync(new Map())
    for (const t of this.pending.values()) clearTimeout(t)
    this.pending.clear()
  }
}
