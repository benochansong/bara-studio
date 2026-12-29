import { constants } from 'node:fs'
import { copyFile, mkdir, mkdtemp, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import type { Charge } from '../../shared/ai/cloud'
import type { Request } from '../../shared/production/ipc'
import { reports } from '../../shared/production/reports'
import { encode, rebase } from '../services/files'
import type { MediaSession } from '../media/session'
export async function bundle(
  dir: string,
  q: Request,
  media: Pick<MediaSession, 'source'>,
  charges: Charge[],
  video?: string
) {
  const target = await mkdtemp(join(dir, 'BARA_Production-'))
  const p = { ...q.project, mediaAssets: [...q.project.mediaAssets] },
    include = q.include
  let files = 0,
    skipped = 0
  async function file(name: string, value: string) {
    const path = join(target, name)
    await mkdir(dirname(path), { recursive: true })
    await writeFile(path, value, { flag: 'wx' })
    files++
  }
  if (include.includes('Media')) {
    const dest = join(target, 'Project', 'Media')
    await mkdir(dest, { recursive: true })
    for (const [i, entry] of p.mediaAssets.entries()) {
      const { path, asset } = await media.source(entry.id)
      // Reuse only Main-authorized originals. Never derive paths from renderer strings.
      if (
        asset.source.type !== 'local' ||
        p.ai?.stock?.records.some((x) => x.media === entry.id && x.provider !== 'Local') ||
        asset.type !== entry.type
      ) {
        skipped++
        continue
      }
      const name = String(i + 1).padStart(5, '0') + extname(path),
        next = join(dest, name)
      await copyFile(path, next, constants.COPYFILE_EXCL)
      const saved = await stat(next)
      if (!saved.size || saved.size !== (await stat(path)).size) throw Error('copy')
      p.mediaAssets[i] = {
        ...entry,
        absolutePath: next,
        bytes: saved.size,
        modifiedAt: saved.mtime.toISOString(),
        relativePath: join('Media', name)
      }
      files++
    }
  }
  if (include.includes('Final_Video')) {
    if (video) {
      await mkdir(join(target, 'Final_Video'))
      await copyFile(video, join(target, 'Final_Video', basename(video)), constants.COPYFILE_EXCL)
      files++
    } else skipped++
  }
  for (const [name, value] of reports(p, include, charges)) await file(name, value)
  if (include.includes('Project')) {
    const project = 'Project/Project.barastudio'
    await file(project, encode(rebase(p, join(target, project))))
  }
  if (!files) throw Error('empty')
  return { files, skipped, folder: target }
}
