import {
  mkdir,
  realpath,
  lstat,
  statfs,
  stat,
  readFile,
  writeFile,
  link,
  copyFile,
  unlink,
  open,
  mkdtemp,
  readdir
} from 'node:fs/promises'
import { constants } from 'node:fs'
import { join, dirname, relative, resolve, isAbsolute, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { job, result, type Job, type Result } from '../../shared/imageGen/model'
import { hash, header, placement, type finish } from './pixels'
import { writeIndex } from '../services/files'
import { run } from '../engine/runner'
import { z } from 'zod'
export const pad = (i: number) => String(i + 1).padStart(3, '0')
export async function space(path: string, need: number) {
  const stat = await statfs(path)
  if (stat.bavail * stat.bsize < need + 32 * 1024 * 1024) throw Error('disk')
}
export async function inside(root: string, parts: string[]) {
  const base = await realpath(root)
  let path = base
  for (const part of parts) {
    if (!/^[a-zA-Z0-9_-]{1,90}$/.test(part)) throw Error('access')
    path = join(path, part)
    try {
      await mkdir(path)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
    }
    const info = await lstat(path),
      rel = relative(base, await realpath(path))
    if (
      !info.isDirectory() ||
      info.isSymbolicLink() ||
      rel.startsWith('..' + sep) ||
      rel === '..' ||
      isAbsolute(rel)
    )
      throw Error('access')
  }
  return path
}
export async function writeUnique(file: string, raw: Buffer) {
  const temp = join(dirname(file), '.' + randomUUID() + '.tmp')
  const h = await open(temp, 'wx')
  try {
    try {
      await h.writeFile(raw)
      await h.sync()
    } finally {
      await h.close()
    }
    if (!(await readFile(temp)).equals(raw)) throw Error('storage')
    try {
      await link(temp, file)
    } catch (e) {
      if (!['ENOTSUP', 'EPERM', 'ENOSYS', 'EINVAL'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e
      await copyFile(temp, file, constants.COPYFILE_EXCL)
    }
  } finally {
    await unlink(temp).catch(() => {})
  }
}
export async function readImage(file: string) {
  const s = await lstat(file)
  if (!s.isFile() || s.isSymbolicLink() || s.size > 40 * 1024 * 1024) throw Error('size')
  const data = await readFile(file)
  header(data)
  return data
}
export function parts(j: Job) {
  return [
    'Generated',
    'Images',
    hash(j.project).slice(0, 16),
    'Chapter_' + pad(j.chapterNo),
    'Scene_' + pad(j.sceneNo),
    'Shot_' + pad(j.shotNo)
  ]
}
export async function store(
  root: string,
  j: Job,
  image: Awaited<ReturnType<typeof finish>>,
  ms: number,
  serverVersion: string,
  peak: number | null
) {
  const p = j.settings,
    dir = await inside(root, parts(j)),
    name = 'v' + j.revision + '_' + j.id + '.' + p.format
  const file = join(dir, name)
  await space(dir, image.data.length)
  const card = result.parse({
    id: randomUUID(),
    job: j.id,
    media: randomUUID(),
    width: image.width,
    height: image.height,
    originalWidth: image.originalWidth,
    originalHeight: image.originalHeight,
    bytes: image.data.length,
    at: Date.now(),
    ms,
    hash: image.hash,
    visual: image.visual,
    flags: image.flags,
    serverVersion,
    reportedCost: null,
    peak,
    status: 'Review',
    locked: false,
    star: false,
    repeat: false,
    rating: 0,
    tags: [],
    notes: '',
    checks: []
  })
  await writeUnique(file, image.data)
  return { file, card }
}
export async function resize(ff: string | undefined, raw: Buffer, j: Job, signal: AbortSignal) {
  if (!ff) throw Error('ffmpeg')
  const p = j.settings,
    { width, height } = header(raw)
  const box = placement(p, width, height),
    tmp = await mkdtemp(join(tmpdir(), 'BaraResize-')),
    input = join(tmp, 'source.png'),
    output = join(tmp, 'result.png')
  try {
    await writeFile(input, raw, { flag: 'wx' })
    const w = p.fit === 'Original' ? width : p.width,
      h = p.fit === 'Original' ? height : p.height
    if (box.w * box.h > 30000000) throw Error('resolution')
    const filters = ['scale=' + box.w + ':' + box.h + ':flags=' + p.method]
    if (box.w > w || box.h > h)
      filters.push(
        'crop=' +
          Math.min(w, box.w) +
          ':' +
          Math.min(h, box.h) +
          ':' +
          Math.max(0, -box.left) +
          ':' +
          Math.max(0, -box.top)
      )
    if (box.w < w || box.h < h)
      filters.push('pad=' + w + ':' + h + ':' + Math.max(0, box.left) + ':' + Math.max(0, box.top))
    if (p.smooth) filters.push('hqdn3d=' + p.smooth * 5)
    if (p.sharp) filters.push('unsharp=5:5:' + p.sharp * 1.5)
    await run(
      ff,
      [
        '-v',
        'error',
        '-nostdin',
        '-protocol_whitelist',
        'file',
        '-i',
        input,
        '-vf',
        filters.join(','),
        '-frames:v',
        '1',
        '-n',
        output
      ],
      { signal, timeout: 90000 }
    )
    return await readImage(output)
  } finally {
    await unlink(input).catch(() => {})
    await unlink(output).catch(() => {})
    await import('node:fs/promises').then((m) => m.rmdir(tmp)).catch(() => {})
  }
}
const receipt = z.strictObject({
  job,
  file: z.string().optional(),
  card: result.optional(),
  owner: z.string()
})
export type Receipt = z.infer<typeof receipt>
export class Journal {
  constructor(
    private root: string,
    private path: string,
    readonly project: string
  ) {}
  private get dir() {
    return join(this.root, hash([this.path, this.project].join('\n')))
  }
  private get owner() {
    return hash(resolve(this.path))
  }
  async read(id: string) {
    const name = join(this.dir, z.uuid().parse(id) + '.json')
    let text: string
    try {
      if ((await stat(name)).size > 4000000) throw Error('size')
      text = await readFile(name, 'utf8')
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return
      throw e
    }
    const r = receipt.parse(JSON.parse(text))
    if (r.job.project !== this.project || r.job.id !== id || r.owner !== this.owner) throw Error('access')
    return r
  }
  async save(j: Job, file?: string, card?: Result) {
    await writeIndex(join(this.dir, z.uuid().parse(j.id) + '.json'), {
      owner: this.owner,
      job: j,
      file,
      card
    })
  }
  async list() {
    const files = await readdir(this.dir).catch(() => [] as string[])
    const list: Job[] = []
    for (const f of files.slice(-4000)) {
      if (!f.endsWith('.json')) continue
      const r = await this.read(f.slice(0, -5)).catch(() => undefined)
      if (r) list.push(r.job)
    }
    return list
  }
}
