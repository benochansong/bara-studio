import { digest, stable } from '../exchange/safe'
import { freemem, totalmem } from 'node:os'
import { concurrency } from '../../shared/performance/policy'
import { StillPool } from '../performance/stills'
import { outputKey } from '../../shared/production/pipeline'
import { measureOutput } from '../mixer/measure'
import { sidecars, publishCaptions, publishMovie } from './captions'
import { CaptionIndex, outputTracks } from '../../shared/subtitles/renderer'
import { titleCheck } from '../services/titles'
import { imageIds } from '../../shared/titles/renderer'
import { BufferPool, enhanced, mixFile } from '../audio/mix'
import { audioInputs } from '../time/audio'
import { animated, frameWriter, validateSize } from './motion'
import { hasMotion } from '../../shared/animation/model'
import { dimensions } from '../engine/codec'
import { writeFile, statfs, mkdir, lstat, realpath, access } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join, basename, dirname } from 'node:path'
import { type RenderInput, type RenderPlan, type Check } from '../../shared/render'
import { active } from '../../shared/project'
import type { Job, Options } from '../../shared/engine'
import { version } from '../../../package.json'
import { flags, Fault, progress, restricted, run } from '../engine/runner'
import { destination, workspace, part, exists, fresh } from '../engine/output'
import { audioArgs, videoArgs, encoder, mux, isHardware } from '../engine/codec'
import { validate } from '../engine/validate'
import { selectStream } from '../engine/probe'
import { analyze, type Context } from '../engine/process'
import { plan, scope, verifyItem, streamFor, capabilities, segments, sec, type Sources } from './plan'
import { graph, picture } from './graph'
export type RenderTask = {
  prepareMs?: number
  input: RenderInput
  plan: RenderPlan
  files: Sources
  folder: string
}
export type Lookup = (id: string) => Promise<{ path: string; revision: string }>
export const expectedBytes = (p: RenderPlan) =>
  p.duration *
  (p.sound && p.output.format === 'wav'
    ? p.output.sample * (p.output.channels || 2) * 4
    : (['bitrate', 'twoPass'].includes(p.output.quality) ? p.output.kb : 0) * 125 + p.output.ab * 125)
