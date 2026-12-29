import { expect, test } from 'vitest'
import { replaceProject, atomic } from '../../src/main/services/files'
import { mkdtemp, writeFile, copyFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import {
  newProject,
  active,
  initialTransform,
  mediaSchema,
  projectSchema,
  type TimelineClip
} from '../../src/shared/project'
import { bounds } from '../../src/shared/audio/clock'
import { allowedOverlap } from '../../src/shared/audio/edit'
import { projectItem, nameOf, initial, all, empty, type Item } from '../../src/shared/library/model'
import { request } from '../../src/shared/library/ipc'
import { fit, strategies } from '../../src/shared/library/loops'
import { grid, analyzeMusic, tapTempo } from '../../src/shared/library/analysis'
import { generatedNote, settings, random, synth, waveFile } from '../../src/shared/library/generator'
import {
  generatedNames,
  instruments,
  moods,
  genres,
  spaces,
  categories
} from '../../src/shared/library/labels'
import { eventKey, events, recommend } from '../../src/shared/library/recommend'
import { SearchIndex } from '../../src/shared/library/search'
import { credits, used, warnings } from '../../src/shared/library/credits'
import {
  createAudioPlacementPlan as create,
  previewAudioPlacementPlan as preview,
  cancelAudioPlacementPlan as cancel,
  serializeAudioPlacementPlan as serialize,
  applyAudioPlacementPlan as apply,
  projectLinks,
  initialPlan as o,
  layer
} from '../../src/shared/library/plan'
import { syncBeats } from '../../src/shared/library/beats'
import { Manager, merge } from '../../src/main/library/manager'
import { timeAt } from '../../src/main/render/plan'
import { validate } from '../../src/renderer/src/history/content'
function sound(index: number): Item {
  const name = generatedNames[index] + '.wav',
    r = settings(index),
    id = 'id-' + index
  const asset = mediaSchema.parse({
    id,
    name,
    originalName: name,
    absolutePath: 'C:/Test/' + name,
    relativePath: '',
    type: 'audio',
    folderId: null,
    bytes: 4096,
    modifiedAt: new Date(0).toISOString(),
    metadata: { duration: r.duration, channels: 2, sampleRate: 48000 },
    extension: '.wav',
    preview: 'supported'
  })
  return {
    ...projectItem(asset),
    id,
    recipe: r,
    provider: 'Generated',
    hash: index.toString(16).padStart(64, '0'),
    note: generatedNote(r)
  }
}
function video(id: string, start: number, n: number): TimelineClip {
  return {
    id,
    trackId: 'V1',
    name: 'Robot',
    type: 'image',
    assetId: 'Pic',
    startFrame: start,
    durationFrames: n,
    sourceInFrame: 0,
    sourceOutFrame: n,
    enabled: true,
    transform: initialTransform,
    effects: [],
    keyframes: []
  }
}
function fixture() {
  const p = newProject(),
    s = active(p)
  p.mediaAssets.push({ ...sound(0).asset, id: 'Pic', type: 'image', name: 'Test.png' })
  s.tracks.find((t) => t.id === 'V1')!.clips = [video('x', 0, 44), video('y', 44, 46)]
  s.markers = [
    { id: 'f', frame: 0, name: '공장' },
    { id: 'g', frame: 60, name: '바닷가' }
  ]
  return p
}
const music = sound(80),
  fx = sound(20),
  ambient = sound(70),
  pool = [music, fx, ambient, sound(65), sound(84), sound(33), sound(46)]
test('90 distinct named recipes and item types', () => {
  expect(new Set(generatedNames).size).toBe(90)
  expect(
    [genres, moods, instruments, spaces, Object.values(categories).flat()].map((tags) => new Set(tags).size)
  ).toEqual([30, 30, 27, 50, 70])
  for (const i of [0, 60, 80, 89]) {
    const it = synth(settings(i))
    let part = it.next()
    while (!part.done) part = it.next()
    expect(part.value.length).toBe(Math.round(48000 * settings(i).duration) * 2)
  }
  expect(settings(85).tempo).toBe(72)
})
test.each(strategies)('exact fitted ranges %s', (strategy) => {
  const k = newProject().settings,
    total = Math.round(music.recipe!.duration * 48000)
  const end =
    strategy === 'Stretch' ? Math.round(total * 1.05) : strategy === 'Trim' ? total / 2 : total * 5 + 113
  const clips = fit(k, music, 'A2', 0, end, { ...o, strategy }, random(8), 'test')
  expect(bounds(clips.at(-1)!, k).end).toBe(end)
  for (const [j, c] of clips.entries()) {
    expect(c.sourceSeconds!.end).toBeLessThanOrEqual(music.recipe!.duration + 1 / 48000)
    if (j) expect(allowedOverlap(clips[j - 1], c, k)).toBe(true)
  }
})
test('crossfade overlap reduces repeat length and both sides are matched', () => {
  const k = newProject().settings
  const clips = fit(k, ambient, 'A4', 0, 48000, { ...o, repeat: 3, cross: 1 }, random(2), 'test')
  expect(clips.length).toBe(3)
  expect(clips[0].audio.edit!.crossOut).toBe(clips[1].audio.edit!.crossIn)
  expect(bounds(clips.at(-1)!, k).end).toBe((3 * ambient.recipe!.duration - 2) * 48000)
})
test('too much stretch and invalid region fail', () => {
  const k = newProject().settings
  expect(() => fit(k, music, 'A2', 0, 600, { ...o, strategy: 'Stretch' }, random(1), 'test')).toThrow('speed')
  expect(() => fit(k, fx, 'A3', 0, 500, { ...o, from: 1, to: 0.1 }, random(1), 'test')).toThrow('range')
})
test('preflight projects exact head and tail for short fractional events', () => {
  const k = newProject().settings
  const c = fit(k, fx, 'A3', 1499, 3227, o, random(1), 'test')[0]
  expect(timeAt(c, c.startFrame, k.frameRate)).toBe(0)
  expect(timeAt(c, c.startFrame + c.durationFrames, k.frameRate)).toBeCloseTo(1728 / 48000, 8)
})
test('atomic draft, cancel, conflicts and routing by role', () => {
  const p = fixture()
  active(p).tracks.find((t) => t.id === 'A2')!.id = 'Song'
  const plan = create(p, 7, pool, { ...o, operation: 'All', bus: true, density: 1, minimumGap: 0.1 })
  expect(plan.musicPlacements[0].trackId).toBe('Song')
  expect(plan.ambientPlacements.length).toBe(2)
  expect(active(p).mixer).toBeUndefined()
  const next = preview(plan, p, 7, projectLinks(pool))
  validate(next)
  expect(active(next).mixer?.buses).toHaveLength(3)
  expect(JSON.parse(serialize(plan)).next).toBeUndefined()
  expect(used(next).length).toBeGreaterThan(3)
  expect(() => apply(plan, p, 8, [])).toThrow('stale')
  cancel(plan)
  expect(() => apply(plan, p, 7, [])).toThrow('stale')
  expect(() => create(next, 8, [music], o)).toThrow('collision')
})
test('missing and locked audio are protected', () => {
  const p = fixture(),
    s = active(p)
  s.tracks.find((t) => t.id === 'A2')!.locked = true
  expect(() => create(p, 0, [music], o)).toThrow('locked')
  expect(() => create(p, 0, [{ ...ambient, offline: true }], o)).toThrow('offline')
  expect(create(p, 0, [], { ...o, operation: 'All' }).validationResult).toBe(false)
})
test('ambient layering and seeded FX repeat exactly', () => {
  const p = fixture()
  const plan = () =>
    create(p, 0, pool, {
      ...o,
      operation: 'All',
      layers: [layer, { ...layer, width: 75, random: true }],
      density: 1
    })
  const a = plan(),
    b = plan()
  expect(a.clips.map((c) => [c.assetId, c.startFrame, c.sourceSeconds])).toEqual(
    b.clips.map((c) => [c.assetId, c.startFrame, c.sourceSeconds])
  )
  expect(new Set(a.ambientPlacements.map((c) => c.trackId)).size).toBe(2)
  validate(apply(a, p, 0, projectLinks(pool)))
})
test('bilingual queries with AND filters', () => {
  const list = generatedNames.map((_, i) => sound(i)),
    index = new SearchIndex(list, [], [['현장', 'Machine,Industrial']])
  for (const q of [
    '공장',
    'Industrial',
    '현장',
    '배 안의 환경음',
    '차분한 피아노',
    '경제 뉴스',
    '긴장감',
    '바람',
    '웅장한 음악'
  ])
    expect(index.find({ ...all, query: q }).length, q).toBeGreaterThan(0)
  expect(
    index.find({ ...all, query: '공장', kind: 'Ambience', channels: 2, hz: 48000 }).map(nameOf)
  ).toContain('Industrial Hum')
  expect(index.find({ ...all, seconds: [0, 1], kind: 'Music' })).toEqual([])
  expect(index.find({ ...all, query: 'zzzz' })).toEqual([])
})
test('reject fabricated links, report unknown license and escape CSV formulas', () => {
  for (const q of [
    { op: 'listen', id: '1', start: 0, length: 61 },
    { op: 'link', ids: ['a'], copy: false, path: 'file.wav' },
    { op: 'generate', recipes: [{ ...settings(0), duration: 700 }] }
  ])
    expect(request.safeParse(q).success).toBe(false)
  const a = sound(80)
  a.note.rights.status = 'Attribution Required'
  a.note.title = '=2+3'
  expect(warnings(a.note.rights)).toContain('Missing attribution')
  expect(credits([a], true)).toContain("'=2+3")
  a.note.rights.status = 'Restricted'
  expect(recommend([a], 'Music', o)).toEqual([])
})
test('tempo manual grid, tap and silence', () => {
  expect(tapTempo([0, 0.5, 1, 1.5])).toBe(120)
  expect(grid(120, 4, 0.25)).toHaveLength(8)
  expect(analyzeMusic(new Float32Array(240000), 12000).bpm).toBeUndefined()
})
test('markers persist and can be removed separately', () => {
  const p = fixture(),
    beats = grid(120, 3)
  const next = syncBeats(p, 1, [], beats, 'Markers', 1, 2, false)
  const loaded = projectSchema.parse(JSON.parse(JSON.stringify(next)))
  expect(active(loaded).audioMarkers?.map((x) => x.sample)).toEqual([48000, 96000, 144000])
  expect(active(syncBeats(loaded, 2, [], [], 'Remove', 0, 1, false)).audioMarkers).toEqual([])
})
test('remap cuts to beats while preserving duration', () => {
  const p = fixture(),
    next = syncBeats(p, 1, ['x', 'y'], grid(120, 4), 'Cut', 0, 1, false)
  expect(
    active(next)
      .tracks.find((t) => t.id === 'V1')!
      .clips.map((c) => [c.startFrame, c.durationFrames])
  ).toEqual([
    [0, 45],
    [45, 45]
  ])
  expect(active(next).tracks.filter((t) => t.kind === 'audio')).toEqual(
    active(p).tracks.filter((t) => t.kind === 'audio')
  )
})
test('merge tolerates same fingerprint only and keeps collection references', () => {
  const a = sound(70),
    b = { ...sound(70), id: 'B' },
    db = { ...empty, items: [a, b], collections: [{ id: 'C', name: 'Collection', ids: [b.id] }] }
  b.note.tags = ['장면']
  b.note.rights.status = 'Unknown'
  expect(() => merge(db, b, a)).toThrow('rightsConflict')
  b.note.rights.status = 'Generated Locally'
  merge(db, b, a)
  expect(db.items[0].note.tags).toContain('장면')
  expect(db.collections[0].ids).toEqual([a.id])
})
test('folder change, cache purge and cancellation preserve user metadata', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bara-lib-')),
    path = join(dir, '테스트 음원.wav'),
    path2 = join(dir, '두번째.wav')
  const m = new Manager(
    join(dir, 'catalog'),
    () => ({ ff: '', fp: '' }),
    () => {}
  )
  const wav = waveFile(new Float32Array(9600).fill(0.03))
  await writeFile(path, wav)
  await copyFile(path, path2)
  const scan = () => m.change((db, s) => m.scan(db, [path, path2], initial, s, 'f'))
  expect((await scan()).duplicates).toBe(1)
  await m.change(async (db) => {
    db.items[0].note.tags = ['공장']
    db.items[0].note.rights.status = 'User Created'
    return {}
  })
  await writeFile(path, waveFile(new Float32Array(9602).fill(0.07)))
  await scan()
  expect(m.db!.items[0].note.rights.status).toBe('Needs Review')
  await m.storage.trim(0)
  await expect(
    m.change(async (db) => {
      db.items = []
      m.cancel()
      return {}
    })
  ).rejects.toThrow()
  expect((await m.storage.read()).items[0].note.tags).toEqual(['공장'])
  m.close()
})

