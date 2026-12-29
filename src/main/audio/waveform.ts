import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { mkdir, open, stat, rename, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { Fault, restricted } from '../engine/runner'
import { decode } from '../time/audio'
import {
  bins,
  combine,
  levels,
  measure,
  stride,
  detectSilence,
  type Detection
} from '../../shared/audio/wave'
import type { Loudness } from '../../shared/audio/ipc'
import type { BufferPool } from './mix'

export type Input = { ff: string; path: string; hz: number; stream: number; mono: boolean; key: string }
export async function fingerprint(path: string) {
  const f = await open(path, 'r')
  try {
    const info = await f.stat(),
      hash = createHash('sha256').update(JSON.stringify([info.size, info.mtimeMs, info.ctimeMs]))
    const buf = Buffer.alloc(32768)
    for (const at of new Set([
      0,
      Math.max(0, Math.floor(info.size / 2) - 16384),
      Math.max(0, info.size - buf.length)
    ])) {
      const { bytesRead } = await f.read(buf, 0, buf.length, at)
      hash.update(buf.subarray(0, bytesRead))
    }
    return hash.digest('hex')
  } finally {
    await f.close()
  }
}
const nested = levels.filter((x) => x >= 256)
function offsets(count: number) {
  let bytes = 16
  const table = nested.map((size) => {
    const pos = bytes,
      n = Math.ceil(count / size)
    bytes += n * stride * 4
    return { size, pos, n }
  })
  return { table, bytes }
}
const maxSamples = 256 * 4_000_000
async function header(file: string) {
  const h = await open(file, 'r')
  try {
    const buf = Buffer.alloc(16)
    await h.read(buf, 0, 16, 0)
    const count = buf.readDoubleLE(8),
      index = offsets(count)
    if (
      buf.toString('ascii', 0, 8) !== 'BARA0002' ||
      !Number.isSafeInteger(count) ||
      count <= 0 ||
      count > maxSamples ||
      (await h.stat()).size !== index.bytes
    )
      throw new Fault('invalid')
    return { ...index, count }
  } finally {
    await h.close()
  }
}
async function analyse(
  a: Input,
  signal: AbortSignal,
  onData: (data: Float32Array) => void,
  range?: { start: number; end: number; loud: boolean }
) {
  signal.throwIfAborted()
  const loud = range?.loud,
    info: Loudness = { integrated: null, truePeak: null, short: null, momentary: null }
  const proc = spawn(
    a.ff,
    [
      '-hide_banner',
      '-nostdin',
      '-v',
      loud ? 'info' : 'error',
      '-xerror',
      ...restricted,
      '-threads',
      '2',
      ...(range ? ['-ss', String(range.start)] : []),
      '-i',
      a.path,
      '-map',
      '0:' + a.stream,
      '-vn',
      ...(range ? ['-t', String(range.end - range.start)] : []),
      ...(loud ? ['-af', 'ebur128=peak=true'] : []),
      '-ar',
      String(a.hz),
      '-ac',
      '2',
      '-f',
      'f32le',
      'pipe:1'
    ],
    { windowsHide: true, signal, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  let issue = '',
    pending = ''
  const exit = new Promise((resolve) => proc.once('close', resolve))
  proc.on('error', (e) => {
    issue = e.message
  })
  proc.stderr.on('data', (chunk) => {
    issue = (issue + chunk).slice(-3500)
    if (!loud) return
    const lines = (pending + chunk).split('\n')
    pending = lines.pop()!.slice(-1024)
    for (const line of lines) {
      const m = line.match(/\bM:\s*(-?[.\d]+)\s+S:\s*(-?[.\d]+)/)
      if (m) {
        if (+m[1] > -120) info.momentary = +m[1]
        if (+m[2] > -120) info.short = +m[2]
      }
    }
  })
  const buf = Buffer.alloc(8192 * 8)
  let n = 0,
    total = 0
  const flush = () => {
    if (!n) return
    const pcm = new Float32Array(buf.buffer, 0, n / 4)
    if (a.mono) for (let i = 0; i < pcm.length; i++) pcm[i] *= Math.SQRT2
    total += n / 8
    if (total > maxSamples) throw new Fault('tooLarge')
    onData(bins(pcm, 256))
    n = 0
  }
  try {
    for await (const data of proc.stdout) {
      signal.throwIfAborted()
      let i = 0
      while (i < data.length) {
        const written = data.copy(buf, n, i)
        i += written
        n += written
        if (n === buf.length) flush()
      }
    }
    signal.throwIfAborted()
    if ((await exit) !== 0 || n % 8 || total + n === 0) throw new Fault('processing', issue)
    flush()
    if (loud) {
      const value = issue.match(/I:\s*(-?[.\d]+) LUFS/),
        tp = issue.match(/Peak:\s*(-?[.\d]+) dBFS/)
      if (value && +value[1] > -70) info.integrated = +value[1]
      if (tp) info.truePeak = +tp[1]
    }
    return { info, total }
  } finally {
    if (proc.exitCode === null) proc.kill()
  }
}
async function gather(a: Input, signal: AbortSignal, range?: { start: number; end: number; loud: boolean }) {
  const pages: Float32Array[] = []
  let size = 0
  const result = await analyse(
    a,
    signal,
    (b) => {
      pages.push(b)
      size += b.length
    },
    range
  )
  const data = new Float32Array(size)
  let at = 0
  for (const p of pages) {
    data.set(p, at)
    at += p.length
  }
  return { ...result, data }
}
export async function analyzeSelection(
  a: Input,
  signal: AbortSignal,
  r: { start: number; end: number; loud: boolean; settings: Detection }
) {
  if (r.start >= r.end) throw new Fault('range')
  const { info, data } = await gather(a, signal, r)
  return { loud: info, peak: measure(data), silences: detectSilence(data, a.hz, r.settings) }
}

export class WaveformCache {
  private jobs = new Map<
    string,
    {
      abort: AbortController
      owners: Set<AbortSignal>
      done: Promise<ReturnType<typeof offsets> & { count: number }>
    }
  >()
  constructor(
    private root: string,
    private pool: BufferPool
  ) {}
  private file(a: Input) {
    return join(
      this.root,
      createHash('sha256')
        .update(JSON.stringify(['pcm-2', a.key, a.hz, a.stream, a.mono]))
        .digest('hex') + '.peak'
    )
  }
  async clear(a: Input) {
    const file = this.file(a),
      job = this.jobs.get(file)
    job?.abort.abort()
    await job?.done.catch(() => {})
    await unlink(file).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
  }
  private async build(a: Input, file: string, signal: AbortSignal) {
    const { total, data } = await gather(a, signal)
    signal.throwIfAborted()
    await mkdir(this.root, { recursive: true })
    const temp = file + '.' + randomUUID() + '.tmp'
    try {
      const f = await open(temp, 'wx')
      try {
        const prefix = Buffer.alloc(16)
        prefix.write('BARA0002')
        prefix.writeDoubleLE(total, 8)
        await f.writeFile(prefix)
        let b: Float32Array = data
        for (const size of nested) {
          signal.throwIfAborted()
          if (size !== 256) b = combine(b)
          await f.writeFile(Buffer.from(b.buffer, b.byteOffset, b.byteLength))
        }
      } finally {
        await f.close()
      }
      signal.throwIfAborted()
      await rename(temp, file)
      return { ...offsets(total), count: total }
    } finally {
      await unlink(temp).catch(() => {})
    }
  }
  private async ready(a: Input, signal: AbortSignal) {
    const file = this.file(a)
    const old = await header(file).catch(() => null)
    if (old) return { ...old, hit: true }
    signal.throwIfAborted()
    let job = this.jobs.get(file)
    if (!job || job.abort.signal.aborted) {
      const abort = new AbortController()
      const done = this.build(a, file, abort.signal).finally(() => {
        if (this.jobs.get(file)?.abort === abort) this.jobs.delete(file)
      })
      job = { abort, owners: new Set(), done }
      this.jobs.set(file, job)
    }
    job.owners.add(signal)
    const release = () => {
      job.owners.delete(signal)
      if (!job.owners.size) job.abort.abort()
    }
    signal.addEventListener('abort', release, { once: true })
    try {
      const res = await job.done
      signal.throwIfAborted()
      return { ...res, hit: false }
    } finally {
      signal.removeEventListener('abort', release)
      release()
    }
  }
  async info(a: Input, signal: AbortSignal, action: string) {
    const start = performance.now()
    if (action === 'rebuild' || action === 'clear') await this.clear(a)
    const meta =
      action === 'info' || action === 'clear'
        ? { bytes: (await stat(this.file(a)).catch(() => null))?.size ?? 0, hit: false }
        : await this.ready(a, signal)
    return {
      bytes: meta.bytes,
      hit: meta.hit,
      seconds: (performance.now() - start) / 1000,
      memory: this.pool.bytes,
      hits: this.pool.hits
    }
  }
  async tile(a: Input, signal: AbortSignal, start: number, size: number, count: number) {
    if (!levels.includes(size)) throw new Fault('range')
    const file = this.file(a),
      first = Math.floor(start / size)
    if (size < 256) {
      const length = count * size
      if (length > 2_097_152) throw new Fault('tooLarge')
      const key = JSON.stringify([a.key, a.stream, first, size, count])
      return this.pool.get(
        key,
        async () => {
          const pcm = await decode({ ...a, signal }, first * size, length)
          if (a.mono) for (let i = 0; i < pcm.length; i++) pcm[i] *= Math.SQRT2
          return bins(pcm, size)
        },
        signal
      )
    }
    const index = await this.ready(a, signal),
      entry = index.table.find((x) => x.size === size)!
    const data = new Float32Array(count * stride),
      n = Math.min(count, entry.n - first)
    if (n <= 0) return data
    const f = await open(file, 'r')
    try {
      const bytes = n * stride * 4
      const { bytesRead } = await f.read(Buffer.from(data.buffer), 0, bytes, entry.pos + first * stride * 4)
      if (bytesRead !== bytes) throw new Fault('invalid')
      return data
    } finally {
      await f.close()
    }
  }
}
