import { exchange } from '../../src/renderer/src/large/chapters'
import { test, expect } from 'vitest'
import { active, contentLength, projectSchema, newProject } from '../../src/shared/project'
import {
  laneIndex,
  ClipIndex,
  visibleRows,
  rowsFor,
  directory,
  selectIds
} from '../../src/renderer/src/timeline/viewport'
import { batch, catalog, changeChapter } from '../../src/renderer/src/large/catalog'
import { record, navigate } from '../../src/renderer/src/history/core'
import { startHistory, defaults } from '../../src/renderer/src/history/model'
import { sliceTimeline } from '../../src/renderer/src/timeline/ripple'
import { instanceEdit, compound, updateParents, nest } from '../../src/renderer/src/large/sequences'
import { makeSequence, applyCommand } from '../../src/renderer/src/timeline/commands'
import { stress, captions, scales } from '../fixture53'
import { decode, encode } from '../../src/main/services/files'
test('seed 530. prefix maxima match full scan even for intervals nested inside one long clip', () => {
  const s = active(stress(scales[0]))
  const c = s.tracks[0].clips[0]
  const clips = Array.from({ length: 2000 }, (_, i) => ({
    ...c,
    id: String(i),
    startFrame: (i * 530) % 1870,
    durationFrames: i % 3 === 0 ? 1 : i % 13 === 0 ? 10000 : (i % 200) + 1
  }))
  const ix = new ClipIndex(clips)
  expect(laneIndex(clips)).toBe(laneIndex(clips))
  expect(laneIndex(clips.slice())).not.toBe(laneIndex(clips))
  const ordered = [...clips].sort((a, b) => a.startFrame - b.startFrame)
  for (let i = 0; i < 2100; i += 17) {
    const end = i + 1 + (i % 59)
    expect(ix.between(i, end).map((c) => c.id)).toEqual(
      ordered.filter((c) => c.startFrame < end && c.startFrame + c.durationFrames > i).map((c) => c.id)
    )
  }
  const rows = rowsFor(s.tracks, {}, [])
  for (let n = 0; n < 900; n += 7)
    expect(visibleRows(rows, n, 150, 75)).toEqual(rows.filter((r) => r.bottom >= n - 75 && r.top <= n + 225))
})
test('Korean caption search normalization, chapters and selective immutable updates', () => {
  const p = stress(scales[1]),
    s = active(p),
    hit = catalog(p).search('한글 자막 999'.normalize('NFD'))
  expect(hit).toHaveLength(1)
  expect(changeChapter(s, 'Chapter', 50, 500).chapters?.[0].durationFrames).toBe(450)
  const next = batch(p, ['c0'], { labelColor: '#112233' })
  expect(active(next).tracks[1]).toBe(s.tracks[1])
  expect(directory(active(next)).items[0].labelColor).toBe('#112233')
  expect(selectIds(s, 'c0', [], null, false, false, true)).toEqual(['c0'])
  s.tracks[0].locked = true
  expect(() => batch(p, ['c0', 'c1'], { scale: 130 })).toThrow()
})
test('double references, child propagation, recursive and missing sequence rejection', () => {
  const p = stress(scales[0]),
    child = active(p),
    top = makeSequence('Top', p.settings, 1, 1)
  p.sequences.push(top)
  p.activeSequenceId = top.id
  const q = nest(nest(p, child.id, 0), child.id, 324000)
  expect(contentLength(active(q))).toBe(648000)
  expect(() => nest(q, top.id, 0)).toThrow()
  expect(() => nest({ ...q, activeSequenceId: child.id }, top.id, 0)).toThrow()
  expect(() => applyCommand({ ...q, activeSequenceId: child.id }, { type: 'removeSequence' })).toThrow()
  expect(projectSchema.safeParse({ ...q, sequences: [active(q)] }).success).toBe(false)
  const changed = batch({ ...q, activeSequenceId: child.id }, ['c0'], { labelColor: '#888888' })
  const r = updateParents(q, { ...changed, activeSequenceId: top.id })
  expect(directory(active(r)).items.filter((c) => c.labelColor === '#888888')).toHaveLength(2)
  expect(active(decode(encode(r))).captions?.tracks).toHaveLength(2)
})
test('compound relative timing, one-step undo redo and independent expansion', () => {
  const p = stress(scales[0]),
    s = active(p)
  const q = compound(p, ['c0', 'c10'], 'pair')
  const h = record(startHistory(p), p, q, { type: 'batch', label: 'projectPerformance' }, defaults)
  const u = navigate(h, q, 0)!
  expect(u.project).toBe(p)
  expect(navigate(u.history, p, 1)?.project).toBe(q)
  const a = active(q).instances![0]
  const expanded = instanceEdit(q, a.id, 'expand')
  expect(active(expanded).instances).toHaveLength(0)
  expect(directory(active(expanded)).items.length).toBe(directory(s).items.length)
  expect(() => instanceEdit(q, a.id, 'move', -1)).toThrow()
})
test('isolated per-track ripple and invalid membership safety', () => {
  const p = stress(scales[0]),
    s = active(p)
  const changes = new Map()
  sliceTimeline(p, changes, new Set([s.tracks[1].id]), [[0, 2]], false, 2)
  expect(changes.size).toBe(10)
  expect(changes.get('c1')[0].startFrame).toBe(2)
  expect(contentLength(s)).toBe(324000)
})
test('30 to 60 fps correct duration and subtitle offset when nested', () => {
  const p = newProject('clock', undefined, true)
  const a = active(p)
  captions(a, 2, 150)
  const c = a.tracks[0].clips[0]
  p.mediaAssets = stress(scales[0]).mediaAssets
  const top = makeSequence('Top', { ...p.settings, frameRate: { num: 60, den: 1 } }, 1, 1)
  p.sequences.push(top)
  p.activeSequenceId = top.id
  expect(() => nest(p, a.id, 60)).toThrow()
  a.tracks[0].clips = [{ ...c, type: 'image', assetId: 'still' }]
  const n = nest(p, a.id, 60)
  expect(contentLength(active(n))).toBe(360)
  expect(active(n).captions!.tracks[0].cues[0].endFrame).toBe(210)
})