test('video cuts go through speed-constrained time remapping', () => {
  const p = fixture()
  p.mediaAssets[0] = {
    ...p.mediaAssets[0],
    type: 'video',
    name: 'Footage.mp4',
    metadata: { ...p.mediaAssets[0].metadata, duration: 10 }
  }
  const t = active(p).tracks.find((v) => v.id === 'V1')!
  t.clips = t.clips.map((c) => ({ ...c, type: 'video' as const, assetId: 'Pic' }))
  const next = syncBeats(p, 8, ['x', 'y'], grid(120, 5), 'Cut', 0, 1, false)
  const [x, y] = active(next).tracks.find((v) => v.id === 'V1')!.clips
  expect(x.remap?.rate).toBeCloseTo(44 / 45)
  expect(y.remap?.rate).toBeCloseTo(46 / 45)
  expect(y.startFrame).toBe(45)
  validate(next)
  t.locked = true
  expect(() => syncBeats(p, 9, ['x'], grid(120, 5), 'Cut', 0, 1, false)).toThrow('locked')
})
test('video time alignment refuses any linked narrative change', () => {
  const p = fixture()
  active(p).tracks.find((t) => t.id === 'V1')!.clips[0].linkedGroupId = 'sync'
  expect(() => syncBeats(p, 1, ['x'], grid(100, 3), 'Start', 0, 1, false)).toThrow('locked')
})
test('source annotations in project remain distinct from library metadata', () => {
  const p = fixture(),
    plan = create(p, 4, [music], o)
  const next = apply(plan, p, 4, projectLinks([music]))
  const stored = next.mediaAssets.find((a) => a.id === music.asset.id)!.audioLibrary!
  stored.note = { ...stored.note, title: 'In project' }
  stored.projectOverride = true
  expect(used(next, [music]).map(nameOf)).toEqual(['In project'])
  expect(music.note.title).not.toBe(stored.note.title)
})
test('manual clips cannot be overwritten by an automatic bed', () => {
  const p = fixture(),
    plan = create(p, 1, [ambient], { ...o, operation: 'Insert' })
  const next = apply(plan, p, 1, projectLinks([ambient]))
  expect(() => create(next, 2, [ambient], { ...o, operation: 'Ambient' })).toThrow('collision')
  const clips = active(next).tracks.find((t) => t.id === 'A4')!.clips
  expect(clips.length).toBe(1)
  expect(() => create(next, 2, [fx], { ...o, operation: 'Replace', selection: [] })).toThrow('locked')
  const swap = create(next, 2, [fx], { ...o, operation: 'Replace', selection: [clips[0].id] })
  expect(swap.clips[0].trackId).toBe('A4')
  validate(apply(swap, next, 2, projectLinks([fx])))
})
test('fractional sample selection and repeat coverage', () => {
  const p = fixture(),
    hz = 48000,
    plan = create(p, 1, [music], { ...o, operation: 'Fit', target: 'Audio', region: [17 / hz, 84017 / hz] })
  expect(bounds(plan.clips[0], p.settings)).toEqual({ start: 17, end: 84017, length: 84000 })
})
test('per-minute cap, manual exclusions and same seed', () => {
  const p = fixture()
  active(p).markers = Array.from({ length: 45 }, (_, i) => ({ frame: i * 90, name: 'Logo', id: 'm' + i }))
  const cfg = {
    ...o,
    operation: 'Effects' as const,
    target: 'Custom' as const,
    length: 135,
    density: 1,
    minimumGap: 1,
    perMinute: 2,
    exclude: ['Cut', 'End']
  }
  const a = create(p, 1, pool, cfg),
    b = create(p, 1, pool, cfg)
  expect(a.clips).toHaveLength(6)
  expect(a.clips.every((c) => c.metadata?.event === 'Highlight')).toBe(true)
  expect(a.clips.map((c) => c.assetId)).toEqual(b.clips.map((c) => c.assetId))
})
test('J and L overlaps preserve target length, setup and route', () => {
  const p = fixture()
  active(p).markers[1].frame = 21 * 30
  const a = create(p, 0, pool, {
    ...o,
    operation: 'Ambient',
    pre: 0.2,
    post: 0.6,
    cross: 0.4,
    target: 'Custom',
    length: 60
  })
  const clips = a.ambientPlacements
  const i = clips.findIndex((c) => c.assetId !== clips[0].assetId)
  expect(i).toBeGreaterThan(0)
  expect(bounds(clips[i], p.settings).start / 48000).toBeCloseTo(20.6)
  expect(bounds(clips[i - 1], p.settings).end / 48000).toBeCloseTo(21.8)
  expect(bounds(clips.at(-1)!, p.settings).end).toBe(60 * 48000)
  validate(apply(a, p, 0, projectLinks(pool)))
})
test('marker-free chapters use actual clip names and script', () => {
  const p = fixture()
  active(p).markers = []
  const t = active(p).tracks.find((t) => t.id === 'V1')!
  t.clips[0].name = '선박 내부'
  t.clips[1].name = 'Ocean'
  const a = create(p, 0, [sound(72), sound(65)], { ...o, operation: 'Ambient' })
  expect(a.clips.map((c) => c.name)).toEqual(['Engine Hum', 'Ocean Noise'])
})

