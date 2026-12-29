import { join, dirname } from 'node:path'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { writeFile, copyFile, constants, readdir, statfs } from 'node:fs/promises'
import { loadImage, createCanvas } from '@napi-rs/canvas'
import type { Job, Reply } from '../../shared/scene3d/ipc'
import type { Rate } from '../../shared/scene3d/model'
import { digest, invalid, stable, picture } from '../exchange/safe'
import { safeDirectory } from '../services/files'
import type { MediaSession } from '../media/session'
import { localFile } from '../media/analysis'
export type Tools = () => Promise<{ ff?: string; probe?: string }>
async function execute(exe: string, args: string[]) {
  const task = spawn(exe, ['-v', 'error', ...args], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
  let out = ''
  task.stdout.on('data', (b) => {
    if (out.length < 65536) out += b.toString()
  })
  task.stderr.resume()
  await new Promise<void>((ok, fail) => {
    task.on('error', fail)
    task.on('close', (code) => (code === 0 ? ok() : fail(Error('encode'))))
  })
  return out
}
const file = (i: number) => String(i).padStart(6, '0') + '.png'
async function validate(b: Buffer, j: Job) {
  const p = picture(b)
  if (p.type !== 'png' || p.width !== j.width || p.height !== j.height) invalid('integrity')
}
export class Renders {
  private current?: {
    j: Job
    key: string
    dir: string
    g: number
    project: string
    handle: string
    frames: Map<number, string>
  }
  constructor(
    private media: MediaSession,
    private tools: Tools,
    private path: () => string
  ) {}
  async dir() {
    if (!this.path()) invalid('saveFirst')
    const dir = join(dirname(this.path()), 'Media')
    await safeDirectory(dir)
    return dir
  }
  async start(j: Job) {
    const project = this.path(),
      g = this.media.generation
    const key = digest(JSON.stringify(j)),
      root = join(await this.dir(), 'SceneFrames')
    await safeDirectory(root)
    const dir = join(root, key)
    await safeDirectory(dir)
    const handle = randomUUID(),
      frames = new Map<number, string>()
    const names = new Set(await readdir(dir))
    for (let i = j.from; i < j.to; i++) {
      if (!names.has(file(i))) continue
      const b = (await stable(join(dir, file(i)))).data
      await validate(b, j)
      const sha = digest(b)
      if (!names.has(file(i) + '.' + sha)) return invalid('corrupt')
      frames.set(i, sha)
    }
    if (g !== this.media.generation || project !== this.path()) invalid('stale')
    this.current = { j, key, dir, g, project, handle, frames }
    return { handle, signature: key, done: [...frames.keys()] }
  }
  private get(handle: string) {
    const a = this.current
    return a && a.handle === handle && a.g === this.media.generation && a.project === this.path()
      ? a
      : invalid('stale')
  }
  async frame(handle: string, i: number, b: Buffer) {
    const { j, frames, dir } = this.get(handle)
    if (i < j.from || i >= j.to || frames.has(i)) invalid()
    if (i % 50 === 0) {
      const s = await statfs(dir)
      if (s.bavail * s.bsize < 128 * 1024 * 1024) invalid('budget')
    }
    await validate(b, j)
    if (i === j.from) await loadImage(b)
    const path = join(dir, file(i)),
      sha = digest(b)
    await writeFile(path, b, { flag: 'wx' })
    await writeFile(path + '.' + sha, '', { flag: 'wx' })
    frames.set(i, sha)
    return {}
  }
  cancel() {
    this.current = undefined
    return {}
  }
  async finish(handle: string): Promise<Reply> {
    const { j, dir, frames, key, g } = this.get(handle)
    if (frames.size !== j.to - j.from) invalid('integrity')
    const paths: string[] = []
    for (let i = j.from; i < j.to; i++) {
      const path = join(dir, file(i))
      if (digest((await stable(path)).data) !== frames.get(i)) invalid('integrity')
      paths.push(path)
    }
    this.get(handle)
    const result =
      j.mode === 'movie'
        ? await this.transcode(join(dir, '%06d.png'), j.rate, g, j.to - j.from, j.from)
        : { assets: await this.media.grantExchange(paths, g) }
    this.get(handle)
    this.cancel()
    return { ...result, signature: key }
  }
  async transcode(input: string, rate: Rate, g: number, frames?: number, start = 0) {
    const { ff, probe } = await this.tools()
    if (!ff || !probe) return invalid('encode')
    const out = join(await this.dir(), 'Scene-' + randomUUID() + '.mp4')
    const r = rate.num + '/' + rate.den
    const src = frames
      ? ['-f', 'image2', '-start_number', String(start), '-framerate', r, '-i', input]
      : [
          '-protocol_whitelist',
          'file',
          '-f',
          input.toLowerCase().endsWith('.webm') ? 'matroska' : 'mov',
          '-i',
          await localFile(input)
        ]
    await execute(ff, [
      '-n',
      ...src,
      '-map',
      '0:v:0',
      '-map',
      '0:a:0?',
      '-vf',
      'fps=' + r + ',pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v',
      'libx264',
      '-crf',
      '15',
      '-threads',
      '6',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-movflags',
      '+faststart',
      ...(frames ? ['-frames:v', String(frames)] : []),
      out
    ])
    const count = Number(
      (
        await execute(probe, [
          '-select_streams',
          'v:0',
          '-show_entries',
          'stream=nb_frames',
          '-of',
          'csv=p=0',
          out
        ])
      ).trim()
    )
    if (!Number.isSafeInteger(count) || count < 1 || (frames && count !== frames)) invalid('integrity')
    return { assets: [await this.media.grantScene(out, g)], frames: count }
  }
  async sequence(paths: string[], g: number) {
    const dir = await this.dir(),
      files: string[] = []
    let size = ''
    for (const p of paths) {
      const b = (await stable(p)).data
      const info = picture(b)
      if (size && size !== info.width + 'x' + info.height) invalid('integrity')
      size = info.width + 'x' + info.height
      const img = await loadImage(b)
      const dest = join(dir, 'Pass-' + randomUUID() + '.png')
      if (info.type === 'png') {
        await copyFile(p, dest, constants.COPYFILE_EXCL)
        if (digest((await stable(dest)).data) !== digest(b)) invalid('stale')
      } else {
        const c = createCanvas(img.width, img.height)
        c.getContext('2d').drawImage(img, 0, 0)
        await writeFile(dest, await c.encode('png'), { flag: 'wx' })
      }
      files.push(dest)
    }
    return { assets: await this.media.grantExchange(files, g) }
  }
}
