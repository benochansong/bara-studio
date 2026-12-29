import { it, expect, vi } from 'vitest'
import { active, type Project } from '../../src/shared/project'
import {
  defaults,
  startHistory,
  barrier,
  undoable,
  redoable,
  dirty,
  saved,
  type History
} from '../../src/renderer/src/history/model'
import {
  clearHistory,
  navigate,
  prune,
  record,
  snapshot,
  restoreSnapshot,
  transaction,
  updateSnapshot
} from '../../src/renderer/src/history/core'
import { type Command } from '../../src/renderer/src/timeline/commands'
import { p, added, three, clips, cmd, src, act, edit, place, cut } from './historyFixture'
import { jump, batchEdit } from '../../src/renderer/src/history/actions'
import {
  commitProject,
  modify,
  seek,
  zoomBy,
  useProjectStore as store
} from '../../src/renderer/src/stores/editor'
import { select, switchSequence, run } from '../../src/renderer/src/timeline/actions'
import { finishSave, save } from '../../src/renderer/src/features/projects'
import type { FileResult } from '../../src/shared/files'
import { handleShortcut } from '../../src/renderer/src/features/commands'
import { changeBin, createBin } from '../../src/renderer/src/features/library'

const h0 = startHistory(p)
const change = (h: History, b: Project, a: Project, key?: string, time = 1000) =>
  record(
    h,
    b,
    a,
    { type: 'project', label: 'projectSettings', mergeKey: key },
    defaults,
    undefined,
    undefined,
    time
  )
const q = { ...p, name: 'First' },
  r = { ...p, name: 'Second' }
const h1 = change(h0, p, q),
  h2 = change(h1, q, r)
const ticket = (h: History) => ({ sessionId: h.sessionId, stateId: h.currentId })
const back = navigate(h2, r, 1)!
it('starts with clean, empty, independent state', () => {
  expect(dirty(h0) || undoable(h0) || redoable(h0)).toBe(false)
  expect(h0.sessionId).not.toBe(startHistory(p).sessionId)
})
it.each([-1, 1])('rejects unavailable step %i', (n) => expect(() => navigate(h0, p, n)).toThrow())
it('records a single validated state', () => expect(h1.entries).toHaveLength(1))
it('undo restores exact root', () => expect(back.project).toBe(q))
it('redo restores exact root', () => expect(navigate(back.history, q, 2)?.project).toBe(r))
it('leaves cursor unchanged when clicking current state', () => expect(navigate(h1, q, 1)).toBeUndefined())
it('drops redo only when new edit succeeds', () => {
  expect(redoable(back.history)).toBe(true)
  expect(() => change(back.history, q, { ...q, name: '' })).toThrow()
  expect(change(back.history, q, { ...q })).toBe(back.history)
  expect(redoable(back.history)).toBe(true)
  const next = change(back.history, q, { ...p, name: 'Fork' })
  expect(redoable(next)).toBe(false)
  expect(next.currentId).not.toBe(h2.currentId)
})
it('rejects modified transaction in middle of multi-step jump before publishing', () => {
  const corrupt = { ...h2, entries: [{ ...h2.entries[0], after: p }, h2.entries[1]] }
  expect(() => navigate(corrupt, r, 0)).toThrow()
  expect(h2.cursor).toBe(2)
})
it('rejects cross-session entries and other projects', () => {
  expect(() => navigate({ ...h2, sessionId: 'foreign' }, r, 0)).toThrow()
  expect(() => change(h2, r, { ...p, id: 'other' })).toThrow()
})
it('ignores regenerated modification times', () =>
  expect(change(h0, p, { ...p, updatedAt: new Date().toISOString() })).toBe(h0))
