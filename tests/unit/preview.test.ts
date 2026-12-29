import { it, expect, vi } from 'vitest'
import {
  active,
  newProject,
  initialTransform,
  type MediaAsset,
  type TimelineClip
} from '../../src/shared/project'
import {
  broadcast,
  convertFrameRate,
  framesToSeconds,
  secondsToFrames,
  timecode,
  timecodeToFrames,
  clampFrame
} from '../../src/renderer/src/features/time'
import { Transport, range, speeds } from '../../src/renderer/src/preview/transport'
import { SequenceProvider, mediaTime, assetRate } from '../../src/renderer/src/preview/provider'
import { FrameCache, contain, resolution, QualityController } from '../../src/renderer/src/preview/render'
import { safeArea, anchored, defaults } from '../../src/renderer/src/preview/view'
import { db } from '../../src/renderer/src/preview/meter'
const rate = { num: 30, den: 1 }
const asset = { id: 'm', type: 'video', metadata: { frameRate: 24, duration: 10 } } as MediaAsset
function setup() {
  const a = new Transport('source'),
    b = new Transport('program')
  a.configure(asset, 240, { num: 24, den: 1 }, 320, 180, true)
  b.configure(null, 300, rate, 1920, 1080, true)
  a.other = b
  b.other = a
  return { a, b }
}
for (const r of [...[24, 25, 30, 50, 60].map((num) => ({ num, den: 1 })), ...broadcast]) {
  it('round trips ' + r.num + '/' + r.den, () => {
    for (const n of [0, 1, 29, 30, 1799, 1800, 17982, 107892, 200001, 1e8]) {
      expect(secondsToFrames(framesToSeconds(n, r), r)).toBe(n)
      for (const drop of [false, true]) expect(timecodeToFrames(timecode(n, r, drop), r, drop)).toBe(n)
    }
  })
}
it('drops labels at minute boundaries except every tenth minute', () => {
  for (const k of [1, 2]) {
    const r = broadcast[k]
    expect(timecode(1800 * k, r, true)).toBe('00:01:00;0' + 2 * k)
    expect(timecode(17982 * k, r, true)).toBe('00:10:00;00')
    expect(timecodeToFrames('00:01:00;01', r, true)).toBeNull()
  }
})
it.each(['', '12xx', '00006000', '00:00:00:30', '00:60:00:00', '-1', '00:00:12;00'])(
  'rejects invalid %s',
  (s) => expect(timecodeToFrames(s, rate)).toBeNull()
)
it('reads compact TC and clamps to last included frame', () => {
  expect(timecodeToFrames('0130', rate)).toBeNull()
  expect(timecodeToFrames('0129', rate)).toBe(59)
  expect(clampFrame(Infinity, 30)).toBe(29)
  expect(clampFrame(-1, 30)).toBe(0)
})
it('isolates play, pause, stop, seek and reset', () => {
  const { a, b } = setup()
  expect(a.get().playing).toBe(false)
  a.seek(3)
  a.step(-1)
  expect(a.get().frame).toBe(2)
  a.step(1)
  a.toggle()
  expect(a.get().playing).toBe(true)
  b.play()
  expect(a.get().playing).toBe(false)
  expect(a.get().frame).toBe(3)
  b.pause()
  expect(b.get().playing).toBe(false)
  a.stop()
  expect(a.get().frame).toBe(0)
  a.reset()
  expect(a.get().asset).toBeNull()
})
it('uses the latest seek request', () => {
  const { a } = setup()
  for (let i = 0; i < 150; i++) a.seek(i)
  expect(a.get()).toMatchObject({ frame: 149, request: 150, playing: false })
})
it('converts one-frame inclusive selection to exclusive out and keeps per asset', () => {
  const { a } = setup()
  a.seek(14)
  a.mark('in')
  a.mark('out')
  expect(a.selection()).toMatchObject({ sourceInFrame: 14, sourceOutFrame: 15 })
  a.step(-1)
  a.mark('out')
  expect(a.get().notice).toBe('invalidRange')
  a.loop()
  expect(range(a.get())).toEqual([14, 15])
  a.stop()
  expect(a.get().frame).toBe(14)
  a.loop('entire')
  expect(range(a.get())).toEqual([0, 240])
  a.configure({ ...asset, id: 'b' }, 20, rate, 320, 180, true)
  expect(a.get().inFrame).toBeNull()
  a.configure(asset, 240, rate, 320, 180, true)
  expect(a.get().outFrame).toBe(15)
  a.mark('clear')
  expect(a.get().inFrame).toBeNull()
})
it('volume 0 restores last gain and mute does not change speed', () => {
  const { a } = setup()
  a.volume(42)
  a.mute()
  expect(a.get().muted).toBe(true)
  a.mute()
  expect(a.get().volume).toBe(42)
  a.volume(0)
  a.mute()
  expect(a.get().volume).toBe(42)
  for (const speed of speeds) {
    a.play(false, speed)
    expect(a.get().speed).toBe(speed)
  }
})
it('JKL shuttles up to 4x', () => {
  const { a } = setup()
  for (const speed of [1, 2, 4]) {
    a.shuttle(true)
    expect(a.get()).toMatchObject({ reverse: true, speed })
  }
  a.shuttle(false)
  expect(a.get().speed).toBe(1)
})
it('resolves clip ranges, source offsets, hidden tracks, priority and gaps', () => {
  const p = newProject(),
    tracks = active(p).tracks
  p.mediaAssets.push(asset)
  const c: TimelineClip = {
    assetId: 'm',
    id: 'one',
    type: 'video',
    trackId: 'V1',
    name: 'test',
    startFrame: 10,
    durationFrames: 60,
    sourceInFrame: 24,
    sourceOutFrame: 72,
    transform: initialTransform,
    enabled: true,
    effects: [],
    keyframes: []
  }
  tracks[3].clips.push(c)
  tracks[0].clips.push({ ...c, id: 'two', trackId: 'V4', durationFrames: 15 })
  const provider = new SequenceProvider(p)
  expect(provider.at(9).visual).toBeUndefined()
  expect(provider.at(10).visual?.id).toBe('two')
  expect(provider.at(25).visual?.id).toBe('one')
  expect(mediaTime(provider.at(40).visual!, 40, rate)).toBe(2)
  expect(convertFrameRate(30, rate, assetRate(asset, rate))).toBe(24)
  expect(provider.at(69).visual).toBeTruthy()
  expect(provider.at(70).visual).toBeUndefined()
  tracks[0].visible = false
  expect(new SequenceProvider(p).at(10).visual?.id).toBe('one')
  c.playbackRate = 2
  expect(new SequenceProvider(p).at(40).visual).toBeUndefined()
})
it('cache reuses frames, promotes hits and closes on eviction, oversize and clear', () => {
  const cache = new FrameCache<{ close: () => void }>(100, 2),
    close = vi.fn()
  cache.put('a', { close }, 40)
  cache.put('b', { close }, 40)
  expect(cache.get('a')).toBeDefined()
  cache.put('c', { close }, 40)
  expect(cache.get('b')).toBeUndefined()
  expect(cache.hits).toBe(1)
  cache.put('big', { close }, 101)
  expect(cache.used).toBe(80)
  cache.clear()
  expect(close).toHaveBeenCalledTimes(4)
  expect(cache.used).toBe(0)
})
it('computes canvas size and pillarboxes portrait media', () => {
  expect(resolution(3840, 2160, 8)).toEqual([480, 270])
  expect(contain(200, 100, 50, 100)).toEqual([75, 0, 50, 100])
})
it('quality hysteresis prevents rapid oscillation', () => {
  const q = new QualityController()
  expect(q.sample(0.5, 5000)).toBe(2)
  expect(q.sample(0.5, 6000)).toBe(2)
  for (const t of [7000, 8000, 9000, 10000]) q.sample(1, t)
  expect(q.divisor).toBe(1)
})
it('uses adjustable safe areas and pointer relative zoom', () => {
  expect(safeArea(90, 10, 20)).toMatchObject({ top: '5%', right: '15%', bottom: '25%' })
  expect(anchored(1, 1, -1, 0, 0, 50, 50)).toEqual({ x: -10, y: -10, zoom: 120 })
  expect(defaults.zoom).toBe(0)
})
it('meters calculate peak rather than generating movement', () => {
  expect(db(new Float32Array(3))).toBe(-Infinity)
  expect(db(new Float32Array([0.1, -0.5, 0.2]))).toBeCloseTo(-6.02, 2)
})
