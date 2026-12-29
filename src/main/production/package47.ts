import { constants } from 'node:fs'
import { copyFile, mkdir, writeFile, statfs, lstat } from 'node:fs/promises'
import { join, dirname, extname } from 'node:path'
import { decode, encode, atomic, rebase, keyOf, safeDirectory, mediaType } from '../services/files'
import type { MediaSession } from '../media/session'
import { type Project, active, contentLength } from '../../shared/project'
import { snapshot, outputKey } from '../../shared/production/pipeline'
import { gate } from '../../shared/oneclick/gate'
import { estimate } from '../../shared/oneclick/model'
import { files as shortFiles, quality as shortQuality } from '../../shared/shorts/report'
import { materials } from '../../shared/oneclick/report'
import type { Job } from '../../shared/engine'
export async function outputCheck(
  p: Project,
  root: string,
  space: (folder: string) => Promise<{ bavail: number; bsize: number }> = statfs
) {
  const c = p.ai!.production?.creator
  if (
    !c ||
    !c.request.approved ||
    (!c.request.rights && p.mediaAssets.length) ||
    c.request.productionMode === 'Planning' ||
    c.reviewed !== outputKey(p) ||
    c.revision !== c.reviewed ||
    (active(p).shorts && shortQuality(p).errors.length > 0) ||
    gate(p).blocked
  )
    throw Error('review')
  const stat = await space(root)
  if (
    stat.bavail * stat.bsize <
    estimate(c.request) + (c.request.copyMedia ? p.mediaAssets.reduce((s, a) => s + a.bytes, 0) : 0)
  )
    throw Error('disk')
}
export async function savePackage(root: string, p: Project, job: Job, media: MediaSession) {
  const c = p.ai!.production!.creator!,
    r = c.request,
    video = job.output,
    frames = contentLength(active(p))
  if (
    !video ||
    job.status !== 'completed' ||
    job.project !== p.id ||
    job.report?.productionRevision !== outputKey(p) ||
    job.report?.frames !== frames ||
    keyOf(dirname(video)) !== keyOf(join(root, '02_Video')) ||
    !job.result?.streams.some((x) => x.type === 'video' && x.codec === 'h264')
  )
    throw Error('verify')
  const stat = await lstat(video)
  if (!stat.isFile() || stat.size !== job.result.bytes) throw Error('verify')
  await safeDirectory(root)
  const file = join(root, '01_Project', p.name + '.barastudio')
  const q = structuredClone(p)
  q.ai!.production!.exported = {
    file: job.name,
    revision: outputKey(p),
    frames,
    at: job.finished ?? Date.now()
  }
  if (r.copyMedia) {
    const used = gate(q).valid
    const dir = active(p).shorts ? join(root, '01_Project', 'Media') : join(root, '09_Assets')
    await mkdir(dir, { recursive: true })
    for (const [i, a] of q.mediaAssets.entries()) {
      if (!used.has(a.id) || a.source.type !== 'local') continue
      const src = await media.source(a.id)
      if (src.asset.source.type !== 'local' || a.source.type !== 'local' || !mediaType(src.path)) continue
      const dest = join(dir, String(i + 1).padStart(4, '0') + extname(src.path).toLowerCase())
      await copyFile(src.path, dest, constants.COPYFILE_EXCL)
      a.absolutePath = dest
      a.copiedFrom = null
    }
  }
  const final = rebase(snapshot(q, [], 'export', 0, { steps: [20], start: job.created }), file)
  const files = materials(final, job.name, {
    bytes: stat.size,
    renderMs: (job.finished ?? Date.now()) - job.created,
    encoder: job.encoder,
    loudness: job.outputLoudness
  })
  if (active(final).shorts) Object.assign(files, shortFiles(final))
  for (const [name, body] of Object.entries(files)) {
    const dest = join(root, name)
    await safeDirectory(dirname(dest))
    await writeFile(dest, body, { flag: 'wx' })
  }
  await atomic(file, encode(final), decode, false)
  return [file, video]
}
