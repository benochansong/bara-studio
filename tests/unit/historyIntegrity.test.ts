import { it, expect } from 'vitest'
import { active } from '../../src/shared/project'
import { navigate, record } from '../../src/renderer/src/history/core'
import { startHistory, defaults } from '../../src/renderer/src/history/model'
import { describe } from '../../src/renderer/src/history/labels'
import type { Command } from '../../src/renderer/src/timeline/commands'
import { p, cmd, src, place, edit, cut, clips } from './historyFixture'

it('seed 8217 • stepwise full-content integrity through 132 mixed edits in both directions', () => {
  let project = p,
    h = startHistory(p),
    seed = 8217
  const rand = (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed % n
  }
  const states = [JSON.stringify(p)],
    ops: string[] = []
  function push(c: Command) {
    const q = cmd(project, c),
      op = describe(project, c)
    ops.push(op.label)
    h = record(h, project, q, op, { ...defaults, steps: 500, merge: false })
    expect(h.cursor, ops.join(' > ')).toBe(ops.length)
    project = q
    states.push(JSON.stringify(project))
  }
  push({ type: 'place', input: src() })
  push(cut(project, 50))
  push(cut(project, 100))
  const id = clips(project)[1].id
  push(edit(project, { kind: 'trim', delta: 3, points: [{ id, edge: 'start' }], linked: true }))
  push(edit(project, { kind: 'ripple', delta: -5, points: [{ id, edge: 'end' }], linked: true }))
  push(
    place(project, {
      mode: 'normalMode',
      move: { ids: [id], anchor: id, start: 211, target: 'V2', copy: false, linked: true }
    })
  )
  const ids = clips(project).map((c) => c.id)
  push(
    place(project, {
      mode: 'normalMode',
      move: { ids, anchor: ids[0], start: 350, target: 'V1', copy: true, linked: true }
    })
  )
  push(place(project, { mode: 'overwriteMode', media: [src(1, 10)] }))
  push(edit(project, { kind: 'duration', id, speed: 2, linked: true, frames: 21, ripple: false }))
  push(edit(project, { kind: 'hold', frame: 220, id, frames: 15, audio: 'syncRipple', replace: false }))
  push({ type: 'track', id: 'A3', patch: { volume: -12, pan: 20 } })
  push({ type: 'duplicate' })
  for (let i = 0; i < 120; i++) {
    const tracks = active(project).tracks,
      items = tracks[3].clips
    const clip = items[rand(items.length)]
    switch (i % 6) {
      case 0:
        push({ type: 'marker', value: { id: 'seed-' + i, frame: rand(500), name: 'Take ' + i } })
        break
      case 1:
        push({ type: 'track', id: tracks[0].id, patch: { locked: !active(project).tracks[0].locked } })
        break
      case 2:
        push({ type: 'enabled', ids: [clip.id], enabled: !clip.enabled })
        break
      case 3:
        push({ type: 'transform', id: clip.id, values: { rotation: i + 1 } })
        break
      case 4:
        push({ type: 'track', id: tracks[5].id, patch: { volume: -i / 3 } })
        break
      default:
        push(edit(project, { kind: 'properties', id: clip.id, name: 'Shot ' + i, color: '#ada777' }))
    }
  }
  function check(target: number) {
    const moved = navigate(h, project, target)!
    expect(JSON.stringify(moved.project), 'step ' + target + ' via ' + ops.slice(0, target).join('/')).toBe(
      states[target]
    )
    project = moved.project
    h = moved.history
  }
  for (let i = ops.length - 1; i >= 0; i--) check(i)
  for (let i = 1; i <= ops.length; i++) check(i)
  expect(h.cursor).toBe(132)
})
