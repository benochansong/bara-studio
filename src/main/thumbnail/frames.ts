import { spawn } from 'node:child_process'
import { basename } from 'node:path'
import { lstat } from 'node:fs/promises'
import { imageSize } from 'image-size'
import { createCanvas, type Image } from '@napi-rs/canvas'
import { ratio } from '../../shared/engine'
import { clamp } from '../../shared/graphics/model'
import { asset, uid } from '../../shared/thumbnail/model'
import type { Scan, Video, Option } from '../../shared/thumbnail/ipc'
import { restricted, run } from '../engine/runner'
import { probe, selectStream } from '../engine/probe'
import { decode, type Media } from './render'
export function analyze(image: Image) {
  const w = 160,
    h = 100,
    c = createCanvas(w, h),
    ctx = c.getContext('2d')
  ctx.drawImage(image, 0, 0, w, h)
  const d = ctx.getImageData(0, 0, w, h).data,
    light = new Float32Array(w * h),
    signature = new Uint8Array(160)
  let sum = 0,
    sq = 0,
    edge = 0,
    x = 0,
    y = 0,
    left = 0,
    right = 0
  for (let i = 0; i < w * h; i++) {
    const v = (light[i] = d[4 * i] * 0.2126 + d[4 * i + 1] * 0.7152 + d[4 * i + 2] * 0.0722)
    sum += v
    sq += v * v
    if (i % 10 === 5 && Math.floor(i / w) % 10 === 5)
      signature[Math.floor(i / w / 10) * 16 + Math.floor((i % w) / 10)] = v
    if (i < w || !(i % w)) continue
    const n = Math.abs(v - light[i - w]) + Math.abs(v - light[i - 1])
    edge += n
    x += (n * (i % w)) / w
    y += (n * Math.floor(i / w)) / h
    if (i % w < w / 2) left += n
    else right += n
  }
  const mean = sum / w / h,
    sharpness = Math.round(100 * clamp(edge / w / h / 32)),
    contrast = Math.round(100 * clamp(Math.sqrt(Math.max(0, sq / w / h - mean * mean)) / 70)),
    exposure = Math.round(100 * clamp(1 - Math.abs(mean - 128) / 112))
  const bounds =
    edge > 1
      ? { x: clamp(x / edge - 0.21, 0, 0.58), y: clamp(y / edge - 0.295, 0, 0.41), w: 0.42, h: 0.59 }
      : undefined
  const space = left < right ? 'Left' : 'Right',
    negative = 100 * clamp(1 - Math.min(left, right) / w / h / 14)
  const preview = createCanvas(
    220,
    Math.max(1, Math.min(400, Math.round((image.height / image.width) * 220)))
  )
  preview.getContext('2d').drawImage(image, 0, 0, preview.width, preview.height)
  return {
    sharpness,
    contrast,
    exposure,
    bounds,
    space,
    negative,
    signature,
    preview: preview.toDataURL('image/jpeg', 0.83)
  }
}
export function validate(bytes: Buffer) {
  if (!bytes.length || bytes.length > 50 * 1024 * 1024) throw Error('size')
  const meta = imageSize(bytes)
  if (
    !['png', 'jpg', 'webp'].includes(meta.type || '') ||
    !meta.width ||
    !meta.height ||
    meta.width * meta.height > 40000000 ||
    Math.max(meta.width, meta.height) > 32768
  )
    throw Error('image')
}
export async function register(
  media: Media,
  bytes: Buffer,
  name: string,
  revision: string,
  video?: Video,
  seconds?: number,
  score?: number
) {
  validate(bytes)
  const image = await decode(bytes),
    { preview, bounds } = analyze(image)
  const a = asset.parse({
    id: uid(),
    name,
    width: image.width,
    height: image.height,
    source: video?.id || name,
    revision,
    origin: video ? 'frame' : 'image',
    seconds,
    frame: seconds !== undefined && video ? Math.round(seconds * video.fps) : undefined,
    preview,
    bounds,
    score
  })
  if (Array.from(media.values()).reduce((n, b) => n + b.length, bytes.length) > 180 * 1024 * 1024)
    throw Error('size')
  media.set(a.id, bytes)
  return a
}
export async function revision(file: string) {
  const stat = await lstat(file)
  if (!stat.isFile() || stat.isSymbolicLink()) throw Error('access')
  return stat.size + '-' + stat.mtimeMs
}
export async function inspect(binary: string, file: string, signal?: AbortSignal): Promise<Video> {
  const rev = await revision(file),
    meta = await probe(binary, file, signal),
    v = selectStream(meta, 'video')
  if (!v || !v.width || !v.height || v.width * v.height > 40000000 || !meta.duration || meta.duration <= 0)
    throw Error('video')
  const swap = !!(v.rotation % 180)
  const chapters: number[] = meta.chapters
    ? (
        await run(
          binary,
          ['-v', 'error', ...restricted, '-show_entries', 'chapter=start_time', '-of', 'csv=p=0', '-i', file],
          { signal, timeout: 20000 }
        )
      ).out
        .trim()
        .split(/\r?\n/)
        .map(Number)
        .filter(Number.isFinite)
        .slice(0, 120)
    : []
  return {
    id: uid(),
    name: basename(file),
    duration: meta.duration,
    revision: rev,
    fps: ratio(v.average || v.rate) || 30,
    width: swap ? v.height : v.width,
    height: swap ? v.width : v.height,
    chapters
  }
}
export async function extract(
  binary: string,
  file: string,
  v: Video,
  t: number,
  proxy: boolean,
  signal?: AbortSignal
) {
  if ((await revision(file)) !== v.revision) throw Error('changed')
  const seek = clamp(t, 0, Math.max(0, v.duration - 1 / v.fps))
  signal?.throwIfAborted()
  return new Promise<{ bytes: Buffer; seconds: number }>((resolve, reject) => {
    const proc = spawn(
      binary,
      [
        '-nostdin',
        '-hide_banner',
        '-loglevel',
        'info',
        '-threads',
        '2',
        '-filter_threads',
        '1',
        ...restricted,
        '-ss',
        seek.toFixed(7),
        '-i',
        file,
        '-map',
        '0:v:0',
        '-frames:v',
        '1',
        '-vf',
        'showinfo' + (proxy ? ',scale=320:320:force_original_aspect_ratio=decrease' : ''),
        '-threads',
        '2',
        '-c:v',
        'png',
        '-f',
        'image2pipe',
        'pipe:1'
      ],
      { windowsHide: true, signal }
    )
    const parts: Buffer[] = []
    let log = '',
      size = 0
    const timer = setTimeout(() => proc.kill(), 30000)
    proc.stdout.on('data', (d: Buffer) => {
      size += d.length
      if (size > 50 * 1024 * 1024) proc.kill()
      else parts.push(d)
    })
    proc.stderr.on('data', (d) => {
      if (log.length < 200000) log += d.toString()
    })
    proc.on('error', reject)
    proc.on('close', (code) => {
      clearTimeout(timer)
      const pts = log.match(/pts_time:\s*([-+.\deE]+)/)
      if (code !== 0 || !size || !pts || !Number.isFinite(Number(pts[1]))) reject(Error('frame'))
      else resolve({ bytes: Buffer.concat(parts), seconds: Math.max(0, seek + Number(pts[1])) })
    })
  })
}
export async function findFrames(bin: string, file: string, v: Video, q: Scan, signal?: AbortSignal) {
  const end = Math.min(q.end ?? v.duration, v.duration),
    interval = q.interval || (end - q.start) / Math.max(q.count * 2, 3)
  if (end <= q.start && !q.marks.length) throw Error('range')
  const marks = q.marks.length
    ? q.marks
    : Array.from(
        { length: Math.min(120, Math.ceil((end - q.start) / interval)) },
        (_, i) => q.start + (i + (q.interval ? 0 : 0.5)) * interval
      )
  const choices: { row: Option; signature: Uint8Array }[] = []
  for (const t of new Set(marks)) {
    signal?.throwIfAborted()
    const { bytes, seconds } = await extract(bin, file, v, t, true, signal)
    const { sharpness, contrast, exposure, space, bounds, signature, preview, negative } = analyze(
      await decode(bytes)
    )
    if (sharpness < q.minimum) continue
    const score =
      (sharpness * 0.38 + contrast * 0.32 + exposure * 0.3) * (1 - q.space * 0.25) + negative * q.space * 0.25
    choices.push({
      row: {
        sharpness,
        contrast,
        exposure,
        space,
        bounds,
        preview,
        seconds,
        frame: Math.round(seconds * v.fps),
        video: v.id,
        score: Math.round(score)
      },
      signature
    })
  }
  const result: Option[] = []
  while (choices.length && result.length < q.count) {
    choices.sort((a, b) => b.row.score - a.row.score)
    const best = choices.shift()!
    result.push(best.row)
    for (const { row, signature } of choices) {
      const diff = signature.reduce((n, p, i) => n + Math.abs(p - best.signature[i]), 0) / signature.length
      if (diff < 22) row.score = Math.max(0, Math.round(row.score * (1 - q.diversity * (1 - diff / 22))))
    }
  }
  return result
}
