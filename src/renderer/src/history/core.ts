import { active, type Project } from '../../../shared/project'
import {
  barrier,
  blank,
  commands,
  maxBytes,
  type Description,
  type Entry,
  type History,
  type Limits,
  type Selection,
  type Snapshot
} from './model'
import { equal, impact, measure, validate } from './content'

const id = () => crypto.randomUUID()
const entries = new WeakSet<Entry>(),
  snapshots = new WeakSet<Snapshot>()
const sum = (items: readonly { bytes: number }[]) => items.reduce((n, e) => n + e.bytes, 0)
function check(h: History, p: Project) {
  if (
    p.id !== h.projectId ||
    h.cursor < 0 ||
    h.cursor > h.entries.length ||
    h.currentId !== (h.cursor ? h.entries[h.cursor - 1].afterId : h.baseId)
  )
    throw Error('historyError')
}
export function prune(h: History, limits: Limits): History {
  const list = h.entries
  let from = 0,
    to = list.length,
    bytes = sum(list) + sum(h.snapshots)
  while (to > from && (to - from > limits.steps || bytes > maxBytes(limits))) {
    const removed = from < h.cursor ? list[from++] : list[--to]
    bytes -= removed.bytes
  }
  if (bytes > maxBytes(limits)) throw Error('historyLimit')
  return {
    ...h,
    entries: list.slice(from, to),
    baseId: from ? list[from - 1].afterId : h.baseId,
    cursor: h.cursor - from,
    bytes
  }
}
export function clearHistory(h: History, includeSnapshots = false): History {
  const keep = includeSnapshots ? [] : h.snapshots
  return { ...barrier(h), baseId: h.currentId, entries: [], cursor: 0, bytes: sum(keep), snapshots: keep }
}
export function record(
  h: History,
  previous: Project,
  next: Project,
  op: Description,
  limits: Limits,
  selectionBefore: Selection = blank,
  selectionAfter: Selection = selectionBefore,
  now = Date.now(),
  sourceId?: string
): History {
  check(h, previous)
  if (!commands.includes(op.type) || next.id !== h.projectId) throw Error('historyError')
  if (equal(previous, next)) return h
  validate(previous)
  validate(next, previous)
  const last = h.entries[h.cursor - 1]
  const merge = !!(
    limits.merge &&
    op.mergeKey &&
    op.mergeKey === h.mergeKey &&
    last &&
    last.type === op.type &&
    last.label === op.label &&
    last.sequenceId === next.activeSequenceId &&
    h.cursor === h.entries.length &&
    last.afterId !== h.savedId &&
    now >= last.time &&
    now - last.time <= limits.delay &&
    equal(last.selectionAfter, selectionBefore)
  )
  const before = merge ? last.before : previous
  const beforeId = merge ? last.beforeId : h.currentId
  const list = h.entries.slice(0, h.cursor - Number(merge))
  if (merge && equal(before, next))
    return prune({ ...barrier(h), entries: list, cursor: list.length, currentId: beforeId }, limits)
  const diff = impact(before, next)
  const { type, label, mergeKey, operations } = op
  const seq = active(type === 'removeSequence' ? before : next)
  const data = {
    type,
    label,
    mergeKey,
    operations,
    transactionId: op.transactionId ?? id(),
    count: op.count ?? diff.clips.length,
    name: op.name ?? diff.name,
    id: id(),
    sessionId: h.sessionId,
    projectId: h.projectId,
    sequenceId: seq.id,
    sequenceName: seq.name,
    time: now,
    beforeId,
    afterId: sourceId ?? id(),
    tracks: diff.tracks,
    clips: diff.clips,
    assets: diff.assets,
    selectionBefore: merge ? last.selectionBefore : selectionBefore,
    selectionAfter
  }
  const bytes = measure(data) + diff.delta + 128
  if (bytes + sum(h.snapshots) > maxBytes(limits)) throw Error('historyLimit')
  const entry = Object.freeze({ ...data, before, after: next, bytes })
  entries.add(entry)
  list.push(entry)
  return prune({ ...h, entries: list, cursor: list.length, currentId: entry.afterId, mergeKey }, limits)
}
// Resolve all links before returning the final root. No intermediate project is published.
export function navigate(h: History, p: Project, target: number) {
  check(h, p)
  if (!Number.isInteger(target) || target < 0 || target > h.entries.length) throw Error('historyError')
  if (target === h.cursor) return
  const forward = target > h.cursor
  let state = h.currentId,
    project = p,
    selection = blank
  for (let i = h.cursor; i !== target; i += forward ? 1 : -1) {
    const e = h.entries[forward ? i : i - 1]
    if (
      !entries.has(e) ||
      e.sessionId !== h.sessionId ||
      e.projectId !== p.id ||
      state !== (forward ? e.beforeId : e.afterId)
    )
      throw Error('historyError')
    project = forward ? e.after : e.before
    state = forward ? e.afterId : e.beforeId
    selection = forward ? e.selectionAfter : e.selectionBefore
  }
  validate(project)
  return { history: { ...barrier(h), cursor: target, currentId: state }, project, selection }
}
export function snapshot(
  h: History,
  p: Project,
  name: string,
  description: string,
  limits: Limits,
  selection = blank
): History {
  check(h, p)
  if (h.snapshots.length >= limits.maxSnapshots) throw Error('historyMax')
  if (!name.trim() || name.length > 120 || description.length > 500) throw Error('historyError')
  validate(p)
  const data = {
    id: id(),
    sessionId: h.sessionId,
    name: name.trim(),
    description,
    time: Date.now(),
    sourceId: h.currentId,
    selection,
    clips: p.sequences.reduce((n, s) => n + s.tracks.reduce((m, t) => m + t.clips.length, 0), 0)
  }
  const bytes = measure(p) + measure(data) + 64
  if (bytes + h.bytes > maxBytes(limits)) throw Error('historyLimit')
  const item = Object.freeze({ ...data, project: p, bytes })
  snapshots.add(item)
  return { ...barrier(h), bytes: h.bytes + bytes, snapshots: [...h.snapshots, item] }
}
export function updateSnapshot(
  h: History,
  item: Snapshot,
  limits: Limits,
  change?: { name: string; description: string }
): History {
  if (!snapshots.has(item) || !h.snapshots.includes(item)) throw Error('historyError')
  if (!change) return { ...h, snapshots: h.snapshots.filter((s) => s !== item), bytes: h.bytes - item.bytes }
  const name = change.name.trim(),
    description = change.description
  if (!name || name.length > 120 || description.length > 500) throw Error('historyError')
  const delta = 2 * (name.length + description.length - item.name.length - item.description.length)
  if (h.bytes + delta > maxBytes(limits)) throw Error('historyLimit')
  const copy = Object.freeze({ ...item, name, description, bytes: item.bytes + delta })
  snapshots.add(copy)
  return { ...h, bytes: h.bytes + delta, snapshots: h.snapshots.map((s) => (s === item ? copy : s)) }
}
export function restoreSnapshot(h: History, p: Project, item: Snapshot, limits: Limits, selection = blank) {
  if (!snapshots.has(item) || !h.snapshots.includes(item) || item.sessionId !== h.sessionId)
    throw Error('historyError')
  const history = record(
    h,
    p,
    item.project,
    { type: 'snapshot', label: 'historyRestore', name: item.name },
    limits,
    selection,
    item.selection,
    Date.now(),
    item.sourceId
  )
  if (history === h) return
  return { history, project: item.project, selection: item.selection }
}

export type Step = (project: Project) => Project
export type Group = Step | readonly Group[]
export function transaction(p: Project, steps: readonly Group[]) {
  validate(p)
  let operations = 0
  function apply(current: Project, group: readonly Group[]): Project {
    for (const step of group) {
      if (typeof step === 'function') {
        const next = step(current)
        if (next.id !== p.id) throw Error('historyError')
        validate(next)
        if (!equal(current, next)) operations++
        current = next
      } else current = apply(current, step)
    }
    return current
  }
  const project = apply(p, steps)
  return { project, operations }
}
