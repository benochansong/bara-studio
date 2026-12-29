import {
  active,
  initialTransform,
  newProject,
  type TimelineClip,
  type Sequence,
  type Project
} from '../src/shared/project'
import { makeTrack } from '../src/renderer/src/timeline/factory'
import { emptyBook, makeCue } from '../src/shared/subtitles/model'
export const scales = [
  [100, 10, 200, 1000],
  [500, 20, 1000, 5000],
  [1000, 30, 2000, 20000],
  [5000, 50, 5000, 50000],
  [10000, 100, 10000, 100000]
]
export function captions(s: Sequence, n: number, end: number, prefix = '한글 자막') {
  const book = emptyBook(s)
  const t = book.tracks[0]
  t.id = 'captions-' + s.id
  t.cues = Array.from({ length: n }, (_, i) => ({
    ...makeCue(t.id, prefix + ' ' + (i + 1), Math.floor((i * end) / n), Math.floor(((i + 1) * end) / n)),
    id: s.id + '-line-' + i
  }))
  s.captions = book
}
export function stress([n, tracks, cues, marks]: number[]): Project {
  const p = newProject('Large_Project_' + n + '_Clips'),
    s = active(p)
  p.id = 'large-' + n
  p.activeSequenceId = s.id = 'main' + n
  const end = 324000
  let seed = 530
  const roll = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
  s.tracks = Array.from({ length: tracks }, (_, i) => ({
    ...makeTrack('video', i),
    id: 'v' + i,
    name: 'Track ' + i
  }))
  for (let i = 0; i < n; i++) {
    const t = s.tracks[i % tracks],
      length = Math.ceil((n - (i % tracks)) / tracks),
      j = Math.floor(i / tracks)
    const startFrame = Math.floor((end * j) / length),
      durationFrames = Math.floor((end * (j + 1)) / length) - startFrame - (j + 1 === length ? 0 : 3)
    const id = 'c' + i
    const clip: TimelineClip = {
      type: 'text',
      assetId: null,
      id,
      name: 'Segment ' + i,
      trackId: t.id,
      startFrame,
      durationFrames,
      enabled: true,
      transform: { ...initialTransform },
      sourceInFrame: 0,
      sourceOutFrame: durationFrames,
      effects: [],
      keyframes: [],
      text: { value: 'TEST ' + i, font: 'Arial', color: '#FFFFFF', size: 32 },
      animation: {
        version: 1,
        channels: [
          {
            field: 'x',
            enabled: true,
            id: 'a' + i,
            keys: Array.from({ length: marks / n }, (_, j) => ({
              id: 'k' + j,
              frame: Math.floor((j * durationFrames * n) / marks),
              mode: 'linear',
              value: Math.round(roll() * 100)
            }))
          }
        ]
      }
    }
    t.clips.push(clip)
  }
  captions(s, cues, end)
  s.markers = Array.from({ length: 100 }, (_, i) => ({
    id: 'm' + i,
    name: 'Chapter ' + (i + 1),
    frame: i * 3240,
    durationFrames: 3240
  }))
  return p
}
