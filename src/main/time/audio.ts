import { readWave } from '../audio/wav'
import { spawn } from 'node:child_process'
import { open } from 'node:fs/promises'
import { join } from 'node:path'
import { restricted, Fault } from '../engine/runner'
import { evaluate, range } from '../../shared/time/mapping'
import type { TimelineClip as Clip } from '../../shared/project'
import type { RenderPlan, RenderItem } from '../../shared/render'
import { type Sources, type Span, streamFor, frameAt } from '../render/plan'
export type Config = {
  speed?: number
  pitch?: boolean
  ff: string
  path: string
  stream: number
  hz: number
  signal: AbortSignal
}
export async function decode(
  { ff, path, stream, hz, signal, speed = 1, pitch = true }: Config,
  start: number,
  count: number
) {
  signal.throwIfAborted()
  if (
    !Number.isFinite(speed) ||
    speed <= 0 ||
    !Number.isSafeInteger(count) ||
    count <= 0 ||
    count > Math.max(2097152, hz * 12)
  )
    throw new Fault('invalid')
  if (stream === 0 && speed === 1) {
    const pcm = await readWave(path, start, count, hz, signal)
    if (pcm) return pcm
  }
  const fx = ['aresample=' + hz]
  if (speed !== 1) {
    if (!pitch) fx.push('asetrate=' + Math.round(hz * speed), 'aresample=' + hz)
    else {
      let x = speed
      while (x > 2) {
        fx.push('atempo=2')
        x /= 2
      }
      while (x < 0.5) {
        fx.push('atempo=0.5')
        x *= 2
      }
      fx.push('atempo=' + x)
    }
  }
  const p = spawn(
    ff,
    [
      '-v',
      'error',
      '-nostdin',
      '-xerror',
      ...restricted,
      '-threads',
      '2',
      '-ss',
      (start / hz).toFixed(9),
      '-i',
      path,
      '-map',
      '0:' + stream,
      '-vn',
      '-af',
      fx.join(','),
      '-t',
      (count / hz).toFixed(9),
      '-ac',
      '2',
      '-ar',
      String(hz),
      '-f',
      'f32le',
      'pipe:1'
    ],
    { windowsHide: true, signal, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  const bytes = Buffer.alloc(count * 8)
  let size = 0,
    issue = ''
  p.stderr.on('data', (v) => {
    issue = (issue + v).slice(-1024)
  })
  p.on('error', (e) => {
    issue = e.message
  })
  const exit = new Promise((resolve) => p.once('close', resolve))
  for await (const buf of p.stdout) {
    size += buf.copy(bytes, size)
  }
  signal.throwIfAborted()
  if ((await exit) !== 0) throw new Fault('processing', issue)
  return new Float32Array(bytes.buffer, bytes.byteOffset, count * 2)
}
export function wavHeader(samples: number, hz: number) {
  const h = Buffer.alloc(44)
  if (samples > 536870890) throw new Fault('tooLarge')
  h.write('RIFF')
  h.writeUInt32LE(samples * 8 + 36, 4)
  h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(3, 20)
  h.writeUInt16LE(2, 22)
  h.writeUInt32LE(hz, 24)
  h.writeUInt32LE(hz * 8, 28)
  h.writeUInt16LE(8, 32)
  h.writeUInt16LE(32, 34)
  h.write('data', 36)
  h.writeUInt32LE(samples * 8, 40)
  return h
}
export async function writeAudio(
  config: Config,
  file: string | Float32Array,
  c: Clip,
  fps: number,
  offset: number,
  count: number
) {
  const { hz, signal } = config,
    m = c.remap!,
    b = range(c, fps),
    pitch = m.audio === 'pitch'
  const hop = Math.round(hz * 0.012),
    fade = Math.round(hz * 0.004)
  const handle = typeof file === 'string' ? await open(file, 'wx') : null
  const duration = Math.round((c.durationFrames * hz) / fps)
  let block: Float32Array = new Float32Array(0),
    base = 0
  const first = Math.ceil(b.start * hz),
    last = Math.ceil(b.end * hz) - 1
  const at = (i: number, ch: number) => (i < first || i > last ? 0 : (block[2 * (i - base) + ch] ?? 0))
  const sample = (x: number, ch: number) => {
    const i = Math.floor(x)
    return at(i, ch) + (at(i + 1, ch) - at(i, ch)) * (x - i)
  }
  async function load(lo: number, hi: number) {
    if (lo >= base && hi < base + block.length / 2) return
    // A loop wrap can span hours of source time within a single hop.
    if (hi - lo > 6 * hz) hi = lo + 6 * hz
    base = Math.max(0, Math.floor(lo - 2 * hz))
    block = await decode(config, base, Math.ceil(Math.max(6 * hz, hi - base + hz)))
  }
  function map(i: number) {
    const n = ((i + offset) * fps) / hz,
      q = evaluate(m, b, n, true)
    const silent =
      !q.speed || (q.speed < 0 && !m.reverseAudio) || m.audio === 'mute' || n < 0 || n >= c.durationFrames
    return {
      pos: q.time * hz - (q.speed < 0 ? 1 : 0),
      speed: q.speed,
      silent,
      other: q.secondary === undefined ? undefined : q.secondary * hz,
      mix: q.weight ?? 0
    }
  }
  try {
    await handle?.write(wavHeader(count, hz))
    let prev = new Float32Array(2 * hop),
      active = false
    // Warm up the overlap window at internal block boundaries without adding extra output.
    for (let start = pitch && !handle && offset >= hop ? -hop : 0; start < count; start += hop) {
      signal.throwIfAborted()
      const out = new Float32Array(2 * hop),
        q = map(start),
        z = map(start + hop - 1),
        sign = Math.sign(q.speed)
      const edge = map(start + hop),
        r = hop * 2
      await load(q.pos - r * 2, q.pos + r * 2)
      if (pitch) {
        // Align adjacent window phases within ±6 ms. Source position is absolute at every hop.
        const next = new Float32Array(2 * hop)
        if (!q.silent) {
          let best = 0,
            score = -Infinity
          if (active && Math.abs(q.speed - 1) > 0.000001) {
            const limit = Math.floor(hop / 2)
            function test(d: number) {
              let ab = 0,
                aa = 0,
                bb = 0
              for (let i = 0; i < hop; i += 6) {
                const a = prev[2 * i],
                  b = at(Math.round(q.pos) + sign * i + d, 0)
                ab += a * b
                aa += a * a
                bb += b * b
              }
              const s = ab / Math.sqrt(aa * bb + 1e-14) - Math.abs(d) * 0.00002
              if (s > score) {
                score = s
                best = d
              }
            }
            test(0)
            for (let j = -limit; j <= limit; j += 4) test(j)
            const peak = best
            for (let j = peak - 3; j <= peak + 3; j++) test(j)
          }
          for (let i = 0; i < hop; i++)
            for (let ch = 0; ch < 2; ch++) {
              const p = Math.round(q.pos) + best + i * sign
              out[i * 2 + ch] = at(p, ch)
              next[i * 2 + ch] = at(p + hop * sign, ch)
            }
        }
        for (let i = 0; i < hop; i++) {
          const u = 0.5 - 0.5 * Math.cos((Math.PI * i) / hop)
          for (let ch = 0; ch < 2; ch++) {
            const k = i * 2 + ch
            out[k] = prev[k] * (1 - u) + out[k] * u
          }
        }
        prev = next
        active = !q.silent
      } else {
        for (let i = 0; i < hop; i++) {
          const point = map(start + i)
          if (point.silent) continue
          if (point.pos < base || point.pos >= base + block.length / 2 - 2)
            await load(point.pos - 2, point.pos + 2)
          for (let ch = 0; ch < 2; ch++) out[2 * i + ch] = sample(point.pos, ch)
        }
      }
      if (q.other !== undefined || z.other !== undefined) {
        const a = q.other ?? z.other!,
          d = z.other ?? a
        await load(Math.min(a, d) - hop, Math.max(a, d) + hop)
        for (let i = 0; i < hop; i++) {
          const x = map(start + i)
          if (x.other === undefined || x.silent) continue
          if (x.other < base || x.other >= base + block.length / 2 - 2) await load(x.other - 2, x.other + 2)
          for (let ch = 0; ch < 2; ch++)
            out[2 * i + ch] = out[2 * i + ch] * (1 - x.mix) + sample(x.other, ch) * x.mix
        }
        block = new Float32Array(0)
      }
      if (start < 0) continue
      for (let i = 0; i < hop; i++) {
        const v = Math.min(
          1,
          (start + i + (handle ? 0 : offset)) / fade,
          ((handle ? count : duration - offset) - start - i) / fade,
          !pitch && edge.silent ? (hop - i) / fade : 1
        )
        if (v < 1) {
          out[i * 2] *= v
          out[i * 2 + 1] *= v
        }
      }
      if (typeof file === 'string')
        await handle!.write(Buffer.from(out.buffer, 0, Math.min(count - start, hop) * 8))
      else file.set(out.subarray(0, Math.min(count - start, hop) * 2), start * 2)
    }
  } finally {
    await handle?.close()
  }
}
export async function audioInputs(
  ff: string,
  dir: string,
  index: number,
  p: RenderPlan,
  files: Sources,
  span: Span,
  signal: AbortSignal
) {
  const result = new Map<RenderItem, string>(),
    r = p.settings.frameRate,
    hz = p.output.sample
  const pos = (n: number) => frameAt(n - p.range.start, r, hz)
  for (const [i, item] of span.items.entries()) {
    const c = item.clip
    if (!c.remap || c.type !== 'audio') continue
    const start = Math.max(item.start, span.start),
      end = Math.min(item.end, span.end),
      count = pos(end) - pos(start)
    if (count <= 0) continue
    const f = files.get(c.assetId)!,
      file = join(dir, 'tempo' + index + '_' + i + '.wav')
    await writeAudio(
      { ff, path: f.path, stream: streamFor(item, f).index, hz, signal },
      file,
      c,
      r.num / r.den,
      pos(start) - pos(c.startFrame),
      count
    )
    result.set(item, file)
  }
  return result
}