test('credit sheet excludes private notes and evidence, but includes recorded attribution', () => {
  const a = sound(5)
  Object.assign(a.note.rights, { notes: 'Never publish', evidence: 'receipt.pdf', attribution: '=studio()' })
  const file = credits([a], 'public')
  expect(file).toContain("'=studio()")
  expect(file).not.toContain('receipt.pdf')
  expect(file).not.toContain('Never publish')
  expect(credits([a], true)).toContain('receipt.pdf')
})
test('one pinned ambient layer keeps independent loop, fades and custom output', () => {
  const p = fixture()
  const old = create(p, 1, [music], { ...o, operation: 'Music', bus: true })
  const q = apply(old, p, 1, projectLinks([music]))
  const bus = active(q).mixer!.buses[0]
  const a = create(q, 2, pool, {
    ...o,
    operation: 'Ambient',
    layers: [
      { ...layer, sourceId: ambient.id, outputId: bus.id, loop: [0.1, 1.6], fadeIn: 0.02, fadeOut: 0.06 }
    ]
  })
  const clips = a.ambientPlacements
  expect(clips.every((c) => c.metadata?.library === ambient.id)).toBe(true)
  expect(clips[0].sourceSeconds?.start).toBeCloseTo(0.1)
  expect(clips[0].audio.fadeIn).toBeCloseTo(0.02)
  expect(clips.at(-1)?.audio.fadeOut).toBeCloseTo(0.06)
  expect(a.routingSettings).toContainEqual(['A4', bus.id])
  validate(apply(a, q, 2, projectLinks(pool)))
  const locked = structuredClone(q)
  active(locked).mixer!.buses[0].locked = true
  expect(() => create(locked, 2, pool, a.options)).toThrow('locked')
})
test('invalid loop and busy protected track do not discard existing routing', () => {
  const p = fixture()
  expect(() =>
    create(p, 0, pool, { ...o, operation: 'Ambient', layers: [{ ...layer, loop: [1, 0] }] })
  ).toThrow('range')
  const a = create(p, 0, [ambient], o)
  const q = apply(a, p, 0, projectLinks([ambient]))
  expect(() =>
    create(q, 1, pool, { ...o, operation: 'Ambient', layers: [{ ...layer, outputId: 'MASTER' }] })
  ).toThrow('protected')
})
test('exclude one marker only, scale amplitude and measure only selected FX', () => {
  const p = fixture()
  const skip = events(p, 3).find((e) => e.tag === 'Highlight' && e.at === 0)!
  const a = create(p, 0, pool, {
    ...o,
    operation: 'Effects',
    intensity: 0.5,
    density: 1,
    minimumGap: 0,
    exclude: ['Cut', 'End', eventKey(skip)]
  })
  expect(a.clips).toHaveLength(1)
  expect(a.clips[0].metadata?.anchor).toBe('96000')
  expect(a.clips[0].audio.gainDb).toBeCloseTo(-18.0206)
  expect(a.unmeasured).toEqual([a.clips[0].metadata?.library])
})

