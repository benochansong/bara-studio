import { it, expect } from 'vitest'
import { resolve } from 'node:path'
import {
  active,
  newProject,
  contentLength,
  defaults,
  initialTransform,
  projectSchema,
  sequenceSettings,
  type Project,
  type TimelineClip
} from '../../src/shared/project'
import {
  applyCommand,
  makeSequence,
  cloneSequence,
  type Command,
  type Placement
} from '../../src/renderer/src/timeline/commands'
import {
  ClipIndex,
  visibleRows,
  rowsFor,
  trackAt,
  anchoredScroll,
  candidates,
  frameToPixel,
  pixelToFrame,
  pixelsPerFrame,
  secondsToPixel,
  pixelToSeconds,
  snapFrame,
  selectIds,
  workZoom
} from '../../src/renderer/src/timeline/viewport'
import { SequenceProvider, mediaTime } from '../../src/renderer/src/preview/provider'
import { linearGain } from '../../src/renderer/src/preview/meter'
import { inspectMedia } from '../../src/main/media/analysis'
import { decode, encode } from '../../src/main/services/files'
import { commitProject, useProjectStore, useTimelineStore } from '../../src/renderer/src/stores/editor'
import { run, select, switchSequence } from '../../src/renderer/src/timeline/actions'
const base = newProject()
for (const n of ['frames.mp4', 'alpha.png', 'tone.wav', 'bars.mp4'])
  base.mediaAssets.push(await inspectMedia(resolve('tests/fixtures', n)))
base.mediaAssets[0].metadata.duration = 5
base.mediaAssets[3].metadata.duration = 1.58333
function input(i = 0, patch: Partial<Placement> = {}): Placement {
  return {
    payload: { kind: 'bara-media', projectId: base.id, assetIds: [base.mediaAssets[i].id] },
    start: 0,
    video: 'V1',
    audio: 'A1',
    mode: 'bothAV',
    seconds: 5,
    ...patch
  }
}
const edit = (p: Project, c: Command) => applyCommand(p, c).project
const place = (p = base, i = 0, patch: Partial<Placement> = {}) =>
  edit(p, { type: 'place', input: input(i, patch) })
const clip = (p: Project, i = 3) => active(p).tracks[i].clips[0]
const track = (p: Project, id: string, patch: Extract<Command, { type: 'track' }>['patch']) =>
  edit(p, { type: 'track', id, patch })
it('creates custom sequences and restores per-sequence viewport without dirtying', () => {
  const p = edit(base, {
    type: 'create',
    name: 'Custom',
    settings: { ...defaults, width: 1080, height: 1920 },
    video: 6,
    audio: 2
  })
  expect(active(p).tracks).toHaveLength(8)
  expect(sequenceSettings(p).width).toBe(1080)
  commitProject(p)
  const id = active(p).id
  useTimelineStore.setState({ zoom: 200, y: 34 })
  switchSequence(base.activeSequenceId)
  switchSequence(id)
  expect(useTimelineStore.getState()).toMatchObject({ zoom: 200, y: 34 })
  expect(useProjectStore.getState().dirty).toBe(false)
  run({ type: 'track', id: active(p).tracks[0].id, patch: { visible: false } })
  expect(useProjectStore.getState().dirty).toBe(true)
})
it('duplicates all object IDs and rewrites link groups without copying files', () => {
  const p = edit(place(), { type: 'marker', value: { id: 'm', frame: 1, name: 'Start' } }),
    s = active(p),
    d = cloneSequence(s)
  expect(d.id).not.toBe(s.id)
  expect(d.markers[0].id).not.toBe('m')
  for (const [i, t] of d.tracks.entries()) {
    expect(t.id).not.toBe(s.tracks[i].id)
    for (const c of t.clips) {
      expect(c.id).not.toBe(s.tracks[i].clips[0].id)
      expect(c.trackId).toBe(t.id)
      expect(c.assetId).toBe(clip(p).assetId)
    }
  }
  const g = d.tracks[3].clips[0].linkedGroupId
  expect(g).not.toBe(clip(p).linkedGroupId)
  expect(g).toBe(d.tracks[4].clips[0].linkedGroupId)
})
it('keeps an empty final sequence', () =>
  expect(contentLength(active(edit(place(), { type: 'removeSequence' })))).toBe(0))
