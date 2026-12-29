import { open, realpath, lstat, unlink } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, basename } from 'node:path'
import { randomUUID } from 'node:crypto'
import { type Tool, type Capabilities, idle } from '../../shared/engine'
import { Fault, run } from './runner'

import { workspace } from './output'
export const hashes = {
  ffmpeg: 'ed8f66cb877087a96f5bbb40a2944f0e764f2ad8870d5cb647360d912e62bc07',
  ffprobe: 'df0199f606faa88e9ad192732a7c3987acfb647663534c297772e17730611a08'
}
type ToolName = keyof typeof hashes
export type Overrides = Partial<Record<ToolName, { path: string; hash: string }>>
export const engineRoot = (
  root: string,
  packaged: boolean,
  platform = process.platform,
  arch = process.arch
) => join(root, ...(packaged ? [] : ['resources']), 'ffmpeg', platform + '-' + arch)
export async function inspectTool(path: string, name: ToolName) {
  if (process.platform !== 'win32' || process.arch !== 'x64') throw new Fault('unsupported')
  if (
    basename(path).toLowerCase() !== name + '.exe' ||
    path.startsWith('\\\\') ||
    !/^\w:[\\/]/.test(path) ||
    !(await lstat(path)).isFile() ||
    (await realpath(path)).toLowerCase() !== path.toLowerCase()
  )
    throw new Fault('invalid')
  const f = await open(path, 'r')
  try {
    const buf = Buffer.alloc(4096)
    await f.read(buf, 0, buf.length, 0)
    const offset = buf.readUInt32LE(60)
    if (
      buf.readUInt16LE() !== 0x5a4d ||
      offset > 4088 ||
      buf.readUInt32LE(offset) !== 0x4550 ||
      buf.readUInt16LE(offset + 4) !== 0x8664
    )
      throw new Fault('unsupported')
  } finally {
    await f.close()
  }
  const hash = createHash('sha256')
  for await (const part of createReadStream(path)) hash.update(part)
  return hash.digest('hex')
}
async function detectOne(dir: string, name: ToolName, overrides: Overrides): Promise<Tool | undefined> {
  const exe = name + '.exe',
    custom = overrides[name]
  let issue: unknown
  for (const [source, path, expected] of [
    ['bundle', join(dir, exe), hashes[name]],
    ['custom', custom?.path, custom?.hash],
    ['system', join(process.env.ProgramFiles || 'C:\\Program Files', 'ffmpeg', 'bin', exe), hashes[name]]
  ]) {
    if (!path || !source) continue
    try {
      const hash = await inspectTool(path, name)
      if (hash !== expected) throw new Fault('invalid')
      const { out } = await run(path, ['-version'], { timeout: 15000 })
      const version = out.split(/\s+/)[2]
      if (!out.startsWith(name + ' version ') || !version || parseInt(version) < 6) throw new Fault('invalid')
      return { path, source, version, hash }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') issue = e
    }
  }
  if (issue) throw issue
}
const names = (data: string, re: RegExp) => [...data.matchAll(re)].flatMap((m) => m[1].split(','))
export async function detect(dir: string, overrides: Overrides = {}): Promise<Capabilities> {
  const c: Capabilities = { ...idle, runtime: {}, status: 'missing' }
  let error: unknown
  for (const n of ['ffmpeg', 'ffprobe'] as const) {
    try {
      c[n] = await detectOne(dir, n, overrides)
    } catch (e) {
      error = e
    }
  }
  if (!c.ffmpeg && !c.ffprobe)
    return {
      ...c,
      status:
        error instanceof Fault && error.message === 'unsupported'
          ? 'unsupported'
          : error
            ? 'invalid'
            : 'missing'
    }
  c.status = c.ffmpeg && c.ffprobe ? 'ready' : 'partial'
  if (!c.ffmpeg) return c
  const path = c.ffmpeg.path
  const read = async (s: string) => (await run(path, ['-hide_banner', '-' + s], { timeout: 15000 })).out
  try {
    c.encoders = names(await read('encoders'), /^ [VAS][.A-Z]{5}\s+([\w-]+)/gm)
    c.decoders = names(await read('decoders'), /^ [VAS][.A-Z]{5}\s+([\w-]+)/gm)
    c.formats = names(await read('formats'), /^ [D ]E\S?\s+([\w,]+)/gm)
    c.filters = names(await read('filters'), /^ [T.SC|N]+\s+([\w-]+)\s+/gm)
    c.accels = (await read('hwaccels')).trim().split(/\r?\n/).slice(1)
    c.build = (await read('buildconf')).slice(0, 10000)
    c.license = (await read('L')).slice(0, 3000)
    if (!c.encoders.length || !c.formats.length) c.status = 'error'
  } catch {
    c.status = 'error'
  }
  return c
}
export async function testHardware(
  c: Capabilities,
  temp: string,
  journal: string,
  signal: AbortSignal,
  notify: () => void
) {
  if (!c.ffmpeg || !c.ffprobe) throw new Fault('missing')
  const ws = await workspace(temp, journal),
    ff = c.ffmpeg.path,
    fp = c.ffprobe.path
  try {
    c.tests = {}
    let cpu = ''
    for (const encoder of [
      'libx264',
      'libx265',
      'libvpx-vp9',
      'libaom-av1',
      'libsvtav1',
      ...['nvenc', 'amf', 'qsv'].flatMap((d) => ['h264', 'hevc', 'av1'].map((v) => v + '_' + d))
    ]) {
      signal.throwIfAborted()
      if (!c.encoders.includes(encoder)) {
        c.runtime[encoder] = 'absent'
        continue
      }
      const began = performance.now()
      const size = /_(amf|nvenc|qsv)$|^libx264$/.test(encoder) ? [1920, 1080] : [640, 360]
      const result = { width: size[0], height: size[1], fps: 30, frames: 4, testedAt: Date.now() }
      const path = join(ws.work, 'test' + randomUUID().replaceAll('-', '') + '.mkv')
      try {
        await run(
          ff,
          [
            '-v',
            'error',
            '-n',
            '-f',
            'lavfi',
            '-i',
            'testsrc2=s=' + size.join('x') + ':r=30',
            '-frames:v',
            '4',
            '-threads',
            '4',
            '-c:v',
            encoder,
            path
          ],
          { signal, timeout: 18000 }
        )
        const elapsedMs = performance.now() - began
        const { out } = await run(
          fp,
          [
            '-v',
            'error',
            '-count_frames',
            '-select_streams',
            'v:0',
            '-show_entries',
            'stream=width,height,nb_read_frames',
            '-of',
            'json',
            path
          ],
          { signal, timeout: 20000 }
        )
        const v = JSON.parse(out).streams?.[0]
        if (!v || v.width !== size[0] || v.height !== size[1] || Number(v.nb_read_frames) !== 4)
          throw new Fault('validation')
        c.tests[encoder] = { ...result, elapsedMs, verified: true }
        c.runtime[encoder] = 'supported'
        if (encoder === 'libx264') cpu = path
        else await unlink(path)
      } catch (e) {
        signal.throwIfAborted()
        c.tests[encoder] = {
          ...result,
          elapsedMs: performance.now() - began,
          verified: false,
          reason: e instanceof Fault ? e.message : 'error'
        }
        c.runtime[encoder] =
          e instanceof Fault && /driver|dll|library|CUDA/i.test(e.detail) ? 'driver' : 'failed'
      }
      notify()
    }
    for (const [d, format] of Object.entries({
      cuda: 'cuda',
      d3d11va: 'd3d11',
      dxva2: 'dxva2_vld',
      qsv: 'qsv',
      d3d12va: 'd3d12'
    })) {
      signal.throwIfAborted()
      const key = 'decode_' + d
      if (!cpu || !c.accels.includes(d)) {
        c.runtime[key] = cpu ? 'absent' : 'untested'
        continue
      }
      try {
        await run(
          ff,
          [
            '-v',
            'error',
            '-xerror',
            '-hwaccel',
            d,
            '-hwaccel_output_format',
            format,
            '-i',
            cpu,
            '-vf',
            'hwdownload,format=nv12',
            '-frames:v',
            '3',
            '-f',
            'null',
            '-'
          ],
          { signal, timeout: 12000 }
        )
        c.runtime[key] = 'supported'
      } catch {
        c.runtime[key] = 'failed'
      }
      notify()
    }
  } finally {
    await ws.clean()
  }
}