it.each(['head', 'zoom', 'selection'] as const)('excludes %s', (key) => {
  commitProject(added)
  if (key === 'head') seek(40)
  if (key === 'zoom') zoomBy(50)
  if (key === 'selection') select([clips(added)[0].id])
  expect(store.getState().history.cursor).toBe(0)
})
it('merges repeated changes at 400 ms and reverses to the first value', () => {
  const a = change(h0, p, q, 'volume'),
    b = change(a, q, r, 'volume', 1400)
  expect(b.cursor).toBe(1)
  expect(navigate(b, r, 0)?.project).toBe(p)
  expect(change(b, r, p, 'volume', 1402).cursor).toBe(0)
})
it.each(['property', 'timeout', 'save', 'snapshot', 'explicit', 'undo'] as const)(
  'blocks merge at %s boundary',
  (key) => {
    let h = change(h0, p, q, 'pan')
    if (key === 'save') h = saved(h, ticket(h))
    if (key === 'snapshot') h = snapshot(h, q, 'cut', '', defaults)
    if (key === 'explicit') h = barrier(h)
    if (key === 'undo') h = navigate(navigate(h, q, 0)!.history, p, 1)!.history
    expect(
      change(h, q, r, key === 'property' ? 'volume' : 'pan', key === 'timeout' ? 1450 : 1010).cursor
    ).toBe(2)
  }
)
it('save point follows IDs through undo, redo and a fork', () => {
  const h = saved(h2, ticket(h1))
  expect(dirty(h)).toBe(true)
  const restored = navigate(h, r, 1)!
  expect(dirty(restored.history)).toBe(false)
  expect(dirty(navigate(restored.history, q, 2)!.history)).toBe(true)
  const fork = change(navigate(h, r, 0)!.history, p, q)
  expect(dirty(fork)).toBe(true)
})
it.each(['edit', 'undo', 'other session', 'failure', 'cancel'])(
  'handles outstanding save with %s',
  async (action) => {
    commitProject(p, 'file')
    modify(() => ({ name: q.name }))
    const a = store.getState()
    let finish!: (v: FileResult) => void
    const work = new Promise<FileResult>((resolve) => {
      finish = resolve
    })
    vi.stubGlobal('window', { studio: { project: () => work } })
    try {
      const result = save(true)
      if (action === 'edit') modify(() => ({ name: r.name }))
      if (action === 'undo') await jump(0)
      if (action === 'other session') commitProject(p, 'new')
      finish(
        action === 'failure'
          ? { issue: 'saveFailed' }
          : action === 'cancel'
            ? { cancelled: true }
            : { project: q, path: 'as' }
      )
      await result
      const now = store.getState()
      if (action === 'other session') expect(now.path).toBe('new')
      else if (action === 'failure' || action === 'cancel')
        expect(now.history.savedId).toBe(a.history.savedId)
      else {
        expect(now.history.savedId).toBe(a.history.currentId)
        expect(now.dirty).toBe(true)
        expect(now.path).toBe('as')
      }
    } finally {
      vi.unstubAllGlobals()
    }
  }
)
it('ignores a stale completion even for same document id', () => {
  commitProject(p, 'new')
  finishSave(0, { project: p, path: 'other' }, ticket(h0))
  expect(store.getState().path).toBe('new')
})
it('holds named content independently of pruning and clears', () => {
  const cap = snapshot(h1, q, 'A', 'note', defaults)
  expect(cap.currentId).toBe(h1.currentId)
  const renamed = updateSnapshot(cap, cap.snapshots[0], defaults, { name: 'B', description: 'review' })
  const h = clearHistory(change(renamed, q, r))
  expect(h.snapshots[0].name).toBe('B')
  expect(dirty(h)).toBe(true)
  expect(h.entries).toHaveLength(0)
  const restored = restoreSnapshot(h, r, h.snapshots[0], defaults)!
  expect(restored.project).toBe(q)
  expect(navigate(restored.history, q, 0)?.project).toBe(r)
  expect(clearHistory(h, true).snapshots).toHaveLength(0)
  expect(updateSnapshot(h, h.snapshots[0], defaults).snapshots).toHaveLength(0)
})
it('snapshot on discarded branch survives', () => {
  const cap = snapshot(h2, r, 'B', '', defaults)
  const h = change(navigate(cap, r, 0)!.history, p, q)
  expect(restoreSnapshot(h, q, h.snapshots[0], defaults)?.project).toBe(r)
})
it('protects named snapshots and reports count cap', () => {
  const h = snapshot(h0, p, 'A', '', defaults)
  expect(() => snapshot(h, p, 'B', '', { ...defaults, maxSnapshots: 1 })).toThrow('historyMax')
  expect(() => restoreSnapshot(h0, p, h.snapshots[0], defaults)).toThrow()
})
it('limits memory and rejects an oversize command before branching', () => {
  expect(() =>
    record(
      back.history,
      q,
      r,
      { type: 'project', label: 'projectSettings' },
      { ...defaults, memory: 0 as 64 }
    )
  ).toThrow('historyLimit')
  expect(redoable(back.history)).toBe(true)
  expect(prune(h2, { ...defaults, memory: 0 as 64 }).entries.length).toBe(0)
})
it('prunes whole entries and preserves a navigable base', () => {
  let s = p,
    h = h0
  for (let i = 0; i < 48; i++) {
    const n = { ...p, name: 'Edit ' + i }
    h = change(h, s, n)
    s = n
  }
  const trimmed = prune(h, { ...defaults, steps: 20 })
  expect(trimmed.cursor).toBe(20)
  const old = navigate(trimmed, s, 0)!
  expect(old.project.name).toBe('Edit 27')
  expect(dirty(old.history)).toBe(true)
  expect(navigate(old.history, old.project, 20)?.project).toBe(s)
  expect(prune(navigate(h, s, 2)!.history, { ...defaults, steps: 20 }).entries).toHaveLength(20)
})
it('groups nested commands without partial publication', () => {
  const result = transaction(p, [() => q, [() => r]])
  expect(result.operations).toBe(2)
  expect(change(h0, p, result.project).entries).toHaveLength(1)
  expect(() => transaction(p, [() => q, [() => ({ ...r, name: '' })]])).toThrow()
  expect(h0.entries.length).toBe(0)
})
it.each(['password', 'apiKey', 'authorization', 'accessToken'])('does not retain %s', (key) =>
  expect(() => change(h0, p, { ...q, [key]: 'bad' })).toThrow()
)
it('refuses unsafe objects, orphan links and invalid time spans', () => {
  expect(() => change(h0, p, Object.assign({}, q, { object: new ArrayBuffer(4) }))).toThrow()
  for (const patch of [{ linkedGroupId: 'no partner' }, { durationFrames: -1 }, { sourceOutFrame: 0 }]) {
    const broken = structuredClone(added)
    Object.assign(clips(broken)[0], patch)
    expect(() => change(h0, p, broken)).toThrow()
  }
})
function round(initial: Project, c: Command) {
  const { history, project } = act(initial, c)
  expect(history.cursor).toBe(1)
  const inverse = navigate(history, project, 0)!
  expect(inverse.project).toStrictEqual(initial)
  expect(navigate(inverse.history, initial, 1)!.project).toStrictEqual(project)
}

