import { unlink } from 'node:fs/promises'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { writeFile } from 'node:fs/promises'
import { type Profile, scale, streamKey, mapping } from '../../shared/proxy/model'
import { type MediaAsset } from '../../shared/project'
import { options, type Capabilities, type Job, type Stream } from '../../shared/engine'
import { flags, restricted, progress, lines, run, Fault } from '../engine/runner'
import { encoder, videoArgs, isHardware } from '../engine/codec'
import { probe, selectStream } from '../engine/probe'
export type Build = {
  caps: Capabilities
  fallback: boolean
  device: Job['settings']['device']
  signal: AbortSignal
  preview?: (path: string) => Promise<void>
  update: (j: Partial<Job>) => void
}
async function pts(fp: string, file: string, index: number, signal: AbortSignal) {
  const result: number[] = []
  const collect = lines((line) => {
    const field = line.split(',')[0]
    if (!field) return
    const n = Number(field)
    if (!Number.isFinite(n) || result.length >= 2000000 || n < (result.at(-1) ?? -Infinity)) throw Error()
    result.push(n)
  })
  const r = await run(
    fp,
    [
      '-v',
      'error',
      ...restricted,
      '-threads',
      '3',
      '-i',
      file,
      '-select_streams',
      String(index),
      '-show_frames',
      '-show_entries',
      'frame=best_effort_timestamp_time',
      '-of',
      'csv=p=0'
    ],
    { signal, chunk: collect }
  )
  if (r.err.trim() || !result.length) throw new Fault('validation', 'PTS')
  return result
}
export function checkTimes(a: number[], b: number[]) {
  if (!a.length || a.length !== b.length) throw new Fault('validation', 'frames')
  let maxErrorMs = 0,
    variable = false
  for (let i = 0; i < a.length; i++) {
    maxErrorMs = Math.max(maxErrorMs, Math.abs(a[i] - a[0] - b[i] + b[0]) * 1000)
    if (i > 1 && Math.abs(a[i] - a[i - 1] - (a[1] - a[0])) > 0.0001) variable = true
  }
  if (!Number.isFinite(maxErrorMs) || maxErrorMs > 1.1) throw new Fault('validation', 'PTS')
  return { maxErrorMs, count: a.length, variable }
}
export async function picture(path: string, out: string, a: MediaAsset, p: Profile, ctx: Build) {
  const w = a.metadata.width,
    h = a.metadata.height
  if (
    !w ||
    !h ||
    w * h > 40000000 ||
    a.bytes > 134217728 ||
    a.metadata.isAnimated ||
    !['.png', '.jpg', '.jpeg', '.bmp', '.webp'].includes(a.extension.toLowerCase())
  )
    throw new Fault('unsupported')
  const image = await loadImage(path)
  ctx.signal.throwIfAborted()
  if (image.width !== w || image.height !== h) throw new Fault('validation', 'image orientation')
  const [width, height] = scale(w, h, p)
  const surface = createCanvas(width, height),
    c = surface.getContext('2d')
  c.imageSmoothingQuality = 'high'
  c.drawImage(image, 0, 0, width, height)
  const data = await surface.encode('png')
  await writeFile(out, data, { flag: 'wx' })
  const decoded = await loadImage(out)
  if (decoded.width !== width || decoded.height !== height) throw new Fault('validation')
  return {
    kind: 'image' as const,
    width,
    height,
    sourceWidth: w,
    sourceHeight: h,
    encoder: 'png',
    sourceCodec: a.extension,
    codec: 'png' as const,
    rotation: 0,
    sar: '1:1',
    color: 'sRGB preview',
    timing: null
  }
}
export async function movie(path: string, out: string, asset: MediaAsset, p: Profile, ctx: Build) {
  const { caps, signal, update } = ctx,
    ff = caps.ffmpeg?.path,
    fp = caps.ffprobe?.path
  if (!ff || !fp) throw new Fault('missing')
  const data = await probe(fp, path, signal),
    [v, a] = streamKey(asset)
  const s = selectStream(data, 'video', v),
    audio = p.audio ? selectStream(data, 'audio', a) : undefined
  if (
    !s?.width ||
    !s.height ||
    s.rotation % 90 ||
    !data.duration ||
    s.details.HDR ||
    ['smpte2084', 'arib-std-b67'].includes(String(s.details.color_transfer))
  )
    throw new Fault('unsupported')
  if ((s.start ?? 0) !== (data.start ?? 0) && Math.abs((s.start ?? 0) - (data.start ?? 0)) > 0.001)
    throw new Fault('validation', 'start offset')
  const swap = Math.abs(s.rotation) % 180 === 90
  const w = swap ? s.height : s.width,
    h = swap ? s.width : s.height
  const [width, height] = scale(w, h, p)
  const codec = p.codec === 'hevc' ? 'hevc' : 'h264'
  const o = options.parse({
    video: codec === 'hevc' ? 'libx265' : 'libx264',
    device: p.hardware ? ctx.device : 'cpu',
    quality: p.kb ? 'bitrate' : 'cq',
    kb: p.kb || 6000,
    crf: p.quality,
    gop: p.codec === 'intra' ? 1 : p.gop
  })
  let enc: string
  try {
    enc = encoder(o, caps)
  } catch (err) {
    if (!ctx.fallback) throw err
    enc = encoder({ ...o, device: 'cpu' }, caps)
  }
  async function encode() {
    update({ status: 'running', encoder: enc, duration: data.duration! })
    const args = [
      ...flags,
      '-xerror',
      ...restricted,
      '-i',
      path,
      '-map',
      '0:' + s!.index,
      ...(audio ? ['-map', '0:' + audio.index, '-c:a', 'aac', '-ar', '48000', '-b:a', '160k'] : ['-an']),
      '-map_metadata',
      '-1',
      '-map_chapters',
      '-1',
      '-vf',
      'scale=' + width + ':' + height + ':flags=lanczos',
      '-fps_mode',
      'passthrough',
      '-enc_time_base:v',
      '1:90000',
      ...videoArgs(o, enc),
      '-movflags',
      '+faststart',
      out
    ]
    const result = await run(ff!, args, { signal, chunk: progress(data.duration!, update) })
    if (result.err.trim()) throw new Fault('processing', result.err)
  }
  try {
    await encode()
  } catch (e) {
    if (signal.aborted || !isHardware(enc) || !ctx.fallback) throw e
    await unlink(out).catch((err: NodeJS.ErrnoException) => {
      if (err.code !== 'ENOENT') throw err
    })
    enc = encoder({ ...o, device: 'cpu' }, caps)
    update({ warnings: ['fallback'] })
    await encode()
  }
  update({ status: 'validating' })
  const result = await probe(fp, out, signal),
    t = selectStream(result, 'video'),
    b = selectStream(result, 'audio')
  if (
    !t ||
    t.rotation ||
    t.width !== width ||
    t.height !== height ||
    t.codec !== codec ||
    !result.duration ||
    Math.abs(result.duration - data.duration) > 0.05 ||
    !!audio !== !!b
  )
    throw new Fault('validation', 'proxy properties')
  const dar = (s: Stream) => {
    const [n, d] = String(s.details.sample_aspect_ratio).split(':').map(Number)
    return (s.width! * (n && d ? n / d : 1)) / s.height!
  }
  if (Math.abs((swap ? 1 / dar(s) : dar(s)) / dar(t) - 1) > 0.002)
    throw new Fault('validation', 'aspect ratio')
  if (
    audio &&
    b &&
    (b.sample !== 48000 ||
      b.channels !== audio.channels ||
      Math.abs((audio.start ?? 0) - (s.start ?? 0) - (b.start ?? 0) + (t.start ?? 0)) > 0.03 ||
      (audio.duration && b.duration && Math.abs(audio.duration - b.duration) > 0.04))
  )
    throw new Fault('validation', 'audio')
  const original = await pts(fp, path, s.index, signal),
    proxy = await pts(fp, out, t.index, signal)
  const timing = mapping.parse({
    ...checkTimes(original, proxy),
    start: original[0],
    proxyStart: proxy[0],
    duration: data.duration,
    proxyDuration: result.duration,
    rate: s.average,
    proxyRate: t.average,
    audioOffset: b ? (b.start ?? 0) - (t.start ?? 0) : null,
    audioSeconds: b?.duration ?? null
  })
  await ctx.preview?.(out)
  return {
    kind: 'video' as const,
    width,
    height,
    sourceWidth: w,
    sourceHeight: h,
    encoder: enc,
    sourceCodec: s.codec,
    codec: codec as 'hevc' | 'h264',
    rotation: s.rotation,
    sar: String(s.details.sample_aspect_ratio ?? '1:1'),
    color: [
      s.details.color_space,
      s.details.color_primaries,
      s.details.color_transfer,
      s.details.color_range
    ].join('/'),
    timing
  }
}
