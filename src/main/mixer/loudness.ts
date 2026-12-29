import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { finished } from 'node:stream/promises'
import { mixBlock, type Channel, type Request } from '../audio/mix'
import { ProgramMeter } from './measure'
import type { Loudness } from '../../shared/audio/ipc'
export async function analyzeMix(
  req: Request,
  channels: Channel[],
  start: number,
  count: number,
  progress?: (percent: number) => void
): Promise<Loudness> {
  const { ff, hz, signal } = req
  for (let n = req.mixer?.warmStart(start) ?? start; n < start; n += hz)
    await mixBlock(req, channels, n, Math.min(hz, start - n))
  const proc = spawn(
    ff,
    [
      '-nostdin',
      '-hide_banner',
      '-nostats',
      '-f',
      'f32le',
      '-ar',
      String(hz),
      '-ac',
      '2',
      '-i',
      'pipe:0',
      '-af',
      'ebur128=peak=true',
      '-f',
      'null',
      '-'
    ],
    { windowsHide: true, signal, stdio: ['pipe', 'ignore', 'pipe'] }
  )
  const meter = new ProgramMeter(hz, count / hz)
  proc.stderr.setEncoding('utf8').on('data', (text: string) => meter.stderr(text))
  const close = once(proc, 'close').catch(() => [-1])
  const done = finished(proc.stdin).catch(() => false)
  try {
    let last = -1
    for (let n = 0; n < count; n += hz) {
      const pc = Math.floor((100 * n) / count)
      if (pc !== last) {
        last = pc
        progress?.(pc)
      }
      signal.throwIfAborted()
      const data = await mixBlock(req, channels, start + n, Math.min(hz, count - n))
      meter.pcm(data)
      if (proc.stdin.destroyed) throw Error('analysis')
      if (!proc.stdin.write(Buffer.from(data.buffer, data.byteOffset, data.byteLength)))
        await Promise.race([once(proc.stdin, 'drain'), done])
    }
    proc.stdin.end()
    if ((await close)[0] !== 0) throw Error('analysis')
    return meter.result()
  } finally {
    if (proc.exitCode === null) proc.kill()
  }
}
