import { spawn } from 'node:child_process'
import type { TimelineClip as Clip } from '../../shared/project'
import { upper } from '../../shared/time/curves'
import { range, evaluate, sampleFrameAtTime } from '../../shared/time/mapping'
import { Interpolator, blend, type Pixels, type Result } from '../../shared/time/flow'
import { restricted, run, Fault, lines } from '../engine/runner'
import { basename, dirname, join } from 'node:path'
export const sibling = (ff: string) => join(dirname(ff), basename(ff).replace(/ffmpeg/i, 'ffprobe'))
const indexes = new Map<string, Float64Array>()
export async function presentation(
  fp: string,
  path: string,
  stream: number,
  revision: string,
  signal: AbortSignal
) {
  const key = JSON.stringify([path, stream, revision])
  const hit = indexes.get(key)
  if (hit) return hit
  const data: number[] = []
  let base = 0
  // Packet PTS can be out of order for B frames. Exclude discard/preroll packets.
  const consume = lines((line) => {
    const [kind, time, flags] = line.split('|')
    if (kind === 'stream') {
      const [n, d] = time.split('/').map(Number)
      base = n / d
    }
    if (kind !== 'packet') return
    if (flags?.includes('D')) return
    if (data.length >= 4000000) throw Error('index')
    if (time && Number.isFinite(+time)) data.push(+time)
  })
  await run(
    fp,
    [
      '-v',
      'error',
      ...restricted,
      '-select_streams',
      String(stream),
      '-show_packets',
      '-show_entries',
      'packet=pts,flags:stream=time_base',
      '-of',
      'compact=p=1:nk=1',
      path
    ],
    { signal, chunk: consume }
  )
  consume('\n')
  if (!data.length || !Number.isFinite(base) || base <= 0) throw new Fault('processing', 'Missing PTS')
  data.sort((a, b) => a - b)
  const pts = Float64Array.from(data, (x) => (x - data[0]) * base)
  let bytes = pts.byteLength
  for (const a of indexes.values()) bytes += a.byteLength
  while (bytes > 48 * 1024 * 1024 && indexes.size) {
    const k = indexes.keys().next().value!
    bytes -= indexes.get(k)!.byteLength
    indexes.delete(k)
  }
  indexes.set(key, pts)
  return pts
}
type Options = {
  ff: string
  fp?: string
  path: string
  stream: number
  revision: string
  signal: AbortSignal
  w: number
  h: number
  rgb: string
}
function read(o: Options, start: number) {
  const { ff, path, stream, signal, w, h, rgb } = o
  const args = ['-nostdin', '-v', 'error', '-xerror', ...restricted, '-threads', '2', '-filter_threads', '2']
  if (start > 0) args.push('-ss', start.toFixed(9))
  args.push('-i', path, '-map', '0:' + stream, '-an', '-sn', '-dn')
  if (rgb) args.push('-vf', rgb)
  args.push('-fps_mode', 'passthrough', '-pix_fmt', 'rgba', '-threads', '1', '-f', 'rawvideo', 'pipe:1')
  const child = spawn(ff, args, { windowsHide: true, signal, stdio: ['ignore', 'pipe', 'pipe'] })
  let issue = '',
    tail: Buffer = Buffer.alloc(0)
  child.stderr.on('data', (s) => {
    issue = (issue + s).slice(-2048)
  })
  child.on('error', (e) => {
    issue = e.message
  })
  const chunks = child.stdout[Symbol.asyncIterator]()
  return {
    close() {
      if (child.exitCode === null && !child.signalCode) child.kill()
    },
    async next() {
      const raw = Buffer.allocUnsafe(w * h * 4)
      let pos = 0
      while (pos < raw.length) {
        signal.throwIfAborted()
        if (!tail.length) {
          const part = await chunks.next()
          if (part.done) throw new Fault('processing', issue || 'Unexpected source EOF')
          tail = part.value
        }
        const size = Math.min(raw.length - pos, tail.length)
        raw.set(tail.subarray(0, size), pos)
        pos += size
        tail = tail.subarray(size)
      }
      return raw
    }
  }
}
export type RecordTime = {
  method: string
  first: number
  last: number
  frames: number
  fallback: number
  confidence: number
  reason?: string
}
export function mappedVideo(o: Options, c: Clip, fps: number, stats: RecordTime[] = []) {
  const m = c.remap!,
    b = range(c, fps),
    interp = new Interpolator(),
    opt = m.interpolation
  const cache = new Map<number, Pixels>(),
    limit = Math.max(2, Math.min(96, Math.floor((64 * 1024 * 1024) / (o.w * o.h * 4))))
  let next = 0,
    reader: ReturnType<typeof read> | undefined,
    pts: Float64Array | undefined
  async function get(i: number, reverse: boolean) {
    if (cache.has(i)) return cache.get(i)!
    if (!reader || i < next || i - next > Math.min(limit, 12)) {
      reader?.close()
      cache.clear()
      next = reverse ? Math.max(0, i - limit + 2) : i
      const start = next ? pts![next] - Math.min(0.00001, (pts![next] - pts![next - 1]) * 0.1) : 0
      reader = read(o, start)
    }
    while (next <= i) {
      if (cache.size >= limit) cache.delete(cache.keys().next().value!)
      cache.set(next++, await reader.next())
    }
    return cache.get(i)!
  }
  async function sample(t: number, reverse: boolean, n: number) {
    const bounds =
      n < c.startFrame || n >= c.startFrame + c.durationFrames ? { ...b, start: 0, end: Infinity } : b
    const pair = sampleFrameAtTime(pts!, t, bounds, opt.method === 'nearest')
    const a = await get(pair.a, reverse)
    if (!pair.t || opt.method === 'sample' || opt.method === 'nearest') return a
    const r = interp.process(a, await get(pair.b, reverse), o.w, o.h, pair.t, pair.gap, opt)
    log(n, r)
    return r.data
  }
  function log(n: number, r: Result) {
    let last = stats.at(-1)
    if (!last || last.method !== r.method || last.reason !== r.reason || n - last.last > 2) {
      if (stats.length >= 4096) return
      stats.push(
        (last = {
          method: r.method,
          reason: r.reason,
          first: n,
          last: n,
          frames: 0,
          fallback: 0,
          confidence: 0
        })
      )
    }
    last.frames++
    last.last = n
    last.fallback += (r.fallback - last.fallback) / last.frames
    last.confidence += (r.confidence - last.confidence) / last.frames
  }
  async function single(n: number) {
    const local = n - c.startFrame
    const q = evaluate(m, b, local)
    let t = q.time
    if (c.holdSeconds !== undefined) t = c.holdSeconds
    else if (
      (local < 0 || local >= c.durationFrames) &&
      !m.keys.length &&
      !m.inserts?.length &&
      ['constant', 'lapse'].includes(m.mode)
    )
      t = m.reverse
        ? b.end - 1 / b.sr - ((m.offset + local) * m.rate) / fps
        : b.start + ((m.offset + local) * m.rate) / fps
    else if (m.reverse && ['constant', 'lapse'].includes(m.mode) && !m.inserts?.length && m.end !== 'loop') {
      // Start at the last real presentation when the final VFR interval differs from 1/sr.
      const last = pts![Math.max(0, upper(pts!, b.end - 1e-8) - 1)]
      t = Math.max(b.start, last - ((local + m.offset) * m.rate) / fps)
    }
    const frame = await sample(t, q.speed < 0, n)
    if (q.secondary === undefined || !q.weight) return frame
    return blend(frame, await sample(q.secondary, q.speed < 0, n), q.weight)
  }
  return {
    async frame(n: number) {
      pts ??= await presentation(o.fp ?? sibling(o.ff), o.path, o.stream, o.revision, o.signal)
      let result = await single(n)
      for (let j = 1; j < opt.samples; j++) {
        const k = n + j / opt.samples
        if (k < c.startFrame + c.durationFrames) result = blend(result, await single(k), 1 / (j + 1))
      }
      if (opt.flicker && n >= c.startFrame + 1 && n + 1 < c.startFrame + c.durationFrames)
        result = blend(result, blend(await single(n - 1), await single(n + 1), 0.5), opt.flicker * 0.5)
      return result
    },
    close() {
      reader?.close()
      cache.clear()
      interp.release()
    }
  }
}
