import { spawn } from 'node:child_process'
import { once } from 'node:events'
import type { Loudness } from '../../shared/audio/ipc'
import { restricted } from '../engine/runner'
const number = (s?: string) => (s && Number.isFinite(Number(s)) && Number(s) > -120 ? Number(s) : null)
export class ProgramMeter {
  private tail = ''
  private log = ''
  private peak = 0
  private squares = 0
  private quiet = 0
  private clips = 0
  private times: number[] = []
  private n = 0
  private history = new Map<number, NonNullable<Loudness['history']>[number]>()
  private step: number
  private last = -Infinity
  private m: number | null = null
  private s: number | null = null
  constructor(
    private hz: number,
    seconds: number,
    private channels = 2
  ) {
    this.step = Math.max(1, Math.ceil(seconds / 900))
  }
  private at(t: number) {
    const i = Math.min(900, Math.floor(t / this.step))
    let row = this.history.get(i)
    if (!row) {
      row = { at: i * this.step, peak: 0, momentary: null, short: null }
      this.history.set(i, row)
    }
    return row
  }
  stderr(text: string) {
    this.log = (this.log + text).slice(-8192)
    const lines = (this.tail + text).split(/\r?\n/)
    this.tail = lines.pop()!.slice(-2048)
    for (const line of lines) {
      const match = line.match(/\bt:\s*([.\d]+)\s+TARGET:.*?\bM:\s*(-?[.\d]+)\s+S:\s*(-?[.\d]+)/)
      if (!match) continue
      const row = this.at(+match[1])
      this.m = number(match[2])
      this.s = number(match[3])
      if (this.m !== null) row.momentary = Math.max(row.momentary ?? -120, this.m)
      if (this.s !== null) row.short = Math.max(row.short ?? -120, this.s)
    }
  }
  pcm(data: Float32Array) {
    const hz = this.hz
    for (let i = 0; i < data.length;) {
      const row = this.at(this.n / hz)
      const end = Math.min(data.length, i + (Math.floor((row.at + this.step) * hz) - this.n) * this.channels)
      if (i >= end) throw Error('duration')
      for (; i < end; this.n++) {
        let v = 0
        for (let j = 0; j < this.channels; j++) {
          const x = data[i++]
          v = Math.max(v, Math.abs(x))
          this.squares += x * x
        }
        if (!Number.isFinite(v)) throw Error('nonfinite')
        if (v > row.peak) row.peak = v
        if (v > this.peak) this.peak = v
        if (v < 0.0001) this.quiet++
        if (v >= 1) {
          this.clips++
          if (this.n - this.last >= hz / 10 && this.times.length < 256) this.times.push(this.n / hz)
          this.last = this.n
        }
      }
    }
  }
  result(): Loudness {
    const text = this.log.split('Summary:').at(-1)!
    if (!this.n || !this.log.includes('Summary:')) throw Error('analysis')
    const valid = this.peak > 0
    return {
      peak: this.peak,
      rms: Math.sqrt(this.squares / (this.n * this.channels)),
      silenceSeconds: this.quiet / this.hz,
      clips: this.clips,
      clipTimes: this.times,
      integrated: valid ? number(text.match(/I:\s*(-?[.\d]+) LUFS/)?.[1]) : null,
      truePeak: valid ? number(text.match(/Peak:\s*(-?[.\d]+) dBFS/)?.[1]) : null,
      range: valid ? number(text.match(/LRA:\s*([.\d]+) LU/)?.[1]) : null,
      momentary: valid ? this.m : null,
      short: valid ? this.s : null,
      history: [...this.history.values()].sort((a, b) => a.at - b.at)
    }
  }
}
// Decode the actual encoded stream including AAC priming edits. Do not retain the PCM.
export async function measureOutput(
  ff: string,
  file: string,
  hz: number,
  channels: number,
  seconds: number,
  signal: AbortSignal
) {
  const meter = new ProgramMeter(hz, seconds, channels)
  const proc = spawn(
    ff,
    [
      '-nostdin',
      '-hide_banner',
      '-nostats',
      '-xerror',
      ...restricted,
      '-i',
      file,
      '-map',
      '0:a:0',
      '-af',
      'ebur128=peak=true',
      '-ar',
      String(hz),
      '-ac',
      String(channels),
      '-f',
      'f32le',
      'pipe:1'
    ],
    { windowsHide: true, signal, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  proc.stderr.setEncoding('utf8').on('data', (s: string) => meter.stderr(s))
  const done = once(proc, 'close').catch(() => [-1])
  let pending: Buffer = Buffer.alloc(0)
  try {
    for await (const input of proc.stdout) {
      const bytes: Buffer = pending.length ? Buffer.concat([pending, input]) : input
      const size = bytes.length - (bytes.length % (4 * channels))
      const b = bytes.byteOffset % 4 === 0 ? bytes : Buffer.from(bytes)
      if (size) meter.pcm(new Float32Array(b.buffer, b.byteOffset, size / 4))
      pending = bytes.subarray(size)
    }
    if ((await done)[0] !== 0 || pending.length) throw Error('analysis')
    return meter.result()
  } finally {
    if (proc.exitCode === null) proc.kill()
  }
}
