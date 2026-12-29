import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState } from 'react'
import type { MediaAsset, TimelineTrack } from '../../../shared/project'
import type { Clip } from '../../../shared/audio/model'
import { amplitude, clamp, envelope, dbToGain } from '../../../shared/audio/dsp'
import { audioPosition, bounds, type Clock } from '../../../shared/audio/clock'
import { resolution, stride } from '../../../shared/audio/wave'
import { useAudio, send } from './playback'
import { fade } from './state'
import { useNative, useLabel } from '../components/engine/state'
import { usePreferencesStore } from '../stores/preferences'
import { useProjectStore } from '../stores/editor'
import { sequenceSettings } from '../../../shared/project'
import './audio.css'
type Props = {
  clip: Clip
  track: TimelineTrack
  asset: MediaAsset
  clock: Clock
  from: number
  length: number
  small?: boolean
}
type TileReply = Awaited<ReturnType<typeof send>>
type Tile = { token: string; refs: number; pending: boolean; data: Promise<TileReply> }
// Repeated cuts often show the same source interval. Keep a tile only while visible.
const visibleTiles = new WeakMap<MediaAsset, Map<string, Tile>>()
function acquire(asset: MediaAsset, stream: number, start: number, size: number, version: number) {
  let tiles = visibleTiles.get(asset)
  if (!tiles) {
    tiles = new Map()
    visibleTiles.set(asset, tiles)
  }
  const key = [stream, start, size, version].join('/')
  let page = tiles.get(key)
  if (!page) {
    const token = crypto.randomUUID()
    const entry: Tile = {
      token,
      refs: 0,
      pending: true,
      data: new Promise<TileReply>((done) => {
        void Promise.resolve().then(() =>
          task(async () => {
            if (!tiles?.has(key) || tiles.get(key)?.token !== token) {
              done({ cancelled: true })
              return
            }
            done(await send({ op: 'tile', id: asset.id, stream, token, start, size, count: tileSize }))
          })
        )
      })
    }
    tiles.set(key, entry)
    page = entry
    void entry.data.then((result) => {
      entry.pending = false
      if (!result.tile && tiles?.get(key) === entry) tiles.delete(key)
    })
  }
  page.refs++
  return {
    data: page.data,
    release() {
      if (--page.refs === 0 && tiles?.get(key) === page) {
        tiles.delete(key)
        if (page.pending) void send({ op: 'cancel', token: page.token })
      }
    }
  }
}
const tileSize = 2048
let active = 0
const queue: (() => void)[] = []
async function task(fn: () => Promise<void>) {
  if (active >= 4) await new Promise<void>((r) => queue.push(r))
  active++
  try {
    await fn()
  } finally {
    active--
    queue.shift()?.()
  }
}
export function Wave({ clip: c, track, asset, clock, from, length, small }: Props) {
  const status = useNative().caps.status
  const ref = useRef<HTMLCanvasElement>(null),
    l = useLabel(),
    [failure, set] = useState('')
  const detail = usePreferencesStore((x) => x.waveDetail)
  const scale = useAudio((x) => x.scale),
    split = useAudio((x) => x.split),
    rms = useAudio((x) => x.rms),
    post = useAudio((x) => x.post),
    rev = useAudio((x) => x.version)
  const [box, resize] = useState([0, 0])
  useEffect(() => {
    const ob = new ResizeObserver(([v]) =>
      resize([Math.round(v.contentRect.width), Math.round(v.contentRect.height)])
    )
    ob.observe(ref.current!)
    return () => ob.disconnect()
  }, [])
  useEffect(() => {
    const [width, h] = box,
      w = Math.min(width, 8192)
    if (status === 'checking' || !w || !h || !length) return
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!
    canvas.width = w
    canvas.height = h
    canvas.dataset.ready = 'loading'
    const stream = c.streams?.a ?? asset.streams?.a ?? -1,
      s = asset.metadata.audioStreams?.find((v) => v.index === stream) ?? asset.metadata.audioStreams?.[0]
    const hz = s?.sample ?? asset.metadata.sampleRate ?? clock.sampleRate
    const stereo = split && (s?.channels ?? asset.metadata.channels) !== 1
    const rows = stereo ? 2 : 1,
      step = length / w,
      div = h / rows
    const b = bounds(c, clock),
      gain = amplitude(c, track, clock.sampleRate, b.start, b.length)
    const edited = post,
      tiles = new Map<number, Float32Array>(),
      releases: (() => void)[] = [],
      blocks = new Set<number>()
    const map = Array.from({ length: w }, (_, i) => audioPosition(c, clock, from + i * step))
    const speed = map.reduce((m, v) => Math.max(m, Math.abs(v.speed)), 0.01)
    const size = resolution(((step * hz) / clock.sampleRate) * speed * detail),
      span = size * tileSize
    const visible = map.map(({ time, speed, silent }) => {
      const other = time + (speed * step) / clock.sampleRate
      const a = Math.max(0, Math.floor((Math.min(time, other) * hz) / size)),
        z = Math.max(a + 1, Math.ceil((Math.max(time, other) * hz) / size))
      if (!silent)
        for (let k = Math.floor(a / tileSize); k <= Math.floor((z - 1) / tileSize); k++) blocks.add(k)
      return { a, z, silent }
    })
    let dead = false
    function draw() {
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = small ? '#080d19aa' : '#121822'
      ctx.fillRect(0, 0, w, h)
      for (let row = 0; row < rows; row++) {
        const center = div * (row + 0.5)
        ctx.fillStyle = '#516073'
        ctx.fillRect(0, Math.floor(center), w, 1)
        if (!small)
          for (let i = 1; i < 10; i++) {
            ctx.fillStyle = '#96aac717'
            ctx.fillRect(Math.round((i * w) / 10), 0, 1, h)
          }
      }
      for (const [a, z] of c.audio.edit?.silences ?? []) {
        ctx.fillStyle = '#fbbf2438'
        ctx.fillRect((a - from) / step, 0, (z - a) / step, h)
      }
      let max = 0
      visible.forEach(({ a, z, silent }, i) => {
        const local = from + i * step,
          v = edited ? gain(local) : 1
        const amp = edited && (c.audio.muted || track.muted || !c.enabled || track.enabled === false) ? 0 : v
        for (let row = 0; row < rows; row++) {
          let lo = Infinity,
            hi = -Infinity,
            square = 0,
            n = 0
          for (let k = a; !silent && k < z; k++) {
            const data = tiles.get(Math.floor(k / tileSize))
            if (!data) continue
            const base = (k % tileSize) * stride,
              count = data[base + 6]
            for (let ch = stereo ? row : 0; ch <= (stereo ? row : 1); ch++) {
              const ix = base + ch * 3
              lo = Math.min(lo, data[ix])
              hi = Math.max(hi, data[ix + 1])
              square += data[ix + 2] ** 2 * count
              n += count
            }
          }
          if (!n) continue
          const peak = Math.max(Math.abs(lo), Math.abs(hi)) * amp
          max = Math.max(max, peak)
          const y = (x: number) => div * (row + 0.5 - clamp(x * scale * amp, -1, 1) * 0.48)
          if (peak > 0) {
            ctx.fillStyle = peak >= 1 ? '#ef4444' : small ? '#dcfaff' : row ? '#76baff' : '#62e6c4'
            ctx.fillRect(i, y(hi), 1, Math.max(1.5, y(lo) - y(hi)))
            if (rms && size > 1) {
              const v = Math.sqrt(square / n)
              ctx.fillStyle = small ? '#7acbea' : '#167e9c'
              ctx.fillRect(i, y(v), 1, y(-v) - y(v))
            }
          }
        }
      })
      if (edited) {
        ctx.strokeStyle = '#ffdb8d'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        for (let i = 0; i < w; i++) {
          const n = from + i * step
          const relative = dbToGain(
            envelope(c.audio.edit?.points, (n * (c.audio.edit?.hz ?? clock.sampleRate)) / clock.sampleRate)
          )
          const y =
            h * (1 - clamp((!small && c.audio.edit?.points?.length ? relative : gain(n)) * 0.65, 0, 0.98))
          if (i) ctx.lineTo(i, y)
          else ctx.moveTo(i, y)
        }
        ctx.stroke()
      }
      canvas.dataset.peak = String(max)
    }
    draw()
    set('')
    if (!blocks.size) canvas.dataset.ready = 'true'
    const fetch = async (index: number) => {
      const shared = acquire(asset, stream, index * span, size, rev)
      releases.push(shared.release)
      const v = await shared.data
      if (dead) return
      if (v.tile) {
        tiles.set(index, v.tile)
        if (tiles.size === blocks.size) {
          draw()
          canvas.dataset.ready = 'true'
        }
      } else if (!v.cancelled) {
        set(v.error ?? 'processing')
        canvas.dataset.ready = 'error'
      }
    }
    const delay = window.setTimeout(
      () => {
        for (const k of blocks) void fetch(k)
      },
      small ? 85 : 15
    )
    return () => {
      dead = true
      clearTimeout(delay)
      for (const release of releases) release()
    }
  }, [c, track, clock, asset, from, length, box, scale, split, rms, post, small, rev, status, detail])
  return (
    <>
      <canvas ref={ref} className="aud-wave" aria-label={l(...ui55.audio.uiAudioWaveform)} />
      {failure && (
        <span className="aud-failure">
          {l(...ui55.audio.uiAudioUnavailable)} · {failure}
        </span>
      )}
    </>
  )
}
export function Strip({
  c,
  t,
  asset,
  w,
  first,
  last,
  selected
}: {
  c: Clip
  t: TimelineTrack
  asset: MediaAsset
  w: number
  first: number
  last: number
  selected: boolean
}) {
  const clock = useProjectStore((s) => sequenceSettings(s.project)),
    visible = useAudio((s) => s.visible)
  const l = useLabel(),
    b = bounds(c, clock)
  const left = clamp(Math.floor(first), 0, w),
    width = Math.min(w - left, Math.ceil(last - left))
  if (!visible || width < 1) return null
  return (
    <>
      <span className="aud-strip" style={{ left, width }}>
        <Wave
          clip={c}
          track={t}
          asset={asset}
          clock={clock}
          small
          from={Math.round((left / w) * b.length)}
          length={Math.ceil((width / w) * b.length)}
        />
      </span>
      {selected &&
        w >= 45 &&
        (['in', 'out'] as const).map((side) => {
          const pct = clamp(
            (((side === 'in' ? c.audio.fadeIn : c.audio.fadeOut) ?? 0) * clock.sampleRate) / b.length
          )
          return (
            <span
              key={side}
              role="slider"
              aria-valuemin={0}
              aria-valuemax={b.length}
              aria-valuenow={Math.round(pct * b.length)}
              aria-label={side === 'in' ? l(...ui55.common.uiFadeIn) : l(...ui55.common.uiFadeOut)}
              className="aud-handle"
              style={{ [side === 'in' ? 'left' : 'right']: Math.max(3, Math.min(w - 12, pct * w - 4)) }}
              onPointerDown={(e) => {
                e.stopPropagation()
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerMove={(e) => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                e.stopPropagation()
                const r = e.currentTarget.parentElement!.getBoundingClientRect()
                e.currentTarget.style[side === 'in' ? 'left' : 'right'] =
                  clamp(side === 'in' ? e.clientX - r.left : r.right - e.clientX, 0, r.width - 9) + 'px'
              }}
              onClick={(e) => e.stopPropagation()}
              onPointerUp={(e) => {
                e.stopPropagation()
                const r = e.currentTarget.parentElement!.getBoundingClientRect()
                fade(
                  c,
                  side,
                  Math.round(
                    clamp((side === 'in' ? e.clientX - r.left : r.right - e.clientX) / r.width) * b.length
                  )
                )
              }}
            />
          )
        })}
    </>
  )
}
