import type { StillPool } from '../performance/stills'
import type { RenderPerformance } from '../../shared/performance/policy'
import type { Capabilities, Prefs } from '../../shared/engine'
type Resources = { stills: StillPool; metrics: RenderPerformance; caps: Capabilities; prefs?: Prefs }
import { DepthSurface, background as drawBackdrop } from '../../shared/cinematic/depth'
import { TrackMatte, composite, mergeSamples } from '../../shared/color/composite'
import { mappedVideo } from '../time/video'
import { animationFrame } from '../../shared/time/mapping'
import { stack, changing, TemporalHistory, processPixels } from '../../shared/color/pipeline'
import { describe } from '../../shared/color/space'
import { CaptionIndex } from '../../shared/subtitles/renderer'
import { readFile } from 'node:fs/promises'
import { loadImage } from '@napi-rs/canvas'
import { TitleRenderer, imageIds } from '../../shared/titles/renderer'
import { atCut, local } from '../../shared/transitions/timing'
import { Compositor } from '../../shared/transitions/painter'
import { transforms } from '../../shared/camera/optics'
import { spawn } from 'node:child_process'
import type { Writable } from 'node:stream'
import { createCanvas, ImageData } from '@napi-rs/canvas'
import type { RenderItem, RenderPlan } from '../../shared/render'
import { ratio } from '../../shared/engine'
import { geometry, evaluateTransform } from '../../shared/geometry'
import { hasMotion } from '../../shared/animation/model'
import { dimensions } from '../engine/codec'
import { restricted, Fault } from '../engine/runner'
import { timeAt, streamFor, outputIndex, type Sources, type Span } from './plan'

export const animated = (span: Span) =>
  !!span.managed ||
  !!span.burn ||
  span.items.some(
    (i) =>
      i.clip.transform.blend !== 'normal' ||
      (i.clip.type === 'video' && !!i.clip.remap) ||
      i.clip.type === 'text' ||
      i.sides?.length ||
      i.clip.camera?.enabled ||
      hasMotion(i.clip.animation)
  )
