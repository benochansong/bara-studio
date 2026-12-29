import { readFile, stat } from 'node:fs/promises'
import { run, restricted } from '../engine/runner'
import type { Quality, Settings } from '../../shared/tts/model'
const hz = 48000
export function pcm(b: Buffer) {
  if (
    b.toString('ascii', 0, 4) !== 'RIFF' ||
    b.toString('ascii', 8, 12) !== 'WAVE' ||
    b.readUInt32LE(4) + 8 !== b.length
  )
    throw Error('wav')
  let valid = false
  for (let i = 12; i + 8 <= b.length;) {
    const tag = b.toString('ascii', i, i + 4),
      n = b.readUInt32LE(i + 4)
    i += 8
    if (i + n > b.length) throw Error('truncated')
    if (tag === 'fmt ') {
      const format = b.readUInt16LE(i)
      valid =
        n >= 16 &&
        (format === 1 || (format === 65534 && n >= 40 && b.readUInt16LE(i + 24) === 1)) &&
        b.readUInt16LE(i + 2) === 1 &&
        b.readUInt32LE(i + 4) === hz &&
        b.readUInt16LE(i + 14) === 24
    }
    if (valid && tag === 'data' && n % 3 === 0 && n > 0) return b.subarray(i, i + n)
    i += n + (n % 2)
  }
  throw Error('format')
}
export async function data(file: string) {
  if ((await stat(file)).size > 90e6) throw Error('large')
  return pcm(await readFile(file))
}
export function analyzePCM(buf: Buffer): Quality {
  const samples = buf.length / 3,
    peaks = Array<number>(96).fill(0),
    warnings: string[] = []
  let sum = 0,
    peak = 0,
    clipped = 0,
    first = -1,
    last = -1,
    longest = 0
  for (let i = 0; i < samples; i++) {
    const x = Math.abs(buf.readIntLE(i * 3, 3) / 8388608),
      j = Math.floor((i * 96) / samples)
    peaks[j] = Math.max(peaks[j], x)
    sum += x * x
    peak = Math.max(peak, x)
    if (x >= 0.99999) clipped++
    if (x > 0.002) {
      if (first < 0) first = i
      longest = Math.max(longest, i - last - 1)
      last = i
    }
  }
  if (first < 0 || samples < 480) throw Error('silent')
  const rms = Math.sqrt(sum / samples),
    trailing = samples - 1 - last
  longest = Math.max(longest, trailing)
  if (samples < hz * 0.15 || samples > hz * 120) warnings.push('duration')
  if (longest > hz * 2) warnings.push('silence')
  if (clipped || peak > 0.99) warnings.push('peak')
  if (rms < 0.01 || rms > 0.4) warnings.push('rms')
  return {
    samples,
    peaks: peaks.map((x) => Math.round(x * 1000) / 1000),
    peak,
    rms,
    clipped,
    leading: first,
    trailing,
    longest,
    warnings
  }
}
export function filters(s: Settings) {
  const list: string[] = [],
    pitch = 2 ** (s.pitch / 12)
  if (s.pitch) list.push('asetrate=' + Math.round(hz * pitch), 'aresample=48000')
  let ratio = (s.native ? 1 : s.rate) / pitch
  while (ratio > 2) {
    list.push('atempo=2')
    ratio /= 2
  }
  if (ratio !== 1) list.push('atempo=' + ratio)
  const fx = {
    Original: '',
    Natural: 'highpass=f=55',
    Clean: 'highpass=f=85,equalizer=f=3300:t=q:w=1:g=1',
    Broadcast: 'highpass=f=70,acompressor=threshold=0.1:ratio=3:makeup=2',
    Documentary: 'highpass=f=60,equalizer=f=200:t=q:w=1:g=1.5',
    YouTube: 'highpass=f=70,acompressor=threshold=0.12:ratio=2:makeup=1.6',
    Podcast: 'highpass=f=75,acompressor=threshold=0.08:ratio=2:makeup=2',
    Custom: ''
  }
  if (fx[s.profile]) list.push(fx[s.profile])
  if (s.gain) list.push('volume=' + s.gain + 'dB')
  if (list.length) list.push('alimiter=limit=0.92:level=0:latency=1')
  return list
}
export async function convert(
  ff: string,
  source: string,
  path: string,
  chain: string[],
  signal: AbortSignal
) {
  await run(
    ff,
    [
      '-nostdin',
      '-v',
      'error',
      '-n',
      ...restricted,
      '-f',
      'wav',
      '-i',
      source,
      '-ac',
      '1',
      '-ar',
      '48000',
      '-c:a',
      'pcm_s24le',
      ...(chain.length ? ['-af', chain.join(',')] : []),
      path
    ],
    { timeout: 120000, signal }
  )
  return analyzePCM(await data(path))
}
export type Piece = { path: string; before: number; after: number }
export async function concatenate(
  ff: string,
  items: Piece[],
  path: string,
  signal: AbortSignal,
  format = 'pcm_s24le',
  rate = 48000
) {
  await run(
    ff,
    [
      '-v',
      'error',
      '-n',
      '-f',
      's24le',
      '-ar',
      '48000',
      '-ac',
      '1',
      '-i',
      'pipe:0',
      '-ar',
      String(rate),
      '-c:a',
      format,
      path
    ],
    {
      signal,
      timeout: 600000,
      input: async (pipe) => {
        const push = (b: Buffer) => new Promise<void>((ok, no) => pipe.write(b, (e) => (e ? no(e) : ok())))
        for (const item of items) {
          signal.throwIfAborted()
          if (item.before) await push(Buffer.alloc(item.before * 3))
          await push(await data(item.path))
          if (item.after) await push(Buffer.alloc(item.after * 3))
        }
        pipe.end()
      }
    }
  )
}