export async function prepare(input: RenderInput, lookup: Lookup, ctx: Context, signal: AbortSignal) {
  const start = performance.now()
  const p = plan(input),
    files: Sources = new Map(),
    { folder } = ctx
  const check: Check = {
    errors: p.errors,
    warnings: p.warnings,
    duration: p.duration,
    frames: p.frames,
    free: 0,
    folder
  }
  try {
    capabilities(p, ctx.caps)
    segments(p)
  } catch (e) {
    p.errors.push(e instanceof Fault ? e.message : 'invalid')
  }
  if (!folder) p.errors.push('folder')
  else
    try {
      await mkdir(folder, { recursive: true })
      if ((await realpath(folder)).toLowerCase() !== folder.toLowerCase()) throw Error()
      await access(folder, constants.W_OK)
      const d = await statfs(folder)
      check.free = d.bavail * d.bsize
      if (check.free < Math.max(1048576, expectedBytes(p))) p.errors.push('disk')
      const out = join(folder, input.output.name + '.' + input.output.format)
      if (p.captions && p.captions.mode !== 'burn') {
        const refs = sidecars(p, out)
        if (!refs.length) p.errors.push('captionEmpty')
        if (p.captions.mode !== 'embed')
          for (const item of refs) if (await exists(item.file)) p.errors.push('collision')
      }
      if (await exists(out)) (input.output.collision === 'stop' ? p.errors : p.warnings).push('collision')
    } catch {
      p.errors.push('access')
    }
  const pinned = new Map(
    input.project.canvasLinks?.flatMap((l) =>
      [l.current, ...l.versions].map((v) => [v.assetId, v.partHash] as const)
    )
  )
  const refs = new Map(input.project.mediaAssets.map((a) => [a.id, a]))
  if (p.captions?.mode === 'burn') {
    const index = new CaptionIndex(p.captions, p.settings, true)
    const errors = new Set<string>()
    for (const t of outputTracks(p.captions))
      for (const c of t.cues) {
        if (c.disabled || c.endFrame <= p.range.start || c.startFrame >= p.range.end) continue
        const title = index.for(c, t),
          code = imageIds(title).length ? 'titleImage' : titleCheck(title, p.settings)
        if (code && !errors.has(code)) {
          ;(code === 'titleOverflow' ? p.warnings : p.errors).push(code + '|' + t.name + '|' + c.id)
          errors.add(code)
        }
      }
  }
  // Preload ordinary media with bounded concurrency. Title-only resources still pass their dedicated checks.
  const bad = new Set<string>()
  const remaining = [
    ...new Set([...p.audio, ...p.video].map((x) => x.clip.assetId).filter((id): id is string => !!id))
  ]
  const issues = new Map<string, unknown>()
  const loadSource = async () => {
    for (let id = remaining.pop(); id; id = remaining.pop()) {
      if (signal.aborted) return
      try {
        const { path, revision } = await lookup(id),
          s = await fresh(path),
          a = refs.get(id)
        if (!a || s.size !== a.bytes || s.mtime.toISOString() !== a.modifiedAt) throw new Fault('expired')
        if (pinned.has(id) && digest((await stable(path)).data) !== pinned.get(id)) throw new Fault('expired')
        if (a.metadata.isAnimated || a.extension === '.gif') throw new Fault('animated')
        const data = await analyze(path, revision, ctx, signal)
        files.set(id, { path, revision, bytes: s.size, mtime: s.mtimeMs, ino: s.ino, probe: data })
      } catch (e) {
        issues.set(id, e)
      }
    }
  }
  await Promise.all(
    Array.from(
      {
        length: Math.min(
          concurrency(ctx.prefs?.probes ?? 4, freemem() / 1048576, totalmem() / 1048576),
          remaining.length
        )
      },
      loadSource
    )
  )
  signal.throwIfAborted()
  for (const item of [...p.video, ...p.audio]) {
    signal.throwIfAborted()
    if (item.clip.type === 'text') {
      const fail = titleCheck(item.clip, p.settings)
      if (fail)
        (fail === 'titleOverflow' ? p.warnings : p.errors).push(fail + '|' + scope(item) + '|' + item.clip.id)
      for (const id of imageIds(item.clip)) {
        const a = refs.get(id)
        if (
          !a ||
          a.type !== 'image' ||
          a.metadata.isAnimated ||
          !['.png', '.jpeg', '.jpg', '.webp', '.bmp'].includes(a.extension.toLowerCase()) ||
          a.bytes > 64000000 ||
          (a.metadata.width ?? 0) * (a.metadata.height ?? 0) > 33554432
        ) {
          p.errors.push('titleImage|' + scope(item))
          continue
        }
        if (files.has(id)) continue
        try {
          const { path, revision } = await lookup(id),
            s = await fresh(path)
          if (s.size !== a.bytes || s.mtime.toISOString() !== a.modifiedAt) throw Error()
          const data = await analyze(path, revision, ctx, signal)
          const stream = selectStream(data, 'video')
          if (!stream || !['png', 'mjpeg', 'bmp', 'webp'].includes(stream.codec ?? '')) throw Error()
          const [w, h] = dimensions(stream)
          validateSize(w, h)
          files.set(id, { path, revision, bytes: s.size, mtime: s.mtimeMs, ino: s.ino, probe: data })
        } catch {
          p.errors.push('titleImage|' + scope(item))
        }
      }
      continue
    }
    const id = item.clip.assetId!
    if (bad.has(id)) continue
    try {
      if (issues.has(id)) throw issues.get(id)
      let file = files.get(id)
      if (!file) {
        const { path, revision } = await lookup(id),
          s = await fresh(path),
          a = refs.get(id)
        if (!a || s.size !== a.bytes || s.mtime.toISOString() !== a.modifiedAt) throw new Fault('expired')
        if (a.metadata.isAnimated || a.extension === '.gif') throw new Fault('animated')
        const data = await analyze(path, revision, ctx, signal)
        file = { path, revision, bytes: s.size, mtime: s.mtimeMs, ino: s.ino, probe: data }
        files.set(id, file)
      }
      verifyItem(item, file, p.settings.frameRate)
      if (item.clip.type !== 'audio') {
        if (
          p.managed ||
          p.video.some(
            (i) =>
              i.clip.transform.blend !== 'normal' ||
              !!i.clip.remap ||
              i.clip.type === 'text' ||
              i.sides?.length ||
              i.clip.camera?.enabled ||
              hasMotion(i.clip.animation)
          )
        ) {
          validateSize(p.settings.width, p.settings.height)
          const [w, h] = dimensions(streamFor(item, file))
          validateSize(w, h)
        } else picture(item, streamFor(item, file), p)
      }
    } catch (e) {
      p.errors.push((e instanceof Fault ? e.message : 'offline') + '|' + scope(item) + '|' + item.clip.id)
      bad.add(id)
    }
  }
  return { check, task: { input, plan: p, files, folder, prepareMs: performance.now() - start } }
}
export async function recheck(files: Sources) {
  for (const f of files.values()) {
    const s = await lstat(f.path).catch(() => null)
    if (
      !s ||
      !s.isFile() ||
      s.size !== f.bytes ||
      s.ino !== f.ino ||
      s.mtimeMs !== f.mtime ||
      (await realpath(f.path)).toLowerCase() !== f.path.toLowerCase()
    )
      throw new Fault('expired')
  }
}
export function report(task: RenderTask, job: Job, ctx: Context) {
  const { input, plan: p } = task
  return {
    version,
    ffmpeg: ctx.caps.ffmpeg?.version,
    ffprobe: ctx.caps.ffprobe?.version,
    project: input.project.name,
    sequence: active(input.project).name,
    linkedGraphics: input.project.canvasLinks?.flatMap((l) =>
      [l.current, ...l.versions]
        .filter((v) => task.files.has(v.assetId))
        .map((v) => ({
          assetId: v.assetId,
          layerId: v.layerId,
          documentId: v.origin,
          revision: v.revision,
          sha256: v.partHash
        }))
    ),
    mediaSources: Array.from(task.files, ([id, s]) => ({
      id,
      role: 'original',
      revision: s.revision,
      originalAvailable: true,
      proxyUsed: false,
      resolution: [p.output.width, p.output.height],
      quality: p.output.quality,
      validation: job.status === 'completed' ? 'passed' : job.status,
      path: s.path
    })),
    productionRevision:
      input.project.ai?.production && !input.tracks.length && !p.sound && p.range.start === 0
        ? outputKey(input.project)
        : undefined,
    revision: input.revision,
    range: p.range,
    settings: job.settings,
    video: p.video.filter((i) => i.clip.type === 'video').length,
    images: p.video.filter((i) => i.clip.type === 'image').length,
    audio: p.audio.length,
    started: job.started,
    ended: job.finished ?? Date.now(),
    elapsedMs: (job.finished ?? Date.now()) - (job.started ?? Date.now()),
    decoder: job.decoder ?? 'CPU',
    performance: job.performance,
    averageFPS:
      job.finished && job.started && job.finished > job.started
        ? (p.frames * 1000) / (job.finished - job.started)
        : null,
    timeStats: p.timeStats,
    composition:
      p.managed ||
      p.video.some(
        (i) =>
          i.clip.transform.blend !== 'normal' ||
          !!i.clip.remap ||
          i.clip.type === 'text' ||
          i.sides?.length ||
          i.clip.camera?.enabled ||
          hasMotion(i.clip.animation)
      )
        ? 'CPU · Canvas / FFmpeg'
        : 'CPU · FFmpeg filter graph',
    encoder: job.encoder,
    hardware: isHardware(job.encoder ?? ''),
    segments: job.segments,
    frames: job.result?.streams.find((s) => s.type === 'video')?.frames ?? job.frame,
    duration: job.result?.duration,
    bytes: job.bytes,
    outputLoudness: job.outputLoudness,
    result: job.result,
    output: job.output ? basename(job.output) : undefined,
    status: job.status,
    phase: job.phase,
    validation:
      job.status === 'completed' ? (input.thorough || p.duration <= 65 ? 'full' : 'sampled') : 'incomplete',
    outputPeakDbTP: job.outputPeak,
    warnings: job.warnings,
    error: job.error
  }
}
export function reportText(data: Record<string, unknown>) {
  return Object.entries(data)
    .map(([k, v]) => k + '   ' + (typeof v === 'object' ? JSON.stringify(v) : (v ?? '—')))
    .join('\n')
}
export async function render(
  task: RenderTask,
  ctx: Context,
  job: Job,
  signal: AbortSignal,
  update: (s: Partial<Job>) => void
) {
  const { input, plan: p, files, folder } = task,
    c = ctx.caps
  if (p.errors.length) throw new Fault('invalid', p.errors.join('\n'))
  capabilities(p, c)
  const ff = c.ffmpeg!.path,
    fp = c.ffprobe!.path
  await recheck(files)
  const o: Options = { ...job.settings }
  if (o.fit === 'original') {
    o.width = p.settings.width
    o.height = p.settings.height
  }
  const target = await destination(
    folder,
    o,
    [...ctx.protect, ...Array.from(files.values(), (f) => f.path)],
    ctx.confirm,
    expectedBytes(p),
    true
  )
  const ws = await workspace(dirname(target.file), ctx.journal)
  const spans = segments(p),
    split = spans.length > 1
  const stills = new StillPool(
    Math.min(ctx.prefs?.stillMB ?? 64, Math.floor(freemem() / 1048576 / 16)) * 1048576
  )
  const metrics: NonNullable<Job['performance']> = {
    prepareMs: task.prepareMs,
    decodeMs: 0,
    composeMs: 0,
    pipeMs: 0,
    encodeMs: 0,
    validationMs: 0,
    nativeStillCount: 0,
    stillHits: 0,
    peakRssMiB: 0,
    hardwareDecodeFrames: 0,
    fallbackEvents: []
  }
  job.performance = metrics
  const full = input.thorough || p.duration <= 65
  try {
    update({
      status: 'running',
      phase: 'compose',
      segments: spans.length,
      frames: p.frames,
      duration: p.duration,
      decoder: 'CPU',
      warnings: [...p.warnings]
    })
    let feed: ReturnType<typeof frameWriter> | undefined
    let base: string[] = []
    const list: string[] = []
    const usePCM = enhanced(p, input),
      pool = new BufferPool(96 * 1024 ** 2)
    for (const [i, span] of spans.entries()) {
      signal.throwIfAborted()
      feed = animated(span)
        ? frameWriter(ff, p, files, span, signal, fp, { stills, metrics, caps: c, prefs: ctx.prefs })
        : undefined
      const mix = usePCM && o.audio !== 'none' ? join(ws.work, 'mix' + i + '.wav') : undefined
      if (mix) {
        const peak = await mixFile(ff, p, files, span, mix, signal, input, pool)
        if (peak >= 1 && !job.warnings.includes('clipping')) {
          job.warnings.push('clipping')
          update({ warnings: job.warnings.slice() })
        }
      }
      const g = graph(
        input,
        p,
        files,
        span,
        mix ? undefined : await audioInputs(ff, ws.work, i, p, files, span, signal),
        mix
      )
      await writeFile(join(ws.work, 'graph.txt'), g.filter)
      base = [...flags, '-xerror', ...g.args, '-/filter_complex', 'graph.txt']
      if (!p.sound) base.push('-map', '[video]')
      if (o.audio !== 'none') base.push('-map', '[audio]')
      update({ segment: i + 1 })
      if (split) {
        const name = 'segment' + i + '.mkv',
          length = sec(span.end - span.start, p.settings.frameRate),
          start = sec(span.start - p.range.start, p.settings.frameRate)
        const args = [
          ...base,
          ...(p.sound ? [] : ['-c:v', 'ffv1', '-level', '3', '-threads', '5', '-fps_mode', 'passthrough']),
          ...(o.audio === 'none' ? [] : ['-c:a', 'pcm_f32le']),
          name
        ]
        await run(ff, args, {
          cwd: ws.work,
          signal,
          input: feed,
          chunk: progress(length, (x) => {
            const seconds = start + (x.seconds ?? 0)
            update({ ...x, seconds, percent: Math.min(64, Math.round((65 * seconds) / p.duration)) })
          })
        })
        list.push("file '" + name + "'", 'duration ' + length.toFixed(9))
      }
    }
    if (split) {
      await writeFile(join(ws.work, 'list.txt'), list.join('\n') + '\n')
      base = [
        ...flags,
        '-xerror',
        '-f',
        'concat',
        '-safe',
        '1',
        '-protocol_whitelist',
        'file',
        '-i',
        'list.txt'
      ]
      if (!p.sound)
        base.push(
          '-map',
          '0:v',
          '-vf',
          'settb=expr=1/(' +
            o.fps +
            '),setpts=N' +
            (p.managed
              ? ',setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709'
              : '')
        )
      if (o.audio !== 'none') base.push('-map', '0:a', '-af', 'asetpts=N/SR/TB')
    }
    const encode = async (settings: Options) => {
      const enc = p.sound ? settings.audio : encoder(settings, c)
      metrics.selected ??= enc
      const began = performance.now()
      update({ encoder: enc, phase: split ? 'encode' : 'compose' })
      const twice = !p.sound && o.quality === 'twoPass'
      for (const pass of twice ? [1, 2] : [0]) {
        const args = [...base]
        if (!p.sound) {
          args.push(
            ...videoArgs(settings, enc, pass),
            '-fps_mode',
            'passthrough',
            '-color_range',
            'tv',
            '-color_primaries',
            'bt709',
            '-colorspace',
            'bt709',
            '-color_trc',
            'bt709'
          )
          if (enc === 'libx264') {
            if (p.managed) args.push('-x264-params', 'colorprim=bt709:transfer=bt709:colormatrix=bt709')
            if (input.profile !== 'auto') args.push('-profile:v', input.profile)
            if (input.level !== 'auto') args.push('-level:v', input.level)
            if (input.bFrames >= 0) args.push('-bf', String(input.bFrames))
          }
        }
        if (o.audio !== 'none') args.push(...audioArgs(o))
        if (pass === 1) args.push('-f', 'null', '-')
        else args.push(...mux(o), part(ws.work, o.format))
        const { err } = await run(ff, args, {
          cwd: ws.work,
          signal,
          input: split ? undefined : feed,
          chunk: progress(p.duration, (x) => {
            const fraction = ((x.percent ?? 0) + (pass === 2 ? 100 : 0)) / (twice ? 200 : 100)
            update({ ...x, percent: Math.floor((split ? 65 : 0) + (split ? 34 : 99) * fraction) })
          })
        })
        if (err.trim()) throw new Fault('processing', err)
      }
      metrics.encodeMs += performance.now() - began
    }
    const out = part(ws.work, o.format)
    try {
      await encode(o)
    } catch (e) {
      if (
        signal.aborted ||
        !isHardware(job.encoder ?? '') ||
        !(ctx.prefs?.cpuFallback ?? o.device === 'auto') ||
        !(e instanceof Fault) ||
        e.message !== 'processing'
      )
        throw e
      metrics.fallbackEvents.push(job.encoder + ' → CPU · ' + e.message)
      job.warnings.push('fallback')
      if (await exists(out)) await import('node:fs/promises').then((m) => m.unlink(out))
      await encode({ ...o, device: 'cpu' })
    }
    signal.throwIfAborted()
    const extras = await publishCaptions(p, ff, ws.work, out, target.file, signal)
    const validationStart = performance.now()
    update({ status: 'validating', phase: 'validate' })
    const { result, warnings } = await validate(
      ff,
      fp,
      out,
      o,
      { duration: p.duration, frames: p.frames, video: !p.sound, audio: o.audio !== 'none' },
      signal,
      true
    )
    if (warnings.length) throw new Fault('validation', warnings.join(', '))
    if (result.start !== null && Math.abs(result.start) > 0.12) throw new Fault('validation', 'start')
    const mapped = [...(!p.sound ? ['-map', '0:v:0'] : []), ...(o.audio !== 'none' ? ['-map', '0:a:0'] : [])]
    const decode = await run(
      ff,
      [
        '-hide_banner',
        '-v',
        'error',
        '-xerror',
        ...restricted,
        '-threads',
        '5',
        '-i',
        out,
        ...mapped,
        ...(full ? [] : ['-t', '0.4']),
        '-progress',
        'pipe:1',
        '-f',
        'null',
        '-'
      ],
      { signal }
    )
    if (decode.err.trim()) throw new Fault('validation', decode.err)
    const frames = Number([...decode.out.matchAll(/^frame=(\d+)/gm)].at(-1)?.[1])
    if (full && !p.sound && frames !== p.frames)
      throw new Fault('validation', 'decoded ' + frames + ' / ' + p.frames)
    if (o.format === 'wav' && Number(result.streams[0].details.duration_ts) !== p.samples)
      throw new Fault('validation', 'samples')
    if (o.audio !== 'none') {
      const audio = result.streams.find((s) => s.type === 'audio')
      const measured = await measureOutput(
        ff,
        out,
        audio?.sample ?? o.sample,
        audio?.channels || 2,
        p.duration,
        signal
      )
      const limit = !input.raw && !p.mixerTap && !p.mixer?.bypass ? p.mixer?.mastering?.ceiling : undefined
      if (measured.truePeak != null) {
        job.outputPeak = measured.truePeak
        if ((measured.truePeak > 0 || measured.clips) && !job.warnings.includes('clipping'))
          job.warnings.push('clipping')
        if (limit !== undefined && measured.truePeak > limit) job.warnings.push('masterCeiling')
      }
      job.outputLoudness = measured
      update({ outputLoudness: measured, outputPeak: job.outputPeak, warnings: job.warnings.slice() })
    }
    await recheck(files)
    signal.throwIfAborted()
    if (
      p.captions?.mode === 'embed' &&
      result.streams.filter((s) => s.type === 'subtitle').length !== sidecars(p, target.file).length
    )
      throw new Fault('validation', 'subtitle')
    metrics.validationMs = performance.now() - validationStart
    if (metrics.hardwareDecodeFrames) job.decoder = (ctx.prefs?.decodeMode ?? 'auto') + ' + CPU'
    await publishMovie(out, target, extras)
    result.name = basename(target.file)
    Object.assign(job, {
      output: target.file,
      result,
      bytes: result.bytes,
      phase: 'complete',
      frame: !p.sound ? p.frames : undefined
    })
  } finally {
    metrics.nativeStillCount = stills.decoded
    metrics.stillHits = stills.hits
    stills.clear()
    await ws.clean().catch(() => job.warnings.push('cleanup'))
  }
}