it.each(['video', 'audio'] as const)('adds %s tracks', (kind) =>
  expect(
    active(edit(base, { type: 'addTracks', kind, count: 3, at: 'firstTrack' })).tracks.filter(
      (t) => t.kind === kind
    )
  ).toHaveLength(7)
)
it('renames, moves, duplicates and removes tracks', () => {
  let p = track(place(), 'V1', { name: 'Footage' })
  p = edit(p, { type: 'moveUp', id: 'V1' })
  expect(active(p).tracks[2].name).toBe('Footage')
  p = edit(p, { type: 'duplicateTrack', id: 'V1' })
  expect(clip(p, 3).linkedGroupId).toBeUndefined()
  p = edit(p, { type: 'deleteTrack', id: 'V1' })
  expect(clip(p, 4).linkedGroupId).toBeUndefined()
})
it.each(['V1', 'A1'])('blocks partial changes when %s is locked', (id) => {
  const p = track(base, id, { locked: true })
  expect(() => place(p)).toThrow('trackLocked')
  expect(() => edit(p, { type: 'deleteTrack', id })).toThrow('trackLocked')
  expect(contentLength(active(p))).toBe(0)
  expect(track(p, id, { visible: false })).toBeDefined()
})
it('fails atomically on audio overlap', () => {
  const p = place(base, 2)
  expect(() => place(p)).toThrow('clipOverlap')
  expect(clip(p)).toBeUndefined()
  expect(() => place(p, 1, { start: -1 })).toThrow()
})
it('preserves source timing in mixed rate sequences and one-frame selections', () => {
  const a = base.mediaAssets[3],
    selection = { assetId: a.id, sourceInFrame: 12, sourceOutFrame: 36, frameRate: { num: 24, den: 1 } }
  const p = place(base, 3, { selection })
  expect(clip(p).durationFrames).toBe(30)
  expect(mediaTime(new SequenceProvider(p).at(15).visual!, 15, defaults.frameRate)).toBe(1)
  expect(clip(place(base, 3, { selection: { ...selection, sourceOutFrame: 13 } })).durationFrames).toBe(1)
  expect(() => place(base, 3, { selection: { ...selection, sourceOutFrame: 12 } })).toThrow('invalidRange')
})
it('places linked or separate media and reuses assets at adjacent boundaries', () => {
  const p = place(),
    q = place(p, 0, { start: 150 }),
    r = new SequenceProvider(q)
  expect(clip(p).linkedGroupId).toBe(clip(p, 4).linkedGroupId)
  expect(r.at(149).visual?.id).toBe(clip(p).id)
  expect(r.at(150).visual?.id).not.toBe(clip(p).id)
  expect(r.at(300).layers).toEqual([])
  expect(clip(place(base, 0, { mode: 'videoOnly' }), 4)).toBeUndefined()
  expect(clip(place(base, 0, { mode: 'audioOnly' }))).toBeUndefined()
  expect(contentLength(active(place(base, 1)))).toBe(150)
})
it('tracks visibility, priority, clip enabled and audio-only tail', () => {
  const p = place(place(), 1, { video: 'V4' }),
    q = track(p, 'V4', { visible: false })
  expect(new SequenceProvider(p).at(1).visual?.id).toBe(clip(p, 0).id)
  expect(new SequenceProvider(q).at(1).visual?.id).toBe(clip(p, 3).id)
  expect(
    new SequenceProvider(edit(q, { type: 'enabled', ids: [clip(q, 3).id], enabled: false })).at(1).visual
  ).toBeUndefined()
  expect(contentLength(active(track(place(q, 2, { start: 300 }), 'A1', { muted: true })))).toBe(336)
})
it('routes multiple solo tracks with mute taking priority, and gain/pan', () => {
  let p = place(place(place(), 2, { audio: 'A2' }), 2, { audio: 'A3' })
  p = track(p, 'A2', { solo: true, pan: -50, volume: -6 })
  const audible = (q: Project) => new SequenceProvider(q).at(1).layers!.filter((l) => l.audioOnly)
  expect(audible(p)).toHaveLength(1)
  expect(audible(p)[0]).toMatchObject({ pan: -50, volume: -6 })
  expect(linearGain(-6)).toBeCloseTo(0.501187, 5)
  p = track(p, 'A3', { solo: true })
  expect(audible(p)).toHaveLength(2)
  expect(audible(track(p, 'A2', { muted: true }))).toHaveLength(1)
})
it('maps pixels through scroll, header, pointer zoom and fit', () => {
  const px = pixelsPerFrame(1001, 100, 100)
  expect(frameToPixel(20, px)).toBe(200)
  expect(pixelToFrame(316, px, 100, 216)).toBe(20)
  expect(anchoredScroll(20, 100, 20)).toBe(300)
  expect(pixelToSeconds(secondsToPixel(60, defaults.frameRate, px), defaults.frameRate, px)).toBe(60)
})
it('selects linked, toggled and contiguous clips', () => {
  const p = place(place(), 1, { video: 'V2' }),
    s = active(p),
    id = clip(p).id
  const pair = selectIds(s, id, [], null, false, false, true)
  expect(pair).toHaveLength(2)
  expect(selectIds(s, id, pair, null, true, false, true)).toHaveLength(0)
  expect(selectIds(s, id, [], null, false, false, false)).toEqual([id])
  expect(selectIds(s, clip(p, 4).id, [], clip(p, 2).id, false, true, false)).toHaveLength(3)
  commitProject(p)
  select(pair)
  expect(useProjectStore.getState().dirty).toBe(false)
})
it('maintains markers and work range without extending the sequence', () => {
  let p = edit(place(), { type: 'marker', value: { id: 'm', name: 'one', frame: 500 } })
  expect(contentLength(active(p))).toBe(150)
  p = edit(p, { type: 'marker', value: { id: 'm', name: 'two', frame: 10 } })
  expect(active(p).markers).toEqual([{ id: 'm', name: 'two', frame: 10 }])
  p = edit(p, { type: 'work', area: { startFrame: 10, endFrameExclusive: 40, enabled: true } })
  expect(workZoom(active(p))).toBe(500)
  expect(snapFrame(11, candidates(active(p)), 4, 8)?.kind).toBe('snapMarker')
  expect(snapFrame(11, candidates(active(p)), 10, 8)).toBeNull()
  expect(active(edit(p, { type: 'removeMarker', id: 'm' })).markers).toHaveLength(0)
  expect(() =>
    edit(base, { type: 'work', area: { startFrame: 0, endFrameExclusive: 1, enabled: true } })
  ).toThrow()
})
it('round trips links, settings and track properties while reading legacy v1', () => {
  const p = track(place(), 'A1', { pan: 47, volume: -5 })
  const result = decode(encode(p))
  expect(active(result).tracks[4].pan).toBe(47)
  expect(clip(result).linkedGroupId).toBe(clip(result, 4).linkedGroupId)
  const legacy = { ...base, sequences: [{ ...active(base), markers: [{ frame: 1, name: 'old' }] }] }
  expect(active(projectSchema.parse(legacy)).markers[0].id).toBeTruthy()
})
for (const [minutes, count] of [
  [10, 100],
  [30, 500],
  [60, 1000],
  [120, 5000]
]) {
  it('indexes ' + count + ' clips over ' + minutes + ' minutes', () => {
    const seq = makeSequence('Bench', defaults, 12, 12)
    const total = minutes * 1800
    for (let i = 0; i < count; i++) {
      const t = seq.tracks[i % 12],
        startFrame = Math.floor((total * i) / count),
        durationFrames = Math.floor((total * (i + 1)) / count) - startFrame
      const c: TimelineClip = {
        type: 'image',
        id: 'clip-' + i,
        trackId: t.id,
        name: 'Card',
        assetId: base.mediaAssets[1].id,
        transform: initialTransform,
        enabled: true,
        startFrame,
        durationFrames,
        sourceInFrame: 0,
        sourceOutFrame: durationFrames,
        effects: [],
        keyframes: []
      }
      t.clips.push(c)
    }
    const p = { ...base, sequences: [seq], activeSequenceId: seq.id }
    expect(contentLength(seq)).toBe(total)
    const start = performance.now(),
      resolver = new SequenceProvider(p),
      indexes = seq.tracks.map((t) => new ClipIndex(t.clips)),
      compiled = performance.now()
    let hits = 0
    for (let i = 0; i < 10000; i++) if (resolver.at((i * 101) % total).visual) hits++
    const finish = performance.now()
    const rows = rowsFor(seq.tracks, {}, [])
    expect(trackAt(rows, 72)?.id).toBe(seq.tracks[1].id)
    expect(visibleRows(rows, 0, 220).length).toBeLessThan(rows.length)
    const inView = indexes.reduce((n, index) => n + index.between(0, 900).length, 0)
    console.log(
      'TIMELINE',
      JSON.stringify({
        count,
        minutes,
        buildMs: +(compiled - start).toFixed(3),
        lookup10k: +(finish - compiled).toFixed(3),
        inView
      })
    )
    expect(hits).toBe(10000)
    expect(inView).toBeLessThan(count)
    expect(decode(encode(p)).sequences[0].tracks).toHaveLength(24)
  })
}