export function outputTime(p: RenderPlan, i: number) {
  const r = p.settings.frameRate
  return p.range.start + (i * r.num) / (r.den * ratio(p.output.fps))
}
export function validateSize(w: number, h: number) {
  if (w < 1 || h < 1 || w * h > 33554432 || w > 16384 || h > 16384) throw new Fault('dimensions')
}
// Keep at most one decoded frame per active layer. FFmpeg performs all input decoding.
function decoder(
  ff: string,
  item: RenderItem,
  files: Sources,
  p: RenderPlan,
  start: number,
  count: number,
  signal: AbortSignal,
  fp?: string,
  resources?: Resources
) {
  const c = item.clip,
    file = files.get(c.assetId!)!,
    s = streamFor(item, file)
  const [w, h] = dimensions(s)
  validateSize(w, h)
  const still = c.type === 'image' || c.holdSeconds !== undefined
  const from = c.type === 'image' ? 0 : timeAt(c, start, p.settings.frameRate)
  const speed = c.playbackRate ?? 1
  const args = [
    '-nostdin',
    '-hide_banner',
    '-loglevel',
    'error',
    '-xerror',
    ...restricted,
    '-threads',
    '2',
    '-filter_threads',
    '2'
  ]
  if (from > 0) args.push('-ss', from.toFixed(9))
  args.push('-i', file.path, '-map', '0:' + s.index, '-an', '-sn', '-dn')
  const source = describe(s.details, c.type === 'video')
  const rgb =
    p.managed && c.type === 'video' && source.matrix === 'bt709'
      ? 'scale=iw:ih:in_color_matrix=bt709:in_range=' +
        (source.range === 'pc' ? 'pc' : 'tv') +
        ':out_range=pc,format=rgba'
      : ''
  if (still && rgb) args.push('-vf', rgb)
  if (!still)
    args.push(
      '-vf',
      'settb=AVTB,setpts=(PTS-STARTPTS)/' +
        speed.toFixed(9) +
        ',tpad=stop_mode=clone:stop_duration=1,fps=' +
        p.output.fps +
        ':round=near' +
        (rgb ? ',' + rgb : '')
    )
  args.push(
    '-frames:v',
    String(still ? 1 : count),
    '-pix_fmt',
    'rgba',
    '-threads',
    '1',
    '-f',
    'rawvideo',
    'pipe:1'
  )
  const image = createCanvas(w, h),
    ctx = image.getContext('2d')
  const raw = new ImageData(w, h)
  let read = 0
  const fps = p.settings.frameRate.num / p.settings.frameRate.den
  const mapped = c.remap
    ? mappedVideo(
        { ff, fp, path: file.path, stream: s.index, revision: file.revision, signal, w, h, rgb },
        c,
        fps,
        ((p.timeStats ??= Object.create(null))[c.id] ??= [])
      )
    : undefined
  const mode = resources?.prefs?.decodeMode ?? 'cpu'
  let device =
    !mapped &&
    !still &&
    mode !== 'cpu' &&
    s.codec === 'h264' &&
    s.details.pix_fmt === 'yuv420p' &&
    s.average === s.rate &&
    s.rotation === 0
      ? (mode === 'auto' ? ['d3d11va', 'cuda', 'qsv'] : [mode]).find(
          (d) => resources?.caps.runtime['decode_' + d] === 'supported'
        )
      : undefined
  let stream: ReturnType<typeof sequential> | undefined
  function sequential() {
    const actual = [...args]
    if (device) {
      actual.splice(
        actual.indexOf('-i'),
        0,
        '-hwaccel',
        device,
        '-hwaccel_output_format',
        device === 'd3d11va' ? 'd3d11' : device
      )
      const i = actual.indexOf('-vf') + 1
      actual[i] = 'hwdownload,format=nv12,' + actual[i]
    }
    const proc = spawn(ff, actual, {
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      signal
    })
    let detail = ''
    proc.stderr.setEncoding('utf8').on('data', (s) => {
      detail = (detail + s).slice(-4096)
    })
    proc.on('error', (e) => {
      detail = e.message
    })
    const closed = new Promise<number | null>((resolve) => proc.once('close', resolve))
    const chunks = proc.stdout[Symbol.asyncIterator]()
    let tail: Buffer = Buffer.alloc(0),
      read = 0

    return {
      async next() {
        let cursor = 0
        while (cursor < raw.data.length) {
          signal.throwIfAborted()
          if (!tail.length) {
            const part = await chunks.next()
            if (part.done) throw new Fault('processing', detail || 'Missing decoded frame')
            tail = part.value
          }
          const size = Math.min(raw.data.length - cursor, tail.length)
          raw.data.set(tail.subarray(0, size), cursor)
          cursor += size
          tail = tail.subarray(size)
        }
        if (++read === (still ? 1 : count)) {
          const end = await chunks.next()
          if (!end.done || tail.length || (await closed) !== 0 || detail)
            throw new Fault('processing', detail || 'Unexpected frame count')
        }
      },
      close() {
        if (proc.exitCode === null && !proc.signalCode) proc.kill()
      }
    }
  }
  const [sn, sd] = String(s.details.sample_aspect_ratio ?? '1:1')
    .split(':')
    .map(Number)
  const sar = sn > 0 && sd > 0 ? sn / sd : 1,
    rot = Math.abs(s.rotation) % 180 === 90
  const src = { width: rot ? w : Math.round(w * sar), height: rot ? Math.round(h * sar) : h }
  validateSize(src.width, src.height)
  const temporal = new TemporalHistory()
  let last = ''
  const packet = {
    clip: c,
    fps,
    grades: c.grades,
    luts: p.luts,
    adjustments: p.adjustments,
    id: c.id,
    track: item.track.id,
    video: c.type === 'video'
  }
  return {
    src,
    image,
    async frame(n: number) {
      const time = item.sides ? local(n, c.startFrame, c.durationFrames) : n - c.startFrame
      const list = p.managed ? stack(packet, animationFrame(c, fps, time), n) : []
      const key = list.map((g) => g.id).join(',')
      if (still && read && last === key && !changing(list)) return
      last = key
      if (mapped) raw.data.set(await mapped.frame(n))
      else if (!still || !read) {
        const direct =
          resources &&
          c.type === 'image' &&
          s.codec === 'png' &&
          s.rotation === 0 &&
          file.bytes <= 32 * 1024 ** 2 &&
          w * h <= 8388608
            ? await resources.stills
                .load(file.path + '#' + file.revision, file.path, w, h)
                .catch(() => undefined)
            : undefined
        signal.throwIfAborted()
        if (direct) raw.data.set(direct)
        else {
          stream ??= sequential()
          try {
            await stream.next()
            if (device && resources) resources.metrics.hardwareDecodeFrames++
          } catch (error) {
            if (!device || signal.aborted || !resources?.prefs?.cpuFallback) throw error
            resources.metrics.fallbackEvents.push(device + ' → CPU · decode')
            stream.close()
            device = undefined
            stream = sequential()
            // Reproduce the same time mapping from the start of this span.
            for (let i = 0; i <= read; i++) await stream.next()
          }
        }
        read++
      }
      const input709 = p.managed && source.transfer === 'bt709'
      if (list.length || input709) {
        const data = processPixels(raw.data, w, h, list, p.luts ?? [], n, {
          input709,
          histories: temporal
        })
        ctx.putImageData(new ImageData(data, w, h), 0, 0)
      } else ctx.putImageData(raw, 0, 0)
    },
    close() {
      stream?.close()
      mapped?.close()
    }
  }
}
export function frameWriter(
  ff: string,
  p: RenderPlan,
  files: Sources,
  span: Span,
  signal: AbortSignal,
  fp?: string,
  resources?: Resources
) {
  return async (pipe: Writable, abort: AbortSignal) => {
    const stop = AbortSignal.any([signal, abort])
    const { width, height, frameRate, background } = p.settings
    validateSize(width, height)
    const surface = createCanvas(width, height),
      ctx = surface.getContext('2d')
    const depth = new DepthSurface((w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement)
    const matte = new TrackMatte((w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement)
    const effects = new Compositor((w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement)
    const captionIndex = span.burn && p.captions ? new CaptionIndex(p.captions, p.settings, true) : undefined
    const titles = new TitleRenderer((w, h) => createCanvas(w, h) as unknown as HTMLCanvasElement)
    const assets = new Map<string, CanvasImageSource>()
    const target = ctx as unknown as CanvasRenderingContext2D
    let plate: import('@napi-rs/canvas').Canvas | undefined
    let scratch: import('@napi-rs/canvas').Canvas | undefined
    const rate = ratio(p.output.fps)
    const first = outputIndex(p, span.start)
    const end = outputIndex(p, span.end)
    const video = span.items.filter((i) => i.clip.type !== 'audio')
    const live = new Map<RenderItem, ReturnType<typeof decoder>>()
    const index = (n: number) =>
      Math.ceil(((n - p.range.start) * frameRate.den * rate) / frameRate.num - 1e-8)
    try {
      for (let i = first; i < end; i++) {
        stop.throwIfAborted()
        const began = performance.now()
        let decode = 0
        const n = outputTime(p, i)
        ctx.fillStyle = background
        ctx.fillRect(0, 0, width, height)
        const active = video.filter((item) => i >= index(item.start) && i < index(item.end))
        for (const [slot, item] of active.entries()) {
          const from = Math.max(first, index(item.start)),
            until = Math.min(end, index(item.end))
          if (i < from || i >= until) continue
          if (item.clip.type === 'text') {
            for (const id of imageIds(item.clip)) {
              if (!assets.has(id)) {
                const image = await loadImage(await readFile(files.get(id)!.path))
                if (assets.size >= Math.max(4, imageIds(item.clip).length + 1))
                  assets.delete(assets.keys().next().value!)
                assets.set(id, image as unknown as CanvasImageSource)
              }
            }
            if (item.clip.text.motionGraphic?.layers.some((l) => l.type === 'lens' && l.visible)) {
              plate ??= createCanvas(width, height)
              plate.getContext('2d').drawImage(surface, 0, 0)
              assets.set('__plate', plate as unknown as CanvasImageSource)
            }
            titles.draw(
              effects.route(target, atCut(item.sides, n), n),
              item.clip,
              p.settings,
              n,
              frameRate.num / frameRate.den,
              assets,
              item.follow
            )
            continue
          }
          let layer = live.get(item)
          if (!layer) {
            layer = decoder(ff, item, files, p, Math.max(item.start, n), until - from, stop, fp, resources)
            live.set(item, layer)
          }
          const start = performance.now()
          await layer.frame(n)
          decode += performance.now() - start
          const c = item.clip
          const time = item.sides ? local(n, c.startFrame, c.durationFrames) : n - c.startFrame
          const routed = effects.route(target, atCut(item.sides, n), n)
          const surfaceLayer = matte.route(routed, c.transform.blend, active[slot + 1]?.clip.transform.blend)
          const screen = surfaceLayer as unknown as typeof ctx
          const base = evaluateTransform(
            c.transform,
            animationFrame(c, frameRate.num / frameRate.den, time),
            c.animation,
            layer.src
          )
          const samples = transforms(
            base,
            c.camera,
            animationFrame(c, frameRate.num / frameRate.den, time, true),
            frameRate.num / frameRate.den,
            layer.src,
            p.settings,
            item.plane
          )
          if (samples.length > 1) {
            scratch ??= createCanvas(width, height)
            scratch.getContext('2d').clearRect(0, 0, width, height)
          }
          const dest = samples.length > 1 ? scratch!.getContext('2d') : screen
          const pic = depth.image(
            layer.image as unknown as CanvasImageSource,
            layer.image.width,
            layer.image.height,
            c.camera,
            animationFrame(c, frameRate.num / frameRate.den, time, true)
          )
          drawBackdrop(
            screen as unknown as CanvasRenderingContext2D,
            pic,
            width,
            height,
            layer.src.width,
            layer.src.height,
            c.camera
          )
          for (const t of samples)
            if (t.opacity > 0) {
              const g = geometry(t, layer.src, p.settings)
              const { a, b, c: syx, d, x, y } = g.matrix
              dest.save()
              dest.globalCompositeOperation = samples.length > 1 ? 'lighter' : composite(t.blend)
              dest.globalAlpha = t.opacity / 100 / samples.length
              dest.transform(a, b, syx, d, x, y)
              dest.beginPath()
              dest.rect(g.left, g.top, g.right - g.left, g.bottom - g.top)
              dest.clip()
              dest.drawImage(pic as unknown as typeof layer.image, -g.w / 2, -g.h / 2, g.w, g.h)
              dest.restore()
            }
          if (samples.length > 1)
            mergeSamples(surfaceLayer, scratch! as unknown as HTMLCanvasElement, c.transform.blend)
          matte.finish(routed, c.transform.blend)
          if (i === until - 1) {
            layer.close()
            live.delete(item)
          }
        }
        effects.flush(target, n)
        for (const c of captionIndex?.at(n) ?? [])
          titles.draw(target, c, p.settings, n, frameRate.num / frameRate.den, assets)
        const ready = performance.now()
        // Do not repaint the native backing store until the pipe has consumed it.
        await new Promise<void>((resolve, reject) =>
          pipe.write(surface.data(), (err) => (err ? reject(err) : resolve()))
        )
        if (resources) {
          const m = resources.metrics
          m.decodeMs += decode
          m.composeMs += ready - began - decode
          m.pipeMs += performance.now() - ready
          if (i % 30 === 0) m.peakRssMiB = Math.max(m.peakRssMiB, process.memoryUsage.rss() / 1048576)
        }
      }
      pipe.end()
    } finally {
      titles.dispose()
      assets.clear()
      for (const layer of live.values()) layer.close()
    }
  }
}
