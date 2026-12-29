import { spawn } from 'node:child_process'
import { stat } from 'node:fs/promises'
import { restricted } from '../engine/runner'
import { query, type Chunk, type Reply } from '../../shared/rhythm/ipc'
export function sample(exe: string, path: string, q: Chunk, signal: AbortSignal) {
  const audio = q.kind === 'audio'
  const args = [
    '-v',
    'error',
    '-nostdin',
    '-threads',
    '2',
    '-filter_threads',
    '1',
    ...restricted,
    ...(q.start ? ['-ss', String(q.start)] : []),
    '-i',
    path,
    '-map',
    q.stream >= 0 ? '0:' + q.stream : audio ? '0:a:0' : '0:v:0',
    '-t',
    String(q.seconds),
    ...(audio
      ? ['-vn', '-ac', '1', '-ar', '8000', '-f', 'f32le']
      : [
          '-an',
          '-vf',
          (q.kind === 'image' ? '' : 'fps=' + q.hz + ',') + 'scale=48:27:flags=area',
          '-pix_fmt',
          'rgb24',
          '-f',
          'rawvideo'
        ]),
    'pipe:1'
  ]
  signal.throwIfAborted()
  return new Promise<Uint8Array>((resolve, reject) => {
    const child = spawn(exe, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] })
    const abort = () => {
      child.kill()
    }
    signal.addEventListener('abort', abort, { once: true })
    const timeout = setTimeout(abort, 90000)
    const blocks: Buffer[] = []
    let n = 0,
      failed = false
    child.stdout.on('data', (b: Buffer) => {
      n += b.length
      if (n > 6 * 1024 * 1024) {
        failed = true
        abort()
      } else blocks.push(b)
    })
    child.on('error', () => {
      failed = true
    })
    child.once('close', (code) => {
      clearTimeout(timeout)
      signal.removeEventListener('abort', abort)
      if (code || !n || failed || signal.aborted) reject(Error(signal.aborted ? 'Cancelled' : 'Decode'))
      else resolve(new Uint8Array(Buffer.concat(blocks)))
    })
  })
}
export class RhythmService {
  private cache = new Map<string, Uint8Array>()
  private size = 0
  private jobs = new Map<string, AbortController>()
  constructor(private source: (id: string) => Promise<{ path: string; revision: string }>) {}
  close() {
    for (const job of this.jobs.values()) job.abort()
    this.cache.clear()
    this.size = 0
  }
  async handle(raw: unknown, binary?: string | (() => Promise<string | undefined>)): Promise<Reply> {
    const parsed = query.safeParse(raw)
    if (!parsed.success) return { error: 'Invalid' }
    const q = parsed.data
    if (q.op === 'stop') {
      this.jobs.get(q.token)?.abort()
      return {}
    }
    if (this.jobs.size >= 2 || this.jobs.has(q.token)) return { error: 'Busy' }
    const ctl = new AbortController()
    this.jobs.set(q.token, ctl)
    try {
      const exe =
        typeof binary === 'function'
          ? await Promise.race([
              binary(),
              new Promise<never>((_, reject) =>
                ctl.signal.addEventListener('abort', () => reject(Error('Cancelled')), { once: true })
              )
            ])
          : binary
      ctl.signal.throwIfAborted()
      if (!exe) return { error: 'Invalid' }
      const src = await this.source(q.id),
        meta = await stat(src.path)
      const revision = [src.revision, meta.size, meta.mtimeMs].join('/')
      const key = JSON.stringify({ ...q, token: undefined, revision, v: 1 })
      ctl.signal.throwIfAborted()
      const value = this.cache.get(key)
      if (value) {
        this.cache.delete(key)
        this.cache.set(key, value)
        return { data: value, hit: true, revision }
      }
      const data = await sample(exe, src.path, q, ctl.signal)
      this.cache.set(key, data)
      this.size += data.length
      while (this.size > 48 * 1024 * 1024 || this.cache.size > 512) {
        const k = this.cache.keys().next().value!
        this.size -= this.cache.get(k)!.length
        this.cache.delete(k)
      }
      return { data, hit: false, revision }
    } catch {
      return { error: ctl.signal.aborted ? 'Cancelled' : 'Decode' }
    } finally {
      this.jobs.delete(q.token)
    }
  }
}
