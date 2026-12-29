import { opendir, lstat, copyFile, stat, realpath } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { basename, join, dirname, parse } from 'node:path'
import type { Candidate, Collision } from '../../shared/media'
import type { MediaAsset } from '../../shared/project'
import { keyOf, mediaType, safeDirectory, ProjectError, localPath } from '../services/files'

export type Entry = Candidate & { path: string }
export async function discover(
  paths: string[],
  signal: AbortSignal,
  progress: (n: number) => void,
  recursive = true
) {
  const entries: Entry[] = [],
    seen = new Set<string>()
  async function visit(path: string, folders: string[]) {
    if (signal.aborted) return
    if (entries.length >= 50000) throw new ProjectError('tooLarge')
    const entry = { token: randomUUID(), path, folders, name: basename(path), bytes: 0 }
    try {
      if (!localPath(path) || folders.length > 48) throw Error()
      const info = await lstat(path)
      if (info.isSymbolicLink()) throw Error()
      if (info.isDirectory()) {
        if (!recursive && folders.length) return
        const resolved = keyOf(await realpath(path))
        if (seen.has(resolved) || resolved !== keyOf(path)) return
        seen.add(resolved)
        const dir = await opendir(path)
        for await (const child of dir) {
          if (signal.aborted) break
          if (!child.isSymbolicLink()) await visit(join(path, child.name), [...folders, basename(path)])
        }
      } else if (info.isFile()) {
        const type = mediaType(path)
        entries.push({
          ...entry,
          bytes: info.size,
          type,
          problem: !type ? 'unsupported' : info.size === 0 ? 'invalidMedia' : undefined
        })
      }
    } catch (e) {
      if (e instanceof ProjectError) throw e
      entries.push({ ...entry, problem: 'access' })
    }
    if (entries.length % 50 === 0) progress(entries.length)
  }
  for (const path of paths) await visit(path, [])
  return entries
}
export async function copySource(a: MediaAsset, projectPath: string, collision: Collision) {
  if (!projectPath) throw new ProjectError('access')
  const root = dirname(projectPath)
  const dir =
    a.type === 'subtitle'
      ? join(root, 'Subtitles')
      : join(root, 'Media', { audio: 'Audio', image: 'Images', video: 'Videos' }[a.type])
  if (a.type !== 'subtitle') await safeDirectory(join(root, 'Media'))
  await safeDirectory(dir)
  const { name, ext } = parse(a.originalName)
  for (let n = 0; n < 10000; n++) {
    const dest = join(dir, n ? name + ' (' + n + ')' + ext : a.originalName)
    try {
      await copyFile(a.absolutePath, dest, constants.COPYFILE_EXCL)
      if ((await stat(dest)).size !== a.bytes) throw Error('Copy incomplete')
      return dest
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
      if (collision !== 'autoRename') return null
    }
  }
  throw new ProjectError('saveFailed')
}
