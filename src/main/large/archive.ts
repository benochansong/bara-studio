import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, mkdir, stat, statfs, writeFile } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { type Project, type MediaAsset } from '../../shared/project'
import { fingerprint } from '../proxy/library'
import {
  atomic,
  encode,
  decode,
  safeDirectory,
  keyOf,
  rebase,
  ProjectError,
  readProject,
  mediaType
} from '../services/files'
export async function collect(
  root: string,
  project: Project,
  resolve: (id: string) => Promise<{ path: string; asset: MediaAsset }>
) {
  const folder = join(root, 'BARA_Archive_' + randomUUID()),
    media = join(folder, 'Media')
  await mkdir(folder)
  await safeDirectory(media)
  const free = await statfs(media)
  if (project.mediaAssets.reduce((sum, a) => sum + a.bytes, 0) > free.bavail * free.bsize)
    throw new ProjectError('diskFull')
  const assets = [],
    files = []
  for (const [n, item] of project.mediaAssets.entries()) {
    const { asset, path } = await resolve(item.id)
    if (
      keyOf(item.absolutePath) !== keyOf(path) ||
      mediaType(path) !== item.type ||
      asset.modifiedAt !== item.modifiedAt ||
      asset.bytes !== item.bytes
    )
      throw new ProjectError('access')
    const name = String(n + 1).padStart(5, '0') + extname(path).toLowerCase()
    const target = join(media, name)
    await copyFile(path, target, constants.COPYFILE_EXCL)
    const hash = await fingerprint(target),
      info = await stat(target)
    if (info.size !== item.bytes || hash !== (await fingerprint(path))) throw new ProjectError('invalid')
    files.push({ id: item.id, file: 'Media/' + name, bytes: info.size, sha256: hash })
    assets.push({
      ...item,
      absolutePath: target,
      originalName: name,
      modifiedAt: info.mtime.toISOString(),
      copiedFrom: null,
      thumbnailKey: null
    })
  }
  const file = join(folder, 'Archive.barastudio')
  const data = encode(rebase({ ...project, mediaAssets: assets }, file))
  const check = JSON.parse(data)
  JSON.stringify(check, (key, value) => {
    if (
      /^(api[_-]?key|access[_-]?token|auth[_-]?token|password|authorization|secret|refresh[_-]?token)$/i.test(
        key
      )
    )
      throw new ProjectError('invalid')
    return value
  })
  await atomic(file, data, decode, false)
  const reopened = await readProject(file)
  if (reopened.offline.length || reopened.project.id !== project.id) throw new ProjectError('invalid')
  await writeFile(
    join(folder, 'Archive_Manifest.json'),
    JSON.stringify({ version: 1, project: project.id, sha256: await fingerprint(file), files }, null, 2),
    { flag: 'wx' }
  )
  return file
}
