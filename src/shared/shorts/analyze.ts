import { analyzeBlock } from '../rhythm/signal'
import { initial } from '../rhythm/profiles'
import type { Request, Reply } from '../rhythm/ipc'
import type { Analysis } from './context'
import type { Point, Options } from './schema'
import { clamp } from './reframe'
import type { MediaAsset } from '../project'
// 48 x 27 RGB samples from the shared scene-analysis decoder. A lost patch is not a face or speaker prediction.
export function salient(rgb: Uint8Array) {
  const energy = Array<number>(48).fill(0)
  for (let y = 2; y < 21; y++)
    for (let x = 1; x < 47; x++) {
      const i = 3 * (48 * y + x)
      for (const k of [i, i + 1, i + 2])
        energy[x] += Math.max(0, Math.abs(rgb[k] - rgb[k - 3]) + Math.abs(rgb[k] - rgb[k - 144]) - 14)
    }
  const scores = energy.map((_, x) =>
    energy.reduce((s, v, i) => s + Math.max(0, 1 - Math.abs(x - i) / 7) * v, 0)
  )
  const max = Math.max(...scores)
  return max > 0 ? (scores.indexOf(max) + 0.5) / 48 : 0.5
}
export async function focusImages(
  assets: MediaAsset[],
  sample: (q: Request) => Promise<Reply>,
  signal: AbortSignal
) {
  const result: Record<string, number> = {}
  for (const m of assets.filter((x) => x.type === 'image').slice(0, 120)) {
    signal.throwIfAborted()
    const v = await sample({
      op: 'sample',
      token: crypto.randomUUID(),
      id: m.id,
      start: 0,
      seconds: 1,
      kind: 'image',
      stream: -1,
      hz: 1
    })
    if (v.data?.length) result[m.id] = salient(v.data)
  }
  return result
}
export function tracker(o: Options) {
  const reg = [...o.regions].sort((x, y) => y.priority - x.priority)[0]
  let x = Math.round((reg?.x ?? o.focusX) * 47),
    y = Math.round((reg?.y ?? o.focusY) * 26)
  const w = clamp(Math.round((reg?.w ?? 0.12) * 24), 1, 5),
    h = clamp(Math.round((reg?.h ?? 0.16) * 13.5), 1, 4)
  let model: number[] = []
  const result: Point[] = []
  function add(rgb: Uint8Array, frame: number) {
    const patch = (x: number, y: number) => {
      const z: number[] = []
      for (let j = -h; j <= h; j++)
        for (let i = -w; i <= w; i++) {
          const k = 3 * (48 * clamp(y + j, 0, 26) + clamp(x + i, 0, 47))
          z.push(rgb[k], rgb[k + 1], rgb[k + 2])
        }
      return z
    }
    if (!model.length) {
      if (!reg) {
        let sx = 0,
          sy = 0,
          total = 0
        for (let j = 3; j < 24; j++)
          for (let i = 2; i < 46; i++) {
            const k = (j * 48 + i) * 3,
              d = Math.max(0, Math.abs(rgb[k] - rgb[k - 3]) + Math.abs(rgb[k + 1] - rgb[k - 2]) - 18)
            sx += i * d
            sy += j * d
            total += d
          }
        if (total) {
          x = Math.round(sx / total)
          y = Math.round(sy / total)
        }
      }
      model = patch(x, y)
    }
    let best = Infinity,
      nx = x,
      ny = y
    for (let j = Math.max(0, y - 4); j <= Math.min(26, y + 4); j++)
      for (let i = Math.max(0, x - 6); i <= Math.min(47, x + 6); i++) {
        const next = patch(i, j)
        const error =
          next.reduce((n, v, k) => n + Math.abs(v - model[k]), 0) / model.length +
          0.42 * Math.hypot(i - x, j - y)
        if (error < best) {
          best = error
          nx = i
          ny = j
        }
      }
    const confident = clamp(1 - best / 41)
    if (!reg?.locked && confident > 0.25) {
      x = nx
      y = ny
    }
    result.push({ frame, x: (x + 0.5) / 48, y: (y + 0.5) / 27, confidence: confident })
  }
  return { add, result }
}
export async function scan(
  asset: MediaAsset,
  o: Options,
  fps: number,
  sample: (q: Request) => Promise<Reply>,
  signal: AbortSignal,
  progress: (v: number) => void
) {
  const start = Date.now(),
    duration = asset.type === 'image' ? 1 : asset.metadata.duration,
    token = crypto.randomUUID(),
    hz = asset.type === 'image' ? 1 : (duration ?? 0) > 300 ? 3 : 8
  if (!duration || duration < 1) throw Error('duration')
  const result: Analysis = {
      boundaries: [],
      energy: [],
      tracking: [],
      beats: [],
      hits: 0,
      blocks: 0,
      elapsed: 0
    },
    track = tracker(o)
  const cancel = () => void sample({ op: 'stop', token }).catch(() => {})
  signal.addEventListener('abort', cancel, { once: true })
  try {
    const kinds =
      asset.type === 'audio'
        ? (['audio'] as const)
        : asset.metadata.hasAudio
          ? (['video', 'audio'] as const)
          : asset.type === 'image'
            ? (['image'] as const)
            : (['video'] as const)
    let source = ''
    for (let at = 0; at < duration; at += 20) {
      for (const kind of kinds) {
        signal.throwIfAborted()
        const v = await sample({
          op: 'sample',
          token,
          id: asset.id,
          start: at,
          seconds: Math.min(20, duration - at),
          kind,
          stream: -1,
          hz
        })
        signal.throwIfAborted()
        if (!v.data) throw Error(v.error || 'media')
        if (source && v.revision !== source) throw Error('stale')
        source = v.revision ?? ''
        result.blocks++
        if (v.hit) result.hits++
        const data = v.data
        const info = analyzeBlock({
          id: asset.id,
          kind: kind === 'audio' ? 'music' : 'picture',
          at: Math.round(at * fps),
          fps,
          hz,
          profile: initial().profile,
          data
        })
        if (kind !== 'audio') {
          result.boundaries.push(...info.boundaries.filter((x) => x.type !== 'Flash').map((x) => x.at))
          for (let k = 0; k + 3888 <= data.length; k += 3888)
            track.add(data.subarray(k, k + 3888), Math.round((at + k / 3888 / hz) * fps))
        } else {
          result.energy.push(...info.energy)
          result.beats.push(...info.beats.map((b) => b.at))
        }
      }
      progress(Math.min(1, (at + 20) / duration))
    }
    return { ...result, tracking: track.result, elapsed: Date.now() - start }
  } finally {
    signal.removeEventListener('abort', cancel)
  }
}
