import { test, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { decode, encode } from '../src/main/services/files'
import { active, projectSchema, type Project, type Sequence } from '../src/shared/project'
import { applyNarrationPlan, createNarrationPlan } from '../src/shared/tts/plan'
import { boardFor, writeBoard } from '../src/shared/mixer/board'
import { makeEffect } from '../src/shared/mixer/schema'
import { makeFX, bell } from '../src/shared/fx/model'
import { record, navigate } from '../src/renderer/src/history/core'
import { defaults, startHistory } from '../src/renderer/src/history/model'
function step(before: Project, after: Project) {
  const p = projectSchema.parse(after)
  const h = record(startHistory(before), before, p, { type: 'edit', label: 'audio' }, defaults)
  expect(h.entries.length).toBe(1)
  const undo = navigate(h, p, 0)!
  expect(undo.project).toEqual(before)
  const redo = navigate(undo.history, undo.project, 1)!
  expect(redo.project).toEqual(p)
  expect(decode(encode(redo.project))).toEqual(p)
  return p
}
test('Production audio, insert order, EQ, track and caption mutations survive one undo/redo each', () => {
  const root = resolve('test-output/Production_Demo_03M')
  const p = decode(readFileSync(resolve(root, 'Production_Demo_03M.barastudio'), 'utf8'))
  let current = p
  const edit = (update: (s: Sequence) => void) => {
    const next = structuredClone(current)
    update(active(next))
    current = step(current, next)
  }
  const channel = (s: Sequence) => s.tracks.find((t) => t.id === 'A1')!
  edit((s) => {
    channel(s).clips[0].startFrame++
  })
  edit((s) => {
    channel(s).volume = -5
  })
  edit((s) => {
    const b = boardFor(s)
    b.channels.find((x) => x.id === 'A2')!.pan = 15
    Object.assign(s, writeBoard(s, b))
  })
  edit((s) => {
    channel(s).strip!.inserts.push(makeEffect('parametric'))
  })
  edit((s) => {
    const rack = channel(s).strip!.inserts
    rack[rack.length - 1] = { ...makeFX('parametric'), bands: [bell(1500, 3)] }
  })
  edit((s) => {
    channel(s).strip!.inserts.pop()
  })
  const original = active(p)
  edit((s) => {
    delete s.autoMix
  })
  edit((s) => {
    s.autoMix = original.autoMix
  })
  edit((s) => {
    delete s.captions
  })
  edit((s) => {
    s.captions = original.captions
  })
  edit((s) => {
    s.captions!.tracks[0].cues[0].text += ' 확인'
  })
  edit((s) => {
    delete s.mastering
  })
  edit((s) => {
    s.mastering = original.mastering
  })
  edit((s) => {
    const t = channel(s)
    s.tracks.push({ ...t, id: 'A9', name: 'Extra', clips: [], strip: undefined })
  })
  edit((s) => {
    s.tracks = s.tracks.filter((t) => t.id !== 'A9')
  })
  const fresh = decode(readFileSync(resolve(root, 'Before.barastudio'), 'utf8'))
  const d = active(fresh).narration!
  channel(active(fresh)).clips = []
  delete active(fresh).narration
  const options = { origin: 0, strategy: 'A1', captions: 'original', duck: false } as const
  const placed = step(fresh, applyNarrationPlan(fresh, createNarrationPlan(fresh, d, options)))
  const replacement = step(
    placed,
    applyNarrationPlan(
      placed,
      createNarrationPlan(placed, active(placed).narration!, { ...options, strategy: 'replace' })
    )
  )
  expect(channel(active(replacement)).clips).toHaveLength(30)
  expect(active(replacement).captions!.tracks[0].cues).toHaveLength(30)
}, 120000)
