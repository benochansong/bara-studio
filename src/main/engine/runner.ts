import { spawn } from 'node:child_process'
import type { Progress } from '../../shared/engine'
export class Fault extends Error {
  constructor(
    code: string,
    readonly detail = ''
  ) {
    super(code)
  }
}
export const restricted = [
  '-protocol_whitelist',
  'file,pipe',
  '-format_whitelist',
  'mov,matroska,webm,avi,mp3,wav,aiff,asf,aac,flac,ogg,image2,png_pipe,jpeg_pipe,webp_pipe,bmp_pipe,gif,srt,webvtt,m4a,3gp,3g2,mj2'
]
export const flags = [
  '-hide_banner',
  '-loglevel',
  'error',
  '-nostats',
  '-progress',
  'pipe:1',
  '-n',
  '-filter_threads',
  '4',
  '-filter_complex_threads',
  '4'
]
export function lines(fn: (s: string) => void) {
  let buf = ''
  return (data: string) => {
    buf += data
    let i
    while ((i = buf.indexOf('\n')) !== -1) {
      fn(buf.slice(0, i).trim())
      buf = buf.slice(i + 1)
    }
    if (buf.length > 65536) buf = ''
  }
}
export function progress(total: number, send: (p: Progress) => void) {
  const p: Progress = {}
  return lines((line) => {
    const [k, v] = line.split('=')
    if (!v) return
    const n = Number(v.replace(/x$/, ''))
    if (Number.isFinite(n)) {
      switch (k) {
        case 'out_time_us':
          p.seconds = Math.max(0, n / 1e6)
          break
        case 'total_size':
          p.bytes = n
          break
        case 'frame':
        case 'fps':
        case 'speed':
          p[k] = n
          break
        case 'drop_frames':
          p.drop = n
          break
        case 'dup_frames':
          p.dup = n
          break
      }
    }
    if (k === 'out_time' && p.seconds === undefined && /^\d+:\d+:\d+/.test(v))
      p.seconds = v.split(':').reduce((s, a) => s * 60 + Number(a), 0)
    if (k === 'bitrate' && v !== 'N/A') p.bitrate = v.trim()
    if (k === 'progress') {
      if (total > 0 && p.seconds !== undefined) {
        p.percent = Math.min(99, Math.floor((100 * p.seconds) / total))
        if (p.speed) p.eta = Math.max(0, (total - p.seconds) / p.speed)
      }
      send({ ...p })
    }
  })
}
export type Run = {
  input?: (pipe: import('node:stream').Writable, signal: AbortSignal) => Promise<void>
  signal?: AbortSignal
  timeout?: number
  chunk?: (s: string) => void
  cwd?: string
}
export async function run(exe: string, args: string[], o: Run = {}) {
  o.signal?.throwIfAborted()
  return new Promise<{ out: string; err: string }>((resolve, reject) => {
    const child = spawn(exe, args, {
      shell: false,
      windowsHide: true,
      cwd: o.cwd,
      stdio: ['pipe', 'pipe', 'pipe']
    })
    let out = '',
      err = '',
      reason = '',
      force: NodeJS.Timeout | undefined
    child.stdin.on('error', () => {})
    const stop = (code: string) => {
      if (reason) return
      reason = code
      if (!child.pid || child.exitCode !== null) return
      if (o.input) child.stdin.destroy()
      else child.stdin.end('q\n')
      force = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
      }, 1200)
    }
    const abort = () => stop('cancelled')
    const timer = setTimeout(() => stop('timeout'), o.timeout ?? 86400000)
    o.signal?.addEventListener('abort', abort, { once: true })
    child.stdout.setEncoding('utf8').on('data', (s: string) => {
      if (o.chunk) {
        try {
          o.chunk(s)
        } catch {
          stop('processing')
        }
      } else if (out.length + s.length > 4194304) stop('tooLarge')
      else out += s
    })
    child.stderr.setEncoding('utf8').on('data', (s: string) => {
      err = (err + s).slice(-8192)
    })
    child.on('error', (e) => {
      reason = 'spawn'
      err = e.message
    })
    const stopInput = new AbortController()
    const feed = o.input?.(child.stdin, stopInput.signal).catch((e) => {
      err += e instanceof Fault ? e.detail : String(e)
      stop('processing')
    })
    child.once('close', async (code) => {
      stopInput.abort()
      await feed
      clearTimeout(timer)
      clearTimeout(force)
      o.signal?.removeEventListener('abort', abort)
      if (reason || code !== 0) reject(new Fault(reason || 'processing', err || 'Exit ' + code))
      else resolve({ out, err })
    })
  })
}
