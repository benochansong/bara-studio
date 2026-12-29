import { mkdir, readdir, readFile, writeFile, stat, unlink } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { type Capabilities, type Job, type Options, type Probe, type Operation } from '../../shared/engine'
import { workspace, part, commit, destination, withNumber, exists, fresh } from './output'
import { Fault, progress, run } from './runner'
import { probe, selectStream, deep } from './probe'
import { build, isHardware } from './codec'
import { validate } from './validate'
export type Context = {
  prefs?: import('../../shared/engine').Prefs
  caps: Capabilities
  folder: string
  root: string
  journal: string
  check: boolean
  protect: string[]
  confirm: (file: string) => Promise<boolean>
  beforeCommit: () => Promise<void>
  preview?: (file: string) => Promise<void>
}
export const digest = (s: string) => createHash('sha256').update(s).digest('hex')
export const cached = (op: Job['kind']) => ['proxy', 'preview', 'filmstrip'].includes(op)
export const cacheFile = (root: string, k: string, hash: string, ext: string) =>
  join(root, k, hash + '.' + ext)
export const probeKey = (file: string, rev: string, c: Capabilities) => digest(file + rev + c.ffprobe?.hash)
export async function analyze(file: string, rev: string, ctx: Context, signal: AbortSignal, refresh = false) {
  const { caps: c, root } = ctx
  if (!c.ffprobe) throw new Fault('missing')
  const cache = cacheFile(root, 'probe', probeKey(file, rev, c), 'json')
  if (!refresh && (await exists(cache))) {
    try {
      const p = JSON.parse(await readFile(cache, 'utf8')) as Probe
      if (Array.isArray(p.streams) && p.streams.every((s) => Number.isSafeInteger(s.index) && s.index >= 0))
        return p
    } catch {
      /* Re-probe a damaged cache. */
    }
  }
  const result = await probe(c.ffprobe.path, file, signal)
  await mkdir(dirname(cache), { recursive: true })
  await writeFile(cache, JSON.stringify(result)).catch(() => {})
  return result
}
export async function processFile(
  file: string,
  j: Job,
  ctx: Context,
  signal: AbortSignal,
  update: (s: Partial<Job>) => void
) {
  const { caps: c } = ctx,
    kind = j.kind as Operation,
    o = j.settings
  const p = await analyze(file, j.revision, ctx, signal, ['quick', 'verify', 'deep', 'probe'].includes(kind))
  update({ probe: p, duration: p.duration ?? undefined, status: 'running' })
  if (['quick', 'probe'].includes(kind)) return
  if (!c.ffprobe) throw new Fault('missing')
  const fp = c.ffprobe.path
  const v = selectStream(p, 'video', o.v),
    a = selectStream(p, 'audio', o.a)
  if (kind === 'deep') {
    const bad = await deep(fp, file, p, o.v, signal, (s) =>
      update({
        seconds: s,
        percent: p.duration ? Math.min(99, Math.floor((s * 100) / p.duration)) : undefined
      })
    )
    if (bad) j.warnings.push('timestamps')
    await writeFile(
      cacheFile(ctx.root, 'probe', probeKey(file, j.revision, c), 'json'),
      JSON.stringify(p)
    ).catch(() => {})
    return
  }
  if (!c.ffmpeg) throw new Fault('missing')
  const ff = c.ffmpeg.path
  if (kind === 'verify') {
    const cmd = build(kind, p, file, '', o, c)
    const { err } = await run(ff, cmd.args, { signal, chunk: progress(cmd.duration, update) })
    if (err.trim()) {
      j.detail = err.slice(-4096)
      j.warnings.push('decode')
    }
    return
  }
  const internal = cached(kind)
  if ((kind === 'proxy' || kind === 'preview') && (o.start || o.end || !['mp4', 'webm'].includes(o.format)))
    throw new Fault('range')
  const folder = internal ? join(ctx.root, kind) : ctx.folder
  if (!folder) throw new Fault('folder')
  if (internal) await mkdir(folder, { recursive: true })
  const still = ['thumbnail', 'filmstrip', 'frame', 'sequence'].includes(kind)
  const many = kind === 'sequence'
  const hash = digest([file, j.revision, c.ffmpeg.hash, kind, JSON.stringify({ ...o, name: '' })].join('|'))
  const final = internal ? cacheFile(ctx.root, kind, hash, o.format) : ''
  if (final && (await exists(final))) {
    try {
      const s = await fresh(final)
      const result = await probe(fp, final, signal)
      if (!still) await ctx.preview?.(final)
      update({ output: final, bytes: s.size, result, encoder: 'cache' })
      return
    } catch (e) {
      if (signal.aborted) throw e
      throw new Fault('validation', 'Cached file. Clear cache and retry.')
    }
  }
  const estimate =
    o.quality === 'bitrate' || o.quality === 'twoPass'
      ? ((o.end || p.duration || 0) - o.start) * (o.kb + o.ab) * 125
      : 0
  const target = await destination(
    folder,
    internal ? { ...o, name: hash, collision: 'stop' } : o,
    ctx.protect,
    ctx.confirm,
    estimate
  )
  const space = await workspace(dirname(target.file), ctx.journal)
  try {
    const out = part(space.work, o.format),
      pattern = many ? out.replace(/\.[^.]+$/, '_%06d.' + o.format) : out
    const encode = async (settings: Options) => {
      const two = settings.quality === 'twoPass' && kind === 'conversion'
      const cmd = build(kind, p, file, pattern, settings, c, two ? 2 : 0)
      const execute = async (args: string[], pass: number) =>
        run(ff, args, {
          cwd: space.work,
          signal,
          chunk: progress(cmd.duration, (x) =>
            update({
              ...x,
              percent: two && x.percent !== undefined ? Math.floor((x.percent + pass * 100) / 2) : x.percent
            })
          )
        })
      update({
        encoder: cmd.enc,
        decoder: [v?.codec, a?.codec].filter(Boolean).join(' + ') + ' (CPU)',
        duration: cmd.duration
      })
      if (two) await execute(build(kind, p, file, pattern, settings, c, 1).args, 0)
      const { err } = await execute(cmd.args, two ? 1 : 0)
      if (err.trim()) throw new Fault('processing', err)
      return cmd
    }
    const cmd = await encode(o).catch(async (e) => {
      if (
        !(ctx.prefs?.cpuFallback ?? o.device === 'auto') ||
        !isHardware(j.encoder ?? '') ||
        signal.aborted ||
        !(e instanceof Fault) ||
        e.message !== 'processing'
      )
        throw e
      j.warnings.push('fallback')
      if (await exists(out)) await unlink(out)
      return encode({ ...o, device: 'cpu' })
    })
    j.warnings.push(...(cmd.warnings ?? []))
    update({ status: 'validating' })
    const frames = many
      ? (await readdir(space.work))
          .filter((f) => /^part_\d{6}\.\w+$/.test(f))
          .sort()
          .map((f) => join(space.work, f))
      : [out]
    if (!frames.length || (many && frames.length > o.count)) throw new Fault('validation')
    const targets = []
    let bytes = 0
    for (const [i, f] of frames.entries()) {
      signal.throwIfAborted()
      const dest = many
        ? await destination(
            folder,
            {
              ...o,
              name: o.name + '_' + String(i + 1).padStart(6, '0'),
              collision: o.collision === 'replace' ? 'stop' : o.collision
            },
            ctx.protect,
            ctx.confirm
          )
        : target
      targets.push(dest)
      bytes += (await fresh(f)).size
      if (!many || [0, Math.floor(frames.length / 2), frames.length - 1].includes(i)) {
        const { result, warnings } = await validate(
          ff,
          fp,
          f,
          o,
          {
            source: p,
            duration: cmd.duration,
            video: kind !== 'audio',
            still,
            audio: !still && !!a && o.audio !== 'none',
            keep: cmd.keep,
            proxy: kind === 'proxy'
          },
          signal,
          ctx.check
        )
        j.warnings.push(...warnings)
        j.result = result
      } else if (f !== withNumber(out, i + 1)) throw new Fault('validation')
    }
    if (internal && !still) await ctx.preview?.(out)
    await ctx.beforeCommit()
    signal.throwIfAborted()
    const saved: string[] = []
    try {
      for (const [i, t] of targets.entries()) {
        signal.throwIfAborted()
        await commit(frames[i], t)
        saved.push(t.file)
      }
    } catch (e) {
      if (many)
        for (const [i, f] of saved.entries()) {
          const orig = await stat(frames[i]),
            s = await stat(f).catch(() => null)
          if (s?.ino === orig.ino && s.dev === orig.dev) await unlink(f).catch(() => {})
        }
      throw e
    }
    j.output = targets[0].file
    j.bytes = bytes
    j.images = still ? frames.length : undefined
    if (j.result) j.result.name = j.output.split(/[\\/]/).at(-1)!
  } finally {
    await space.clean().catch(() => j.warnings.push('cleanup'))
  }
}
