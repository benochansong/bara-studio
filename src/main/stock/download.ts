import { join } from 'node:path'
import { constants } from 'node:fs'
import { open, link, unlink, readFile, copyFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import { run, restricted } from '../engine/runner'
import { probe } from '../engine/probe'
import { decode, header } from '../imageGen/pixels'
import { inside, space } from '../imageGen/storage'
import { content, type Transport } from './network'
import type { Remote, Progress } from '../../shared/stock/model'
import { segments } from '../../shared/stock/search'

export class Transfer {
  controller = new AbortController()
  paused = false
  received = 0
  resume = false
  private network?: AbortController
  constructor(
    readonly id: string,
    private emit: (p: Progress) => void,
    private guard: () => void
  ) {}
  get signal() {
    return this.controller.signal
  }
  control(op: 'pause' | 'resume' | 'cancel') {
    if (op === 'cancel') this.controller.abort()
    else {
      this.paused = op === 'pause'
      if (this.paused && this.resume) this.network?.abort()
    }
  }
  progress(phase: Progress['phase'], bytes?: number, speed?: number) {
    this.signal.throwIfAborted()
    this.guard()
    this.emit({ id: this.id, phase, received: this.received, bytes, speed, resume: this.resume })
  }
  async wait() {
    if (this.paused) this.progress('Paused')
    while (this.paused) {
      await sleep(150, undefined, { signal: this.signal })
      this.guard()
    }
    this.signal.throwIfAborted()
  }
  async file(
    root: string,
    provider: Remote,
    url: string,
    video: boolean,
    ff: string,
    probeBin: string,
    transport?: Transport
  ) {
    if (provider === 'Unsplash') throw Error('restricted')
    const dir = await inside(root, ['Media', 'Stock', video ? 'Videos' : 'Photos', provider])
    const id = randomUUID(),
      part = join(dir, id + '.part'),
      cap = video ? 4294967296 : 48000000
    const file = await open(part, 'wx')
    const digest = createHash('sha256')
    let total: number | undefined,
      etag = '',
      last = 0
    const start = Date.now()
    try {
      while (true) {
        await this.wait()
        const offset = this.received
        this.network = new AbortController()
        const signal = AbortSignal.any([this.signal, this.network.signal, AbortSignal.timeout(1800000)])
        try {
          const r = await content(
            provider,
            url,
            signal,
            offset ? 'bytes=' + offset + '-' : '',
            etag,
            transport
          )
          const count = Number(r.headers.get('content-length')) || undefined
          if (offset) {
            if (
              r.status !== 206 ||
              r.headers.get('content-range') !== 'bytes ' + offset + '-' + (total! - 1) + '/' + total ||
              r.headers.get('etag') !== etag
            )
              throw Error('range')
          } else {
            if (r.status !== 200) throw Error('response')
            total = count
            etag = r.headers.get('etag') ?? ''
            this.resume =
              !!count && !!etag && !etag.startsWith('W/') && r.headers.get('accept-ranges') === 'bytes'
          }
          if (total && total > cap) throw Error('size')
          await space(dir, count ?? 1048576)
          const reader = r.body!.getReader()
          while (true) {
            await this.wait()
            const { value, done } = await reader.read()
            if (done) break
            if (this.received + value.length > cap) throw Error('size')
            if (this.received >> 24 !== (this.received + value.length) >> 24) await space(dir, 16777216)
            let pos = 0
            while (pos < value.length) {
              const { bytesWritten } = await file.write(value, pos, value.length - pos)
              if (!bytesWritten) throw Error('disk')
              pos += bytesWritten
            }
            digest.update(value)
            this.received += value.length
            if (Date.now() - last > 120) {
              last = Date.now()
              this.progress('Downloading', total, (this.received * 1000) / (last - start + 1))
            }
          }
          if ((total && total !== this.received) || !this.received) throw Error('corrupt')
          break
        } catch (e) {
          if (!this.signal.aborted && this.network.signal.aborted && this.resume) continue
          this.network.abort()
          throw e
        }
      }
      await file.sync()
      await file.close()
      this.progress('Validating', total)
      const suffix = await validateFile(part, video, ff, probeBin, this.signal)
      this.progress('Importing', total)
      const target = join(dir, id + '.' + suffix)
      try {
        await link(part, target)
      } catch (e) {
        if (!['EPERM', 'ENOTSUP', 'EXDEV', 'EOPNOTSUPP'].includes((e as NodeJS.ErrnoException).code ?? ''))
          throw e
        await space(dir, this.received)
        await copyFile(part, target, constants.COPYFILE_EXCL)
      }
      return { file: target, hash: digest.digest('hex') }
    } finally {
      await file.close().catch(() => {})
      await unlink(part).catch(() => {})
    }
  }
}
export async function validateFile(
  file: string,
  video: boolean,
  ff: string,
  probeBin: string,
  signal: AbortSignal
) {
  if (!video) {
    const raw = await readFile(file)
    const { type } = header(raw)
    await decode(raw)
    return type === 'jpg' ? 'jpg' : type!
  }
  const handle = await open(file, 'r')
  try {
    const raw = Buffer.alloc(16)
    await handle.read(raw)
    if (raw.toString('ascii', 4, 8) !== 'ftyp') throw Error('corrupt')
  } finally {
    await handle.close()
  }
  if (!ff || !probeBin) throw Error('ffmpeg')
  const details = await probe(probeBin, file, signal),
    v = details.streams.find((t) => t.type === 'video' && !t.cover)
  if (
    !v?.width ||
    !v.height ||
    !details.duration ||
    !v.codec ||
    !details.format.includes('mp4') ||
    v.width * v.height > 34000000
  )
    throw Error('corrupt')
  await run(
    ff,
    [
      '-nostdin',
      '-v',
      'error',
      '-xerror',
      ...restricted,
      '-i',
      file,
      '-map',
      '0:v:0',
      '-map',
      '0:a?',
      '-f',
      'null',
      '-'
    ],
    { signal, timeout: 900000 }
  )
  return 'mp4'
}
export async function ranges(
  file: string,
  ff: string,
  duration: number,
  width: number,
  used: [number, number][],
  signal: AbortSignal
) {
  if (!ff) throw Error('ffmpeg')
  const suggestions = segments(duration, width, used)
  if (!suggestions.length) throw Error('short')
  const results = []
  for (const range of suggestions.slice(0, 4)) {
    const { out } = await run(
      ff,
      [
        '-nostdin',
        '-v',
        'error',
        ...restricted,
        '-ss',
        String(range.start),
        '-t',
        String(width),
        '-i',
        file,
        '-an',
        '-vf',
        'fps=' + String(6 / width) + ',scale=96:54,signalstats,metadata=print:file=-',
        '-frames:v',
        '6',
        '-f',
        'null',
        '-'
      ],
      { timeout: 45000, signal }
    )
    const read = (name: string) =>
      [...out.matchAll(new RegExp('signalstats[.]' + name + '=([0-9.]+)', 'g'))].map((x) => Number(x[1]))
    const y = read('YAVG'),
      diff = read('YDIF'),
      spread = read('YHIGH'),
      low = read('YLOW')
    if (!y.length) throw Error('corrupt')
    const dark = y.filter((v) => v < 25).length,
      change = Math.max(...diff, 0),
      detail = spread.reduce((n, v, i) => n + v - (low[i] ?? 0), 0) / y.length
    results.push({
      ...range,
      dark,
      change,
      detail,
      score: range.score - dark * 12 + (detail > 25 ? 8 : 0) - (change > 45 ? 15 : 0)
    })
  }
  return results.sort((a, b) => b.score - a.score)
}
