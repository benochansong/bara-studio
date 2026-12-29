import { randomUUID } from 'node:crypto'
import { statfs } from 'node:fs/promises'
import { active, contentLength, projectSchema, sequenceSettings, type Project } from '../../shared/project'
import { changes } from '../../shared/large/recovery'
import { replay } from '../../shared/recovery/delta'
import {
  delivery,
  entry,
  patch,
  type Internal,
  type Save,
  type Entry,
  type Item,
  type Policy
} from '../../shared/recovery/model'
import { atomic, bounded, maxSize } from '../services/files'
import { file, pack, unpack, read, hash, drop, scan } from './disk'

function secrets(key: string, value: unknown) {
  if (
    /^(?:api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|password|private[_-]?key|client[_-]?secret|__proto__|constructor|prototype)$/i.test(
      key
    ) ||
    (typeof value === 'string' &&
      /(?:\bBearer\s+[A-Za-z0-9._-]{10,}|\bsk-[a-zA-Z0-9_-]{24,}|[?&](?:access_token|api_key|signature)=)/i.test(
        value
      ))
  )
    throw Error('invalid')
  return value
}
function validate(data: unknown): Project {
  const p = projectSchema.parse(data)
  for (const s of p.sequences) {
    const cues = new Set<string>()
    for (const t of s.captions?.tracks ?? []) {
      if (t.sequenceId !== s.id) throw Error('invalid')
      for (const c of t.cues) {
        if (cues.has(c.id) || c.endFrame <= c.startFrame || c.trackId !== t.id) throw Error('invalid')
        cues.add(c.id)
      }
    }
  }
  return p
}
// A cached signature covers all ancestor headers and payload checksums. Always
// reread the chain from disk, including the checksums, before appending a patch.
const checked = new Map<string, string>()
function trust(id: string, signature: string) {
  if (checked.size >= 256) checked.delete(checked.keys().next().value!)
  checked.set(id, signature)
}
async function chainAt(root: string, id: string, append = false) {
  const seen = new Set<string>()
  const chain: Awaited<ReturnType<typeof read>>[] = []
  for (let k: string | null = id; k;) {
    if (seen.has(k) || seen.size > 50) throw Error('invalid')
    seen.add(k)
    const r = await read(root, k)
    chain.unshift(r)
    k = r.meta.base
  }
  let doc: unknown
  let signature = ''
  let prior: Entry | undefined
  for (const { meta: m, body } of chain) {
    const c = changes.parse(body.changes)
    if (c.state !== m.state || c.revision !== m.revision) throw Error('invalid')
    if (prior) {
      if (
        m.session !== prior.session ||
        m.instance !== prior.instance ||
        m.projectId !== prior.projectId ||
        m.sequence !== prior.sequence + 1 ||
        m.depth !== prior.depth + 1 ||
        m.base !== prior.id ||
        m.baseRevision !== prior.revision ||
        m.revision <= prior.revision
      )
        throw Error('invalid')
      replay(doc, patch.parse(body.delta))
    } else {
      if (m.depth !== 0 || m.base || m.baseRevision !== null) throw Error('invalid')
      doc = body.project
    }
    if (!doc || typeof doc !== 'object' || !('id' in doc) || doc.id !== m.projectId) throw Error('invalid')
    signature = hash(signature + JSON.stringify(m))
    if (checked.get(m.id) !== signature || (!append && m.id === id)) {
      const project = validate(doc)
      if (Buffer.byteLength(JSON.stringify(project, secrets)) > maxSize) throw Error('invalid')
      doc = project
      trust(m.id, signature)
    }
    prior = m
  }
  return {
    project: doc as Project,
    meta: chain.at(-1)!.meta,
    original: String(chain[0].body.original ?? ''),
    delivery: delivery.optional().parse(chain[0].body.delivery),
    signature
  }
}
export function restore(root: string, id: string) {
  return chainAt(root, id)
}
export function keepSet(items: Item[], prefs: Policy, now: number) {
  const hold = new Set<string>(),
    daily = new Set<string>(),
    weekly = new Set<string>(),
    counts = new Map<string, number>()
  const byId = new Map(items.map((x) => [x.id, x]))
  let bytes = 0
  function retain(row: Item) {
    let cur: Item | undefined = row
    while (cur && !hold.has(cur.id)) {
      hold.add(cur.id)
      bytes += cur.bytes
      cur = cur.base ? byId.get(cur.base) : undefined
    }
  }
  for (const item of items)
    if (
      item.pinned ||
      item.live ||
      item.interrupted ||
      item.broken ||
      item.reason === 'checkpoint' ||
      item.reason === 'restore'
    )
      retain(item)
  for (const item of items) {
    const k = item.projectId,
      n = counts.get(k) ?? 0,
      age = (now - item.created) / 86400000
    const day = k + '-' + Math.floor(item.created / 86400000),
      week = k + '-' + Math.floor(item.created / 604800000)
    if (
      !n ||
      age < 1 ||
      (bytes < prefs.gib * 1073741824 &&
        age <= prefs.days &&
        (n < prefs.keep || (age < 7 && !daily.has(day)) || (age < 28 && !weekly.has(week))))
    )
      retain(item)
    daily.add(day)
    weekly.add(week)
    counts.set(k, n + 1)
  }
  return hold
}
export async function prune(root: string, ctx: Internal, prefs: Policy) {
  const { items, health } = await scan(root, ctx.live, ctx.unclean)
  if (health.damaged || items.some((x) => x.broken)) return 0
  const held = keepSet(items, prefs, ctx.time)
  const checked = new Set<string>()
  for (const row of items)
    if (!checked.has(row.projectId)) {
      await restore(root, row.id)
      checked.add(row.projectId)
    }
  let removed = 0
  for (const i of items)
    if (!held.has(i.id)) {
      await drop(root, i.id)
      removed++
    }
  return removed
}
export async function save(root: string, q: Save, ctx: Internal) {
  let priorSignature = ''
  let previous: Entry | undefined, doc: unknown
  if (q.base) {
    let before
    try {
      before = await chainAt(root, q.base, true)
      priorSignature = before.signature
    } catch {
      throw Error('base')
    }
    previous = before.meta
    if (
      previous.session !== q.session ||
      previous.instance !== ctx.instance ||
      previous.revision >= q.changes.revision
    )
      throw Error('base')
    doc = q.delta ? replay(before.project, q.delta) : q.project
  } else if (q.serialized !== undefined) {
    if (q.project || q.delta || Buffer.byteLength(q.serialized) > maxSize) throw Error('invalid')
    doc = JSON.parse(q.serialized)
  } else doc = q.project
  const p = validate(doc)
  if (previous && previous.projectId !== p.id) throw Error('base')
  const raw = JSON.stringify(p)
  if (Buffer.byteLength(raw) > maxSize - 1024) throw Error('space')
  const settings = q.settings
  const journal = !!(
    q.kind === 'auto' &&
    settings.incremental &&
    previous &&
    q.delta &&
    previous.depth < settings.steps &&
    ctx.time - previous.fullAt < settings.minutes * 60000 &&
    Buffer.byteLength(JSON.stringify(q.delta)) < Math.min(4 * 1048576, raw.length * 0.65)
  )
  const body = JSON.stringify(
    journal
      ? { changes: q.changes, delta: q.delta }
      : { changes: q.changes, original: ctx.original, project: p, delivery: q.delivery },
    secrets
  )
  const bytes = Buffer.byteLength(body)
  const { frameRate: r } = sequenceSettings(p)
  const m = entry.parse({
    schemaVersion: 1,
    id: randomUUID(),
    projectId: p.id,
    session: q.session,
    instance: ctx.instance,
    sequence: (previous?.sequence ?? 0) + 1,
    revision: q.changes.revision,
    state: q.changes.state,
    created: ctx.time,
    reason: q.kind,
    base: journal ? previous!.id : null,
    baseRevision: journal ? previous!.revision : null,
    depth: journal ? previous!.depth + 1 : 0,
    fullAt: journal ? previous!.fullAt : ctx.time,
    bytes,
    name: p.name,
    duration: (contentLength(active(p)) * r.den) / r.num,
    sequences: p.sequences.length,
    clips: p.sequences.reduce((n, s) => n + s.tracks.reduce((v, t) => v + t.clips.length, 0), 0),
    cues: p.sequences.reduce(
      (n, s) => n + (s.captions?.tracks.reduce((v, t) => v + t.cues.length, 0) ?? 0),
      0
    ),
    media: p.mediaAssets.length,
    images: p.mediaAssets.filter((a) => a.type === 'image').length,
    audio: p.mediaAssets.filter((a) => a.type === 'audio').length,
    checksum: hash(body),
    jobs: ctx.jobs,
    changed: q.delta?.length ?? q.changes.dirtyEntities.length,
    added: q.delta?.filter((x) => x.value !== undefined && x.path.at(-1) === 'id').length ?? 0,
    removed: q.delta?.filter((x) => x.remove).length ?? 0
  })
  const data = pack(m, body),
    path = file(root, m.id)
  const s = await statfs(root)
  if (s.bavail * s.bsize < Buffer.byteLength(data) * 2 + 1048576 || Buffer.byteLength(data) > maxSize)
    throw Error('space')
  await atomic(path, data, unpack, false)
  if ((await bounded(path)) !== data) throw Error('invalid')
  trust(m.id, hash((journal ? priorSignature : '') + JSON.stringify(m)))
  return m
}
