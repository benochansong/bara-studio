import { rescue } from './temporary'
import { stat } from 'node:fs/promises'
import { type Internal, type Reply, type Report } from '../../shared/recovery/model'
import { location, mark, migrate, scan, drop } from './disk'
import { save, prune, restore } from './vault'
import { localPath } from '../services/files'
import { reviewImages } from './artifacts'
export { fingerprint } from '../proxy/library'
export async function execute(home: string, ctx: Internal): Promise<Reply> {
  const q = ctx.q
  const { root, local, fallback } = await location(home, q.op === 'store' && q.kind === 'emergency')
  if (q.op === 'store') {
    if (fallback && q.base) throw Error('base')
    let point
    try {
      point = await save(root, q, ctx)
    } catch (e) {
      if (
        root === local ||
        !['space', 'EIO', 'EACCES', 'EROFS', 'ENOSPC', 'ENOENT', 'EPERM'].includes(
          (e as NodeJS.ErrnoException).code ?? (e as Error).message
        )
      )
        throw e
      if (!q.project && !q.serialized) throw Error('base')
      return {
        entry: await save(local, { ...q, kind: 'emergency', base: undefined, delta: undefined }, ctx),
        emergency: true
      }
    }
    if (!point.depth && q.kind !== 'checkpoint' && q.kind !== 'emergency')
      await prune(root, ctx, q.settings).catch(() => {})
    return { entry: point, emergency: fallback }
  }
  if (q.op === 'clean') return { removed: await prune(root, ctx, q.settings) }
  if (q.op === 'location' && ctx.destination) {
    if (fallback || ctx.live.length) throw Error('storage')
    await migrate(home, root, local, ctx.destination)
    return {}
  }
  if (q.op === 'list' && q.init) {
    await rescue(root, ctx.unclean)
    if (local !== root) await rescue(local, ctx.unclean)
  }
  const { items, health } = await scan(root, ctx.live, ctx.unclean)
  health.fallback = fallback
  const origins = new Map<string, string>()
  for (const i of items) origins.set(i.id, root)
  if (root !== local) {
    const other = await scan(local, ctx.live, ctx.unclean)
    for (const i of other.items)
      if (!origins.has(i.id)) {
        items.push(i)
        origins.set(i.id, local)
      }
    items.sort((a, b) => b.created - a.created || b.revision - a.revision || b.sequence - a.sequence)
  }
  // A completed manual save supersedes older edits in the same session.
  const saved = new Set<string>()
  for (const i of items) {
    const key = i.instance + '/' + i.session
    if (i.reason === 'manual') saved.add(key)
    if (saved.has(key)) i.interrupted = false
  }
  if (q.op === 'list') {
    if (ctx.original)
      health.source = await stat(ctx.original).then(
        (s) => (s.isFile() ? ('online' as const) : ('unavailable' as const)),
        () => 'unavailable' as const
      )
    if (q.init) {
      const verified = new Set<string>()
      for (const i of items)
        if (i.interrupted && !i.broken && !verified.has(i.session)) {
          try {
            await restore(origins.get(i.id)!, i.id)
            verified.add(i.session)
          } catch {
            i.broken = true
          }
        }
    }
    return { items, health }
  }
  if (!('id' in q)) throw Error('invalid')
  const row = items.find((i) => i.id === q.id),
    dir = origins.get(q.id)
  if (!dir || !row) throw Error('invalid')
  if (q.op === 'verify' || q.op === 'report') {
    const started = new Date().toISOString()
    const { project, meta, original, delivery } = await restore(dir, row.id)
    const offline: string[] = []
    for (const a of project.mediaAssets) {
      if (
        !localPath(a.absolutePath) ||
        !(await stat(a.absolutePath).then(
          (x) => x.isFile() && x.size === a.bytes && Math.abs(x.mtimeMs - Date.parse(a.modifiedAt)) < 2000,
          () => false
        ))
      )
        offline.push(a.id)
    }
    const images = await reviewImages(project, ctx.allowed ?? [])
    const unresolvedJobs = meta.jobs.filter((j) => j.status !== 'completed').length + images.review.length
    const report: Report = {
      status: offline.length ? 'relink' : unresolvedJobs ? 'review' : 'verified',
      started,
      finished: new Date().toISOString(),
      revision: meta.revision,
      sequences: meta.sequences,
      clips: meta.clips,
      cues: meta.cues,
      images: meta.images,
      audio: meta.audio,
      missing: offline.length,
      verifiedOutputs: images.verified.length,
      unresolvedJobs
    }
    return { report, project, offline, source: original, delivery }
  }
  if (row.live) throw Error('busy')
  if (q.op === 'mark') await mark(dir, row.id, { pinned: q.pinned, label: q.label })
  if (q.op === 'ack')
    for (const i of items)
      if (i.session === row.session && i.instance === row.instance)
        await mark(origins.get(i.id)!, i.id, { ack: true })
  if (q.op === 'remove') {
    if (row.pinned || items.some((i) => i.base === row.id) || health.damaged) throw Error('dependency')
    await drop(dir, row.id)
  }
  return {}
}
export function failure(error: unknown): Reply {
  const e = error as NodeJS.ErrnoException
  const code = e.code ?? e.message
  if (['base', 'dependency', 'busy', 'space', 'storage', 'conflict'].includes(code))
    return { error: code as Reply['error'] }
  if (code === 'ENOSPC') return { error: 'space' }
  if (['EACCES', 'EPERM', 'EROFS', 'ENOENT', 'EIO', 'EBUSY'].includes(code)) return { error: 'storage' }
  return { error: 'invalid' }
}
