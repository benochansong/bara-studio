import { dialog, type BrowserWindow } from 'electron'
import { spawn } from 'node:child_process'
import { writeFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { open } from 'node:fs/promises'
import { formats, type Format } from '../../shared/subtitles/formats'
import { request, type Reply, type Request, type Wave } from '../../shared/subtitles/wave'
import { restricted } from '../engine/runner'
import type { Lookup } from '../render/engine'
export async function extract(
  ff: string,
  path: string,
  req: Extract<Request, { op: 'wave' }>,
  signal: AbortSignal
): Promise<Wave> {
  const child = spawn(
    ff,
    [
      '-nostdin',
      '-v',
      'error',
      ...restricted,
      '-ss',
      String(req.start),
      '-i',
      path,
      '-t',
      String(req.duration),
      '-vn',
      '-sn',
      '-dn',
      '-ac',
      '2',
      '-ar',
      '8000',
      '-f',
      's16le',
      'pipe:1'
    ],
    { windowsHide: true, shell: false, signal }
  )
  child.stderr.resume()
  const complete = new Promise<number | null>((resolve) => {
    child.on('close', resolve)
    child.on('error', () => resolve(-1))
  })
  const peaks: number[] = [],
    step = 0.02
  let rest = Buffer.alloc(0),
    i = 0,
    max = 0
  for await (const chunk of child.stdout) {
    const buf = Buffer.concat([rest, chunk])
    let j = 0
    for (; j + 3 < buf.length; j += 4) {
      const l = Math.abs(buf.readInt16LE(j)),
        r = Math.abs(buf.readInt16LE(j + 2))
      max = Math.max(max, req.channel === 'left' ? l : req.channel === 'right' ? r : Math.max(l, r))
      if (++i === 160) {
        peaks.push(max / 32768)
        max = 0
        i = 0
      }
    }
    rest = buf.subarray(j)
    if (peaks.length > 360100) {
      child.kill()
      break
    }
  }
  if ((await complete) !== 0 || signal.aborted) throw Error('audio')
  if (i) peaks.push(max / 32768)
  return { step, peaks: Float32Array.from(peaks) }
}
let current: AbortController | undefined
export async function subtitleFile(
  win: BrowserWindow,
  raw: unknown,
  lookup: Lookup,
  ff?: string,
  ko = false
): Promise<Reply> {
  try {
    const q = request.parse(raw)
    if (q.op === 'cancel') {
      current?.abort()
      return 'cancelled'
    }
    if (q.op === 'wave') {
      if (!ff) return 'failed'
      current?.abort()
      const job = (current = new AbortController())
      const src = await lookup(q.asset)
      return await extract(ff, src.path, q, job.signal)
    }
    if (q.op === 'open') {
      const result = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: ko ? '자막' : 'Captions', extensions: [...formats] }]
      })
      if (result.canceled) return 'cancelled'
      const path = result.filePaths[0],
        format = extname(path).slice(1).toLowerCase() as Format
      if (!formats.includes(format)) return 'failed'
      const handle = await open(path, 'r')
      try {
        const stat = await handle.stat()
        if (!stat.isFile() || stat.size > 16000000) return 'failed'
        const text = new TextDecoder(q.encoding).decode(await handle.readFile())
        return { text, format }
      } finally {
        await handle.close()
      }
    }
    const dest = await dialog.showSaveDialog(win, {
      defaultPath: 'Captions.' + q.format,
      filters: [{ name: q.format.toUpperCase(), extensions: [q.format] }]
    })
    if (dest.canceled || !dest.filePath) return 'cancelled'
    if (extname(dest.filePath).toLowerCase() !== '.' + q.format) return 'failed'
    await writeFile(dest.filePath, q.data, { flag: 'wx' })
    return 'saved'
  } catch {
    return 'failed'
  }
}
