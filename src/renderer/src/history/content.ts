import { custom, reference } from '../../../shared/color/model'
import { clipSchema, projectSchema, type Project } from '../../../shared/project'
import { verifyLane } from '../timeline/ranges'

// Only immutable, validated project data is retained. Shared subtrees are visited once.
const measured = new WeakMap<object, number>()
const validated = new WeakSet<Project>()
export function measure(value: unknown): number {
  if (value == null) return 4
  if (typeof value === 'string') return 16 + value.length * 2
  if (typeof value === 'boolean' || typeof value === 'number') return 8
  if (typeof value !== 'object') throw Error('historyError')
  const cached = measured.get(value)
  if (cached !== undefined) return cached
  const list = Array.isArray(value)
  if (!list && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)
    throw Error('historyError')
  let size = 48
  for (const [key, child] of Object.entries(value)) {
    if (
      /^(api[_-]?key|access[_-]?token|auth[_-]?token|password|authorization|__proto__)$/i.test(key) ||
      (typeof child === 'string' &&
        /^(blob:|data:(?:video|audio|image)\/)/i.test(child) &&
        !(key === 'preview' && (reference.safeParse(value).success || custom.safeParse(value).success)))
    )
      throw Error('historyError')
    size += (list ? 8 : 16 + key.length * 2) + measure(child)
  }
  Object.freeze(value)
  measured.set(value, size)
  return size
}
function sameFields(a: object, b: object, skip: string) {
  const x = a as Record<string, unknown>,
    y = b as Record<string, unknown>
  return (
    Object.keys(x).length === Object.keys(y).length &&
    Object.keys(x).every(
      (k) =>
        k === skip ||
        (Object.hasOwn(y, k) &&
          (y[k] === x[k] ||
            (k === 'updatedAt' &&
              typeof x[k] === 'string' &&
              new Date(x[k] as string).toISOString() === x[k])))
    )
  )
}
// Restrict the fast path to immutable, fixed-membership edits. All other changes use full schema validation.
function changedClips(previous: Project, p: Project) {
  if (
    !validated.has(previous) ||
    !sameFields(p, previous, 'sequences') ||
    p.sequences.length !== previous.sequences.length
  )
    return false
  for (const [i, s] of p.sequences.entries()) {
    const old = previous.sequences[i]
    if (old === s) continue
    if (!sameFields(s, old, 'tracks') || s.tracks.length !== old.tracks.length || s.instances?.length)
      return false
    for (const [j, t] of s.tracks.entries()) {
      const prior = old.tracks[j]
      if (t === prior) continue
      if (!sameFields(t, prior, 'clips') || t.clips.length !== prior.clips.length || t.kind === 'audio')
        return false
      for (const [n, c] of t.clips.entries()) {
        const b = prior.clips[n]
        if (c === b) continue
        if (
          b.id !== c.id ||
          b.assetId !== c.assetId ||
          b.trackId !== c.trackId ||
          b.type !== c.type ||
          b.linkedGroupId !== c.linkedGroupId ||
          b.camera !== c.camera ||
          !clipSchema.safeParse(c).success
        )
          return false
      }
      verifyLane(t.clips, s.settings ?? p.settings)
    }
  }
  return true
}
export function validate(p: Project, previous?: Project) {
  if (validated.has(p)) return
  if (previous && changedClips(previous, p)) {
    measure(p)
    validated.add(p)
    return
  }
  if (!projectSchema.safeParse(p).success) throw Error('historyError')
  for (const seq of p.sequences) {
    const links = new Map<string, number>()
    for (const t of seq.tracks) {
      verifyLane(t.clips, seq.settings ?? p.settings)
      for (const c of t.clips)
        if (c.linkedGroupId) links.set(c.linkedGroupId, 1 + (links.get(c.linkedGroupId) ?? 0))
    }
    if ([...links.values()].includes(1)) throw Error('historyError')
  }
  measure(p)
  validated.add(p)
}
const record = (value: object) => value as Record<string, unknown>
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
    return false
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => equal(v, b[i]))
  const x = record(a),
    y = record(b)
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every(
    (k) => k === 'updatedAt' || equal(x[k], y[k])
  )
}
// Count new containers plus changed values on both sides. Inserts and reorders
// retain the original objects, even where their array positions have moved.
function retained(a: unknown, b: unknown): number {
  if (a === b) return 0
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return measure(a)
  if (Array.isArray(a) && Array.isArray(b)) {
    const other = new Set(b)
    let n = 48 + 8 * a.length
    for (let i = 0; i < a.length; i++)
      if (!other.has(a[i])) n += a[i]?.id && a[i].id === b[i]?.id ? retained(a[i], b[i]) : measure(a[i])
    return n
  }
  return Object.entries(a).reduce((n, [k, v]) => n + 16 + k.length * 2 + retained(v, record(b)[k]), 48)
}
export function impact(before: Project, after: Project) {
  const tracks = new Set<string>(),
    clips = new Set<string>(),
    assets = new Set<string>()
  let name = ''
  function changed<T extends { id: string }>(a: T[], b: T[], visit: (item: T, old?: T) => void) {
    if (a === b) return
    const map = new Map(b.map((item) => [item.id, item]))
    for (const item of a) if (map.get(item.id) !== item) visit(item, map.get(item.id))
  }
  for (const [a, b] of [
    [after, before],
    [before, after]
  ]) {
    changed(a.mediaAssets, b.mediaAssets, (item) => {
      assets.add(item.id)
      name ||= item.name
    })
    changed(a.sequences, b.sequences, (s, old) =>
      changed(s.tracks, old?.tracks ?? [], (track, prior) => {
        tracks.add(track.id)
        changed(track.clips, prior?.clips ?? [], (c) => {
          clips.add(c.id)
          name ||= c.name
        })
      })
    )
  }
  return {
    tracks: [...tracks],
    clips: [...clips],
    assets: [...assets],
    name,
    delta: retained(before, after) + retained(after, before)
  }
}
