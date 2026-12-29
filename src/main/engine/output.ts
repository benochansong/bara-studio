import {
  access,
  stat,
  lstat,
  mkdir,
  readFile,
  writeFile,
  readdir,
  rename,
  unlink,
  link,
  statfs,
  rmdir,
  realpath,
  copyFile
} from 'node:fs/promises'
import { join, resolve, dirname, basename, extname } from 'node:path'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { Fault } from './runner'
import type { Options } from '../../shared/engine'
export const exists = async (p: string) =>
  lstat(p).then(
    () => true,
    (e: NodeJS.ErrnoException) => {
      if (e.code !== 'ENOENT') throw e
      return false
    }
  )
export const fresh = async (p: string) => {
  const s = await lstat(p)
  if (!s.isFile() || !s.size || s.isSymbolicLink()) throw new Fault('validation')
  return s
}
const key = (p: string) => resolve(p).toLowerCase()
export async function destination(
  dir: string,
  o: Options,
  inputs: string[],
  confirm: (p: string) => Promise<boolean>,
  estimate = 0,
  serial = false
) {
  const folder = await realpath(dir)
  if (folder.startsWith('\\\\')) throw new Fault('access')
  await access(folder, constants.W_OK)
  const disk = await statfs(folder)
  if (disk.bavail * disk.bsize < Math.max(1024 * 1024, estimate)) throw new Fault('disk')
  const name = join(folder, o.name + '.' + o.format)
  let file = name
  for (let i = 2; i < 10000; i++) {
    if (inputs.some((f) => key(f) === key(file))) throw new Fault('original')
    if (!(await exists(file))) return { file }
    if (o.collision === 'stop') throw new Fault('collision')
    if (o.collision === 'replace') {
      const old = await lstat(file)
      if (!old.isFile() || old.isSymbolicLink() || old.nlink > 1 || !(await confirm(file)))
        throw new Fault('collision')
      return { file, old }
    }
    file = join(
      folder,
      o.name + (serial ? '_' + String(i - 1).padStart(3, '0') : ' (' + i + ')') + '.' + o.format
    )
  }
  throw new Fault('collision')
}
export async function commit(temp: string, target: Awaited<ReturnType<typeof destination>>) {
  const { file, old } = target
  if (old) {
    const s = await lstat(file)
    if (s.ino !== old.ino || s.mtimeMs !== old.mtimeMs || s.size !== old.size || !s.isFile() || s.nlink > 1)
      throw new Fault('collision')
    await rename(temp, file)
  } else {
    try {
      await link(temp, file)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new Fault('collision')
      await copyFile(temp, file, constants.COPYFILE_EXCL)
    }
  }
}
const owned =
  /^(?:part(?:_\d{6})?\.[a-z0-9]+|stats[-.\w]*|tempo\d+_\d+\.wav|mix\d+\.wav|segment\d+\.mkv|list.txt|graph.txt|pass\d+\.txt|test\w+\.mkv)$/
export async function cleanup(work: string) {
  if (!/^\.bara-[a-f0-9-]{36}$/.test(basename(work)) || (await lstat(work)).isSymbolicLink())
    throw new Fault('cleanup')
  for (const f of await readdir(work, { withFileTypes: true }))
    if (f.isFile() && owned.test(f.name)) await unlink(join(work, f.name))
  await rmdir(work)
}
export async function workspace(dir: string, journal: string) {
  const id = randomUUID(),
    work = join(dir, '.bara-' + id)
  await mkdir(journal, { recursive: true })
  const record = join(journal, id + '.json')
  await mkdir(work)
  await writeFile(record, JSON.stringify({ work, pid: process.pid }), { flag: 'wx' })
  return {
    work,
    clean: async () => {
      await cleanup(work)
      await unlink(record)
    }
  }
}
export async function reclaim(journal: string) {
  for (const f of await readdir(journal).catch(() => [])) {
    if (!/^[0-9a-f-]{36}\.json$/.test(f)) continue
    try {
      const record = join(journal, f),
        { work, pid } = JSON.parse(await readFile(record, 'utf8'))
      if (!Number.isSafeInteger(pid) || pid <= 0 || basename(work) !== '.bara-' + f.slice(0, -5)) continue
      try {
        process.kill(pid, 0)
        continue
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ESRCH') continue
      }
      if (await exists(work)) {
        if (key(await realpath(dirname(work))) !== key(dirname(work))) continue
        await cleanup(work)
      }
      await unlink(record)
    } catch {
      /* Leave unknown or locked files alone. */
    }
  }
}
export async function cacheUsage(folder: string, remove = false, keep = new Set<string>()) {
  let bytes = 0
  for (const file of await readdir(folder, { withFileTypes: true }).catch(() => [])) {
    if (!file.isFile() || !/^([a-f0-9]{64}|[a-f0-9-]{36})\.(jpg|png|mp4|webm|json)$/.test(file.name)) continue
    const p = join(folder, file.name)
    if (remove && !keep.has(p)) await unlink(p).catch(() => {})
    bytes += await stat(p).then(
      (s) => s.size,
      () => 0
    )
  }
  return bytes
}
export const part = (work: string, format: string) => join(work, 'part.' + format)
export const withNumber = (file: string, n: number) =>
  file.slice(0, -extname(file).length) + '_' + String(n).padStart(6, '0') + extname(file)