test('temporary sharing violations do not lose the previous save or duplicate the backup', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'bara-lock-')), '편집.barastudio')
  await writeFile(file, 'original')
  let n = 0
  await replaceProject(file, 'original', async () => {
    if (n++ < 2) throw Object.assign(Error('sharing violation'), { code: 'EBUSY' })
    await writeFile(file, 'new')
  })
  expect(n).toBe(3)
  expect(await readFile(file, 'utf8')).toBe('new')
})
test('a concurrent modification cancels replacement after a sharing violation', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'bara-change-')), '다른 편집.barastudio')
  await writeFile(file, 'original')
  let n = 0
  await expect(
    replaceProject(file, 'original', async () => {
      n++
      await writeFile(file, 'another edit')
      throw Object.assign(Error('sharing violation'), { code: 'EPERM' })
    })
  ).rejects.toThrow('saveFailed')
  expect(n).toBe(1)
  expect(await readFile(file, 'utf8')).toBe('another edit')
})
test('an absent project that appears before creation cannot be overwritten', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'bara-create-')), 'new.barastudio')
  await expect(
    atomic(file, '{}', JSON.parse, true, async () => {
      await writeFile(file, 'someone else', { flag: 'wx' })
      return undefined
    })
  ).rejects.toThrow()
  expect(await readFile(file, 'utf8')).toBe('someone else')
})
