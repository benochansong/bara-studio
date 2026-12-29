import { describe, it, expect } from 'vitest'
import {
  active,
  mediaSchema,
  contentLength,
  newProject,
  projectSchema,
  initialTransform,
  type Project
} from '../../src/shared/project'
import { applyEditingPlan, mapFrame, checkpoint } from '../../src/renderer/src/rhythm/compile'
import { encode, decode } from '../../src/main/services/files'
import { initial, intensity, preferred, style, titles } from '../../src/shared/rhythm/profiles'
import { analyzeSequence, matchScore, reading, revision } from '../../src/shared/rhythm/context'
import { generateEditingPlan, grid, inside, scoreCut } from '../../src/shared/rhythm/director'
import { audio, tempo, visual, difference, signature, analyzeBlock } from '../../src/shared/rhythm/signal'
import { config, type Config, type Signal } from '../../src/shared/rhythm/model'
import { clicks, item } from '../fixtures/rhythm46'
import { emptyBook, makeCue } from '../../src/shared/subtitles/model'
import { RhythmService } from '../../src/main/services/rhythm'
import { frameToSample } from '../../src/shared/audio/clock'
function base() {
  const p = newProject('Rhythm', { ...newProject().settings, frameRate: { num: 30, den: 1 } })
  for (const [id, type] of [
    ['A', 'video'],
    ['B', 'video'],
    ['C', 'audio']
  ] as const) {
    const asset = {
      id,
      name: id + '.' + (type === 'video' ? 'mp4' : 'wav'),
      type,
      bytes: 1,
      folderId: null,
      originalName: id,
      copiedFrom: null,
      absolutePath: 'C:/test/' + id,
      relativePath: '',
      modifiedAt: p.createdAt,
      extension: type === 'video' ? '.mp4' : '.wav',
      mimeType: 'video/mp4',
      createdAt: p.createdAt,
      importedAt: p.createdAt,
      tags: ['Cycle'],
      labelColor: 'none',
      favorite: false,
      notes: '',
      metadata: {
        duration: 90,
        width: 3840,
        height: 2160,
        frameRate: 30,
        hasAudio: type === 'audio',
        channels: 1,
        sampleRate: 48000,
        codec: null
      },
      thumbnailKey: 'x',
      source: { type: 'local' },
      license: '',
      attribution: '',
      preview: 'supported'
    }
    p.mediaAssets.push(mediaSchema.parse(asset))
  }
  return p
}
function run(p: Project, features: Config['features'], signals: Signal[] = [], patch: Partial<Config> = {}) {
  const opt = { ...initial(), features, ...patch },
    x = analyzeSequence(p, opt, signals),
    q = generateEditingPlan(p, x, opt)
  q.decisions.forEach((d) => (d.state = 'Approved'))
  return { x, q, out: () => applyEditingPlan(p, x, q) }
}
describe('Rhythm', () => {
  for (const bpm of [60, 90, 120, 140])
    it('nonmusical click ' + bpm, () => {
      const a = audio(clicks(20, bpm), style())
      expect(Math.abs(tempo(a.beats, 1) - bpm)).toBeLessThan(0.25)
      for (const [i, b] of a.beats.entries())
        expect(Math.abs(b.at - 0.25 - (i * 60) / bpm)).toBeLessThan(0.011)
    })
  it('grid timing', () => {
    const grid1 = grid(
      [
        { at: 10, strong: true, confidence: 1 },
        { at: 30, strong: false, confidence: 1 }
      ],
      -1,
      2,
      100
    )
    expect(grid1.map((b) => b.at)).toEqual([9, 19, 29])
    expect(grid(grid1, 0, 0.5, 100).map((b) => b.at)).toEqual([9, 29])
  })
  it('energy, noise, breath, total silence', () => {
    const a = new Float32Array(8000 * 5).fill(0.00015)
    expect(audio(a, style()).silence).toEqual([])
    a.fill(0.03, 0, 8000)
    a.fill(0.008, 24000, 32000)
    a.fill(0.04, 35000)
    const r = audio(a, style())
    expect(r.silence).toHaveLength(1)
    expect(r.floor).toBeLessThan(-65)
    expect(r.silence[0].start).toBeCloseTo(1.18)
  })
  it('color, shape, flash suppression', () => {
    const v = new Uint8Array(3888 * 6)
    v.fill(255, 3888, 7776)
    v.fill(255, 3888 * 4)
    const a = visual(v, 30, 0.5)
    expect(a.boundaries.map((q) => q.type)).toEqual(['Flash', 'Hard'])
    const x = signature(v.subarray(0, 3888)),
      y = signature(v.subarray(3888, 7776))
    expect(difference(x, y)).toBeGreaterThan(0.7)
    expect(matchScore(x, y)).toBeLessThan(matchScore(x, x))
  })
  it('profiles & curve', () => {
    expect(titles).toHaveLength(20)
    for (const [i] of titles.entries())
      expect(config.safeParse({ ...initial(), profile: style(i) }).success).toBe(true)
    const p = style()
    p.arc = 9
    p.points = [
      [0, 0],
      [1, 1]
    ]
    expect(intensity(p, 0.4)).toBe(0.4)
    expect(preferred(p, 0.9)).toBeLessThan(preferred(p, 0.1))
  })
  it('typed assets and project', () => {
    const p = base()
    expect(projectSchema.safeParse(p).success).toBe(true)
  })
  it('revision, lock, one-frame, offline, reverse, VFR', () => {
    const p = base(),
      a = item(p, 0, 'V1', 0, 1),
      b = item(p, 1, 'V1', 1, 90)
    const r = revision(p)
    p.mediaAssets[0].metadata.variableFrameRate = true
    b.playbackRate = 2
    expect(r).not.toEqual(revision(p))
    const x = analyzeSequence(p, initial(), [], ['A'])
    expect(inside(x, 0, 1, true)).toBe(true)
    expect(inside(x, 10, 11, true)).toBe(true)
    expect(x.notes.some((v) => v.target === a.id && v.reason === 'Offline')).toBe(true)
    expect(run(p, ['Transition']).q.decisions).toEqual([])
  })
  it('speech split protection and repeat statistics', () => {
    const p = base(),
      s = active(p)
    item(p, 0, 'V1', 0, 240)
    item(p, 0, 'V1', 240, 120)
    s.captions = emptyBook(s)
    s.captions.tracks[0].cues.push(makeCue('S1', '한 문장', 60, 150))
    const { q, x, out } = run(p, ['Smart'])
    expect(x.stats.repeated).toBe(1)
    expect(x.stats.median).toBe(6)
    expect(scoreCut(x, 100, 0, 240, style(), 1)).toBe(0)
    expect(q.decisions[0].at).toEqual(150)
    expect(active(out()).tracks[3].clips).toHaveLength(3)
    s.captions.tracks[0].locked = true
    expect(out).toThrow('Stale')
  })
  it('cut sync, chapter and keyframe boundaries', () => {
    const p = base(),
      s = active(p)
    item(p, 0, 'V1', 0, 65, 60)
    const c = item(p, 1, 'V1', 65, 125, 90)
    const sig = analyzeBlock({
      id: c.id,
      at: 0,
      kind: 'music',
      profile: style(),
      fps: 30,
      hz: 30,
      data: new Uint8Array(clicks(6, 120).buffer)
    })
    const { out } = run(p, ['Beat'], [sig])
    expect(active(out()).tracks[3].clips[1].startFrame).toBe(68)
    c.keyframes = [{ frame: 0, value: 2, property: 'x' }]
    s.tracks[3].locked = true
    expect(run(p, ['Beat'], [sig]).q.decisions.every((d) => d.kind !== 'Beat')).toBe(true)
  })
  it('ripple, fades, retime and restore', () => {
    const p = base(),
      s = active(p),
      c = item(p, 2, 'A1', 0, 300)
    item(p, 0, 'V1', 0, 300)
    const data = new Float32Array(80000).fill(0.1)
    data.fill(0, 16000, 32000)
    s.captions = emptyBook(s)
    s.captions.tracks[0].cues = [makeCue('S1', '대사', 160, 240)]
    const sig = analyzeBlock({
      id: c.id,
      at: 0,
      kind: 'voice',
      profile: style(),
      fps: 30,
      hz: 30,
      data: new Uint8Array(data.buffer)
    })
    const { q, out } = run(p, ['Silence'], [sig])
    const after = active(out()),
      delta = q.decisions[0].delta
    expect(contentLength(after)).toBe(300 + delta)
    expect(after.captions?.tracks[0].cues[0].startFrame).toBe(160 + delta)
    expect(mapFrame(160, q.decisions)).toBe(160 + delta)
    expect(mapFrame(160 + delta, q.decisions, true)).toBe(160)
    expect(after.tracks[4].clips[0]).toMatchObject({ audio: { fadeOut: 0.008 } })
    expect(active(decode(encode(checkpoint(p, q)))).rhythm?.checkpoint.id).toBe(q.id)
    s.tracks[4].locked = true
    expect(run(p, ['Silence'], [sig]).q.decisions).toHaveLength(0)
  })
  for (const mode of ['J', 'L', 'Audio'] as const)
    it(mode + ' separate handles', () => {
      const p = base()
      for (let i = 0; i < 2; i++) {
        item(p, 0, 'V1', i * 90, 90, 90)
        item(p, 2, 'A4', i * 90, 90, 90)
      }
      const { out } = run(p, [mode]),
        s = active(out())
      expect(s.tracks[3].clips[1].startFrame).toBe(90)
      if (mode === 'Audio')
        expect(s.tracks[7].clips[0]).toMatchObject({ audio: { edit: { outCurve: { type: 'power' } } } })
      else expect(s.tracks[7].clips[1].startFrame).toBe(mode === 'J' ? 85 : 95)
    })
  it('transition handles, idempotence & atomic rejection', () => {
    const p = base()
    item(p, 0, 'V1', 0, 90, 90)
    const b = item(p, 1, 'V1', 90, 90, 90)
    const { q, x, out } = run(p, ['Transition']),
      a = out()
    expect(active(a).transitions).toHaveLength(1)
    expect(applyEditingPlan(a, x, q)).toBe(a)
    q.decisions[0].to = 1000
    expect(out).toThrow()
    expect(active(p).transitions).toBeUndefined()
    b.sourceSeconds!.start = 0
    expect(run(p, ['Transition']).q.decisions).toHaveLength(0)
  })
  it('graphic reading and permitted overlays', () => {
    const p = base(),
      c = item(p, 0, 'V1', 0, 240)
    c.name = 'Cycle'
    expect(run(p, ['BRoll']).q.decisions).toHaveLength(0)
    expect(active(run(p, ['BRoll'], [], { allowed: ['B'] }).out()).tracks[2].clips).toHaveLength(1)
    const text = {
      ...c,
      assetId: null,
      type: 'text' as const,
      text: { value: '₩ 200,000,000', size: 20, color: '#ffffff', font: 'Arial' },
      transform: initialTransform
    }
    expect(reading(text, 30, 2)).toBeGreaterThan(60)
  })
  it('ramp duration', () => {
    const p = base()
    item(p, 0, 'V1', 0, 240)
    const s = active(run(p, ['Ramp']).out())
    expect(s.tracks[3].clips[0].remap?.mode).toBe('speed')
    expect(contentLength(s)).toBe(240)
  })
  for (const [num, den] of [
    [24000, 1001],
    [24, 1],
    [25, 1],
    [30000, 1001],
    [30, 1],
    [50, 1],
    [60000, 1001],
    [60, 1]
  ])
    it('sample ' + num + '/' + den, () => {
      expect(frameToSample(num, { num, den }, 48000)).toBe(48000 * den)
    })
  it('IPC rejects a path or extra args', async () => {
    const service = new RhythmService(async () => {
      throw Error()
    })
    expect((await service.handle({ op: 'sample', path: 'file' }, 'ff')).error).toBe('Invalid')
  })
})

