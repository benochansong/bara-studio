import { randomUUID } from 'node:crypto'
import { join, dirname } from 'node:path'
import { projectSchema, type Project } from '../../shared/project'
import { register, stale, recover } from '../../shared/imageGen/plan'
import type { Job } from '../../shared/imageGen/model'
import { Journal, parts } from '../imageGen/storage'
import { inspectMedia } from '../media/analysis'
import { keyOf } from '../services/files'
import { regular } from './disk'
import { fingerprint } from '../proxy/library'

const inputs = (j: Job) => JSON.stringify({ ...j, phase: '', updated: 0, remote: '', reason: '' })

// Unfinished work can have advanced since the last snapshot. Check the
// existing per-job receipt before making a queue available under another ID.
export async function projectCopy(
  source: Project,
  origin?: { path: string; home: string; grants: string[] }
) {
  const id = randomUUID()
  let p = source
  const lib = p.ai?.images
  if (!lib) return { ...p, id, updatedAt: new Date().toISOString() }
  const journal = origin && new Journal(join(origin.home, 'ImageHistory'), origin.path, p.id)
  const allowed = new Set(origin?.grants.map(keyOf))
  const done = new Set(lib.results.map((x) => x.job))
  const phases = new Map<string, Job['phase']>()
  for (const j of lib.jobs) {
    if (j.project !== source.id || done.has(j.id) || j.phase === 'Cancelled') continue
    const saved = await journal?.read(j.id).catch(() => undefined)
    if (saved && inputs(saved.job) === inputs(j) && !stale(source, j)) {
      if (
        saved.job.phase === 'Queued' &&
        j.phase === 'Queued' &&
        !saved.job.remote &&
        !saved.card &&
        !j.remote
      )
        continue
      const { card, file } = saved
      if (
        card &&
        file &&
        card.job === j.id &&
        saved.job.phase === 'Review' &&
        origin &&
        allowed.has(keyOf(file)) &&
        file ===
          join(dirname(origin.path), ...parts(j), 'v' + j.revision + '_' + j.id + '.' + j.settings.format)
      ) {
        try {
          const stat = await regular(file)
          if (stat.size !== card.bytes || stat.size > 40 * 1048576 || (await fingerprint(file)) !== card.hash)
            throw Error()
          const asset = await inspectMedia(file)
          if (
            asset.type !== 'image' ||
            asset.preview === 'unsupported' ||
            p.mediaAssets.some((a) => a.id === card.media && a.absolutePath !== file)
          )
            throw Error()
          p = register(p, saved.job, {
            asset: {
              ...asset,
              id: card.media,
              source: {
                type: 'aiGenerated',
                url: '',
                creator: 'BARA STUDIO',
                usage: 'Review rights before publication'
              }
            },
            result: card
          })
          continue
        } catch {
          /* Do not submit an uncertain job again. */
        }
      }
    }
    phases.set(j.id, j.phase === 'Queued' || j.phase === 'Review' || j.remote ? 'Unknown' : recover(j).phase)
  }
  const images = p.ai!.images!
  const jobs = images.jobs.map((j) =>
    j.project !== source.id ? j : { ...j, project: id, phase: phases.get(j.id) ?? j.phase }
  )
  return projectSchema.parse({
    ...p,
    id,
    updatedAt: new Date().toISOString(),
    ai: { ...p.ai!, images: { ...images, jobs } }
  })
}