test('chapter swap keeps aligned captions and refuses cross-boundary changes and locks', () => {
  const s = active(stress(scales[0]))
  s.chapters = [
    { id: 'one', name: 'One', frame: 0 },
    { id: 'two', name: 'Two', frame: 32400 }
  ]
  const swapped = exchange(s, 0)
  expect(swapped.chapters[0].id).toBe('two')
  expect(swapped.tracks[0].clips[0].id).toBe('c10')
  expect(swapped.captions!.tracks[0].cues[0].startFrame).toBe(0)
  s.tracks[0].locked = true
  expect(() => exchange(s, 0)).toThrow()
  s.tracks[0].locked = false
  s.chapters[1].frame = 120
  expect(() => exchange(s, 0)).toThrow()
})

test('five segments, three chapter branches and seven leaf sequences propagate a duration edit to both parents', () => {
  const p = newProject('Tree'),
    root = active(p)
  const make = (name: string) => {
    const s = makeSequence(name, p.settings, 1, 1)
    const template = active(newProject(name, undefined, true)).tracks[0].clips[0]
    s.tracks[0].clips = [{ ...template, id: crypto.randomUUID(), name, trackId: s.tracks[0].id }]
    captions(s, 2, 150)
    return s
  }
  const children = ['Opening', 'Chapter A', 'Chapter B', 'Chapter C', 'Ending'].map(make)
  const leaves = ['Image', 'Audio', 'Graphics', 'Ranking', 'Chart', 'Subtitle', 'Camera'].map(make)
  p.sequences.push(...children, ...leaves)
  let doc = p
  for (const [i, leaf] of leaves.entries()) {
    doc = nest({ ...doc, activeSequenceId: children[i < 3 ? 1 : i < 5 ? 2 : 3].id }, leaf.id, 150 * (i + 1))
  }
  doc = { ...doc, activeSequenceId: root.id }
  for (const [i, child] of children.entries()) doc = nest(doc, child.id, i * 1500)
  const before = decode(encode(doc))
  const last = leaves.at(-1)!
  const changed = {
    ...last,
    tracks: last.tracks.map((t) => ({
      ...t,
      clips: t.clips.map((c) => ({ ...c, durationFrames: 210, sourceOutFrame: 210 }))
    }))
  }
  const propagated = updateParents(before, {
    ...before,
    sequences: before.sequences.map((s) => (s.id === last.id ? changed : s))
  })
  const after = decode(encode(propagated))
  expect(after.sequences.length).toBe(13)
  expect(active(after).instances).toHaveLength(5)
  expect(directory(active(after)).items.find((c) => c.name === 'Camera')?.durationFrames).toBe(210)
  expect(directory(active(before)).items.find((c) => c.name === 'Camera')?.durationFrames).toBe(150)
})