const clip = clips(three)[1],
  id = clip.id
it('restores added linked clip, IDs and keyframes', () => round(p, { type: 'place', input: src() }))
it.each([1, 30, 90, 149])('replays linked split with identical IDs at %i', (f) => round(added, cut(added, f)))
it.each(['start', 'end'] as const)('undo trim %s', (edge) =>
  round(
    three,
    edit(three, { kind: 'trim', linked: true, points: [{ id, edge }], delta: edge === 'start' ? 5 : -5 })
  )
)
it.each(['ripple', 'roll', 'slip', 'slide'] as const)('undo %s with all source boundaries', (kind) =>
  round(three, edit(three, { kind, points: [{ id, edge: 'start' }], linked: true, delta: 8 }))
)
it.each([false, true])('restores deletion, ripple=%s', (ripple) =>
  round(three, edit(three, { kind: 'remove', ids: [id], linked: true, ripple }))
)
it('restores multiple deletions', () =>
  round(
    three,
    edit(three, { kind: 'remove', ids: clips(three).map((x) => x.id), linked: true, ripple: false })
  ))
it.each([true, false])('restores empty intervals, global=%s', (global) => {
  const b = cmd(three, edit(three, { kind: 'remove', ids: [id], ripple: false, linked: true }))
  round(b, edit(b, global ? { kind: 'closeGap' } : { kind: 'closeGap', track: 'V1', frame: 77 }))
})
it.each(['lift', 'extract'] as const)('undo %s', (kind) =>
  round(three, edit(three, { kind, tracks: ['V1', 'A1'], range: [28, 63] }))
)
it.each(['overwriteMode', 'insertMode'] as const)('restores original uncut clip after %s', (mode) =>
  round(added, place(added, { mode, media: [src(1, 20)] }))
)
it.each([true, false])('hold replace %s round trip', (replace) =>
  round(three, edit(three, { kind: 'hold', id, frame: 55, frames: 12, replace, audio: 'silence' }))
)
it.each([0.5, 2])('preserves speed %s', (speed) =>
  round(three, edit(three, { kind: 'duration', id, frames: 50 / speed, linked: true, ripple: true, speed }))
)
it.each([
  ['V1', true],
  ['V1', false],
  ['V2', true],
  ['V2', false]
] as const)('move linked to %s, copy %s', (target, copy) =>
  round(
    three,
    place(three, {
      mode: 'normalMode',
      move: { ids: [id], anchor: id, target, start: 200, linked: true, copy }
    })
  )
)
it.each(['locked', 'visible', 'muted', 'solo', 'syncLock', 'volume', 'pan', 'color', 'name'] as const)(
  'track %s undo',
  (k) => {
    const value = {
      visible: false,
      locked: true,
      muted: true,
      solo: true,
      syncLock: false,
      volume: -12,
      pan: 50,
      color: '#aabbcc',
      name: 'music'
    }[k]
    round(three, { type: 'track', id: 'A1', patch: { [k]: value } })
  }
)
it.each(['deleteTrack', 'duplicateTrack', 'moveUp'] as const)('%s restores contents and order', (type) =>
  round(three, { type, id: 'V1' })
)
it('undo add tracks', () => round(three, { type: 'addTracks', kind: 'video', count: 2, at: 'firstTrack' }))
it.each(['duplicate', 'removeSequence'] as const)('sequence %s', (type) => round(three, { type }))
it('undo create', () =>
  round(three, { type: 'create', name: 'Other', settings: p.settings, video: 3, audio: 3 }))
