import { constants } from 'node:fs'
import { mkdtemp, copyFile, lstat, stat, realpath } from 'node:fs/promises'
import { join, basename, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { examples } from '../../shared/starters'
import { bounded, decode, keyOf, ProjectError, safeDirectory } from './files'
import type { ProjectFiles } from './history'

export async function installExample(source: string, id: string, chosen: string, files: ProjectFiles) {
  if (!examples.some((name) => id === name)) throw new ProjectError('invalid')
  const folder = resolve(source, id)
  const input = async (file: string) => {
    const path = join(folder, file)
    if (keyOf(await realpath(path)) !== keyOf(path) || !(await lstat(path)).isFile())
      throw new ProjectError('access')
    return path
  }
  const p = decode(await bounded(await input(id + '.barastudio')))
  if (p.mediaAssets.length > 24) throw new ProjectError('invalid')
  const media = await Promise.all(
    p.mediaAssets.map(async (a) => {
      const name = basename(a.absolutePath)
      if (!/^[a-zA-Z0-9_-]{1,60}\.(png|mp4|wav)$/.test(name)) throw new ProjectError('invalid')
      return { a, name, from: await input(join('Media', name)) }
    })
  )
  await safeDirectory(chosen)
  const root = await mkdtemp(join(chosen, 'BARA-' + id + '-'))
  await safeDirectory(join(root, 'Media'))
  p.id = randomUUID()
  for (const { a, name, from } of media) {
    const dst = join(root, 'Media', name)
    await copyFile(from, dst, constants.COPYFILE_EXCL)
    a.absolutePath = dst
    a.modifiedAt = (await stat(dst)).mtime.toISOString()
  }
  const path = join(root, id + '.barastudio')
  return { path, project: await files.save(path, p, false) }
}
