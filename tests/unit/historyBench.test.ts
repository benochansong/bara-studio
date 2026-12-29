import { it, expect } from 'vitest'
import { active, contentLength } from '../../src/shared/project'
import { makeSequence } from '../../src/renderer/src/timeline/commands'
import { startHistory, defaults } from '../../src/renderer/src/history/model'
import { record, navigate, snapshot, restoreSnapshot, prune } from '../../src/renderer/src/history/core'
import { p, act, cmd, src, edit, place, clips } from './historyFixture'

const limits = { ...defaults, steps: 500 as const }
function sample(action: () => void, n = 100) {
  let max = 0,
    total = 0
  for (let i = 0; i < n; i++) {
    const t = performance.now()
    action()
    const d = performance.now() - t
    max = Math.max(max, d)
    total += d
  }
  return [+(total / n).toFixed(5), +max.toFixed(5)]
}
it.each([100, 500, 1000, 5000])(
  'measure two hour history, %i clips',
  (n) => {
    const seq = makeSequence('Long', p.settings, 20, 4)
    const base = cmd(p, { type: 'place', input: src(1) })
    const template = clips(base)[0],
      t = seq.tracks[0]
    for (let i = 0; i < n; i++)
      t.clips.push({
        ...template,
        trackId: t.id,
        id: 'clip' + i,
        startFrame: Math.floor(((216000 - 30) * i) / (n - 1))
      })
    const q = { ...p, activeSequenceId: seq.id, sequences: [seq] }
    expect(contentLength(active(q))).toBe(216000)
    const move = (count: number) =>
      place(q, {
        mode: 'normalMode',
        move: {
          anchor: 'clip0',
          target: seq.tracks[1].id,
          ids: t.clips.slice(0, count).map((c) => c.id),
          start: 0,
          copy: false,
          linked: true
        }
      })
    const table: Record<string, number[]> = {}
    for (const [name, c] of Object.entries({
      single: move(1),
      hundred: move(100),
      split: edit(q, { kind: 'split', ids: ['clip0'], frame: 15, linked: true }),
      ripple: edit(q, { kind: 'remove', ids: ['clip0'], linked: true, ripple: true }),
      track: { type: 'deleteTrack', id: t.id } as const,
      sequence: { type: 'removeSequence' } as const
    })) {
      const end = act(q, c),
        back = navigate(end.history, end.project, 0)!
      table[name + 'Undo'] = sample(() => {
        navigate(end.history, end.project, 0)
      })
      table[name + 'Redo'] = sample(() => {
        navigate(back.history, q, 1)
      })
    }
    let h = startHistory(q),
      project = q
    const series = []
    for (let i = 1; i <= 500; i++) {
      const next = { ...q, name: 'Edit ' + i }
      h = record(h, project, next, { type: 'project', label: 'projectSettings' }, limits)
      project = next
      if (i !== 200 && i !== 500) continue
      const cap = snapshot(h, project, 'Cut', '', limits),
        item = cap.snapshots[0]
      const first = navigate(cap, project, 0)!
      const jump = sample(() => {
        navigate(cap, project, 0)
      })
      const redo = sample(() => {
        navigate(first.history, q, i)
      })
      const save = sample(() => {
        snapshot(h, project, 'Shot', '', limits)
      }, 20)
      const load = sample(() => {
        restoreSnapshot(first.history, q, item, limits)
      }, 10)
      const cleanup = sample(() => {
        prune(cap, { ...limits, steps: 20 })
      })
      expect(h.cursor).toBe(i)
      series.push({
        i,
        jump,
        redo,
        save,
        load,
        cleanup,
        bytes: h.bytes,
        snapshot: item.bytes,
        heap: process.memoryUsage().heapUsed
      })
    }
    console.info('HISTORY_BENCH', JSON.stringify({ n, table, series }))
  },
  180000
)