describe('Editing Director · guards', () => {
  it('uses a real slip for a materially closer candidate', () => {
    const p = base(),
      l = item(p, 0, 'V1', 0, 90, 60),
      r = item(p, 1, 'V1', 90, 90, 60)
    const profile = style()
    const matching = signature(new Uint8Array(3888).map((_, i) => (i % 2 ? 255 : 0)))
    const first = signature(new Uint8Array(3888))
    const common = analyzeBlock({
      id: l.id,
      at: 0,
      hz: 30,
      fps: 30,
      kind: 'picture',
      profile,
      data: new Uint8Array(3888)
    })
    const { out, q } = run(
      p,
      ['Match'],
      [
        { ...common, last: matching },
        { ...common, id: r.id, first, heads: [{ offset: 4, value: matching }] }
      ]
    )
    expect(q.decisions[0].to).toBe(94)
    const after = active(out()).tracks[3].clips[1]
    expect(after.startFrame).toBe(90)
    expect(after.sourceInFrame).toBe(64)
  })
  it('preserves reverse and freeze mappings', () => {
    const p = base(),
      l = item(p, 0, 'V1', 0, 90, 60),
      r = item(p, 1, 'V1', 90, 90, 60)
    l.remap = { ...defaults(90), reverse: true }
    r.holdSeconds = 3
    expect(run(p, ['Ramp', 'Transition']).q.decisions).toHaveLength(0)
  })
  it('rejects duplicate edits and respects selected scope', () => {
    const p = base(),
      l = item(p, 0, 'V1', 0, 90, 60)
    item(p, 1, 'V1', 90, 90, 60)
    expect(run(p, ['Transition'], [], { mode: 'Assisted', scope: [l.id] }).q.decisions).toHaveLength(0)
    const v = run(p, ['Transition'])
    v.q.decisions.push({ ...v.q.decisions[0], id: crypto.randomUUID() })
    expect(v.out).toThrow('Stale')
    expect(active(p).transitions).toBeUndefined()
  })
  it('cannot ripple under locked captions or manual protection', () => {
    const p = base(),
      s = active(p),
      c = item(p, 2, 'A1', 0, 300)
    const data = new Float32Array(80000).fill(0.1)
    data.fill(0, 16000, 32000)
    const sig = analyzeBlock({
      id: c.id,
      at: 0,
      kind: 'voice',
      profile: style(),
      fps: 30,
      hz: 30,
      data: new Uint8Array(data.buffer)
    })
    expect(
      run(p, ['Silence'], [sig], { regions: [{ start: 60, end: 120, locked: true, reason: 'Manual' }] }).q
        .decisions
    ).toHaveLength(0)
    s.captions = emptyBook(s)
    s.captions.tracks[0].locked = true
    s.captions.tracks[0].cues = [makeCue('S1', 'lock', 200, 250)]
    expect(run(p, ['Silence'], [sig]).q.decisions).toHaveLength(0)
  })
  it('tempo changes follow local onset times', () => {
    const c = new Float32Array(160000)
    c.set(clicks(10, 60))
    c.set(clicks(10, 120), 80000)
    const b = audio(c, style()).beats
    expect(
      tempo(
        b.filter((v) => v.at < 10),
        1
      )
    ).toBeCloseTo(60)
    expect(
      tempo(
        b.filter((v) => v.at > 10),
        1
      )
    ).toBeCloseTo(120)
  })
  it('restores after stale project edits and a failed validation', () => {
    const p = base()
    item(p, 0, 'V1', 0, 90, 60)
    item(p, 1, 'V1', 90, 90, 60)
    const { q, x } = run(p, ['Transition']),
      restored = decode(encode(checkpoint(p, q)))
    const first = applyEditingPlan(restored, x, q)
    expect(active(first).transitions).toHaveLength(1)
    active(restored).tracks[3].clips[0].durationFrames = 88
    expect(() => applyEditingPlan(restored, x, q)).toThrow('Stale')
  })
})
import { defaults } from '../../src/shared/time/model'