it('undo settings', () =>
  round(three, { type: 'sequence', name: 'Test', settings: { ...p.settings, width: 1280 } }))
it('work area', () =>
  round(three, { type: 'work', area: { startFrame: 20, endFrameExclusive: 70, enabled: true } }))
it('marker creation, update and clear', () => {
  const value = { id: 'm', name: 'Mark', frame: 13, color: '#000000', comment: 'hey', durationFrames: 23 }
  round(p, { type: 'marker', value })
  const b = cmd(p, { type: 'marker', value })
  round(b, { type: 'marker', value: { ...value, frame: 30 } })
  round(b, { type: 'removeMarker', id: value.id })
  round(b, { type: 'removeMarker' })
})
it('enable and unlink clips', () => {
  round(three, { type: 'enabled', ids: [id], enabled: false })
  round(three, { type: 'link', ids: [id], link: false })
  round(three, edit(three, { kind: 'properties', id, name: 'Scene', color: '#abc123' }))
})
it.each(['import', 'remove', 'relink', 'favorite', 'tags', 'bin'] as const)(
  'media references %s',
  async (action) => {
    const bin = createBin('Library', null),
      initial = { ...p, folders: [bin], mediaAssets: p.mediaAssets.map((a) => ({ ...a, folderId: bin.id })) }
    commitProject(initial)
    const a = store.getState().project
    const b =
      action === 'bin'
        ? changeBin(a, bin.id, 'deleteBin', 'Library', null)
        : {
            mediaAssets:
              action === 'import'
                ? [...a.mediaAssets, { ...a.mediaAssets[0], id: 'clone' }]
                : action === 'remove'
                  ? a.mediaAssets.slice(1)
                  : a.mediaAssets.map((item) => ({
                      ...item,
                      ...(action === 'relink'
                        ? { absolutePath: 'new.wav' }
                        : action === 'favorite'
                          ? { favorite: true }
                          : { tags: ['여름'] })
                    }))
          }
    expect(modify(() => b, { type: 'asset', label: 'properties' })).toBe(true)
    const c = store.getState().project
    expect(await jump(0)).toBe(true)
    expect(store.getState().project).toStrictEqual(a)
    expect(await jump(1)).toBe(true)
    expect(store.getState().project).toStrictEqual(c)
  }
)
it('switching tabs stays clean, undo switches to affected sequence', async () => {
  commitProject(cmd(three, { type: 'duplicate' }))
  const p = store.getState().project
  const k = active(p).id
  run({ type: 'track', id: active(p).tracks[0].id, patch: { locked: true } })
  switchSequence(p.sequences[0].id)
  expect(store.getState().history.cursor).toBe(1)
  await jump(0)
  expect(store.getState().project.activeSequenceId).toBe(k)
})
it('groups 100 placements and markers in an AI batch preserving IDs', async () => {
  commitProject(p)
  const q = store.getState().project
  const list = [
    place(q, { mode: 'normalMode', media: Array.from({ length: 100 }, (_, i) => src(1, i * 30)) }),
    ...Array.from({ length: 20 }, (_, i): Command => ({
      type: 'marker',
      value: { id: 'm' + i, name: 'Scene', frame: i * 150 }
    }))
  ]
  expect(
    batchEdit({ ai: true, id: 'example', projectId: q.id, sequenceId: active(q).id, commands: list })
  ).toBe(true)
  const end = store.getState()
  expect(end.history.cursor).toBe(1)
  expect(end.history.entries[0].operations).toBe(21)
  expect(clips(end.project)).toHaveLength(100)
  await jump(0)
  expect(store.getState().project).toEqual(q)
  await jump(1)
  expect(store.getState().project).toStrictEqual(end.project)
})
it('ignores repeated and composing shortcuts', () => {
  commitProject(added)
  modify(() => ({ name: 'Edited' }))
  vi.stubGlobal('Element', class {})
  try {
    for (const props of [{ isComposing: true }, { repeat: true }, { keyCode: 229 }])
      handleShortcut({
        ctrlKey: true,
        code: 'KeyZ',
        preventDefault() {},
        ...props
      } as unknown as KeyboardEvent)
    expect(store.getState().history.cursor).toBe(1)
  } finally {
    vi.unstubAllGlobals()
  }
})
