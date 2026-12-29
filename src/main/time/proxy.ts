import { z } from 'zod'
import { readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { Engine } from '../engine/service'
import { run } from '../engine/runner'
import { dimensions } from '../engine/codec'
import { probe, selectStream } from '../engine/probe'
import { workspace } from '../engine/output'
import { mappedVideo } from './video'
import { writeAudio } from './audio'
import { clipSchema, rateSchema } from '../../shared/project'
import { range, validateTimeMapping } from '../../shared/time/mapping'
const request = z.strictObject({
  id: z.uuid(),
  clip: clipSchema,
  rate: rateSchema,
  start: z.int().min(0).max(1e9),
  count: z.int().min(1).max(300)
})
const cancel = z.strictObject({ cancel: z.uuid() })
type Lookup = (id: string) => Promise<{ path: string; revision: string }>
export class ProxyQueue {
  jobs = new Map<string, AbortController>()
  active = 0
  close() {
    for (const job of this.jobs.values()) job.abort()
  }
  async handle(raw: unknown, engine: Engine, lookup: Lookup) {
    const stop = cancel.safeParse(raw)
    if (stop.success) {
      this.jobs.get(stop.data.cancel)?.abort()
      return null
    }
    const input = request.safeParse(raw)
    if (!input.success || this.jobs.size >= 32) return null
    const { clip: c, rate, start, count, id } = input.data,
      fps = rate.num / rate.den
    if (
      !c.remap ||
      (c.type !== 'audio' && c.type !== 'video') ||
      this.jobs.has(id) ||
      count > Math.ceil(6 * fps)
    )
      return null
    const job = new AbortController(),
      signal = AbortSignal.any([job.signal, AbortSignal.timeout(120000)])
    this.jobs.set(id, job)
    let running = false
    try {
      while (this.active >= 2) {
        signal.throwIfAborted()
        await new Promise((resolve) => setTimeout(resolve, 60))
      }
      this.active++
      running = true
      await engine.ready
      while (engine.checking) {
        signal.throwIfAborted()
        await new Promise((resolve) => setTimeout(resolve, 60))
      }
      const ff = engine.caps.ffmpeg?.path,
        fp = engine.caps.ffprobe?.path
      if (!ff || !fp) return null
      const { path, revision } = await lookup(c.assetId)
      const info = await probe(fp, path, signal),
        audio = c.type === 'audio'
      const stream = selectStream(info, c.type, c.streams?.[audio ? 'a' : 'v'])
      if (!stream) return null
      const b = range(c, fps)
      validateTimeMapping(c.remap, b, c.durationFrames, (stream.duration ?? info.duration ?? 0) + 0.08)
      if (start < c.startFrame - fps * 60 || start > c.startFrame + c.durationFrames + fps * 60) return null
      const ws = await workspace(engine.root, engine.journal)
      try {
        const file = join(ws.work, audio ? 'part.wav' : 'part.mp4')
        if (audio)
          await writeAudio(
            { ff, path, stream: stream.index, hz: 48000, signal },
            file,
            c,
            fps,
            Math.round(((start - c.startFrame) * 48000) / fps),
            Math.round((count * 48000) / fps)
          )
        else {
          const [width, height] = dimensions(stream)
          if (!width || !height || width * height > 33554432) return null
          const scale = Math.min(1, 800 / Math.max(width, height)),
            w = Math.max(2, Math.round((width * scale) / 2) * 2),
            h = Math.max(2, Math.round((height * scale) / 2) * 2)
          const video = mappedVideo(
            {
              ff,
              fp,
              path,
              stream: stream.index,
              revision,
              signal,
              w,
              h,
              rgb: 'scale=' + w + ':' + h + ':flags=bicubic,format=rgba'
            },
            c,
            fps
          )
          try {
            await run(
              ff,
              [
                '-v',
                'error',
                '-n',
                '-f',
                'rawvideo',
                '-s',
                w + 'x' + h,
                '-r',
                rate.num + '/' + rate.den,
                '-pix_fmt',
                'rgba',
                '-i',
                'pipe:0',
                '-an',
                '-c:v',
                'libx264',
                '-threads',
                '3',
                '-preset',
                'ultrafast',
                '-crf',
                '13',
                '-g',
                '15',
                '-pix_fmt',
                'yuv420p',
                file
              ],
              {
                signal,
                input: async (pipe, stop) => {
                  for (let i = 0; i < count; i++) {
                    signal.throwIfAborted()
                    stop.throwIfAborted()
                    const data = await video.frame(start + i)
                    await new Promise<void>((ok, bad) => pipe.write(data, (e) => (e ? bad(e) : ok())))
                  }
                  pipe.end()
                }
              }
            )
          } finally {
            video.close()
          }
        }
        if ((await stat(file)).size > 32 * 1024 * 1024) return null
        signal.throwIfAborted()
        return new Uint8Array(await readFile(file))
      } finally {
        await ws.clean()
      }
    } catch {
      return null
    } finally {
      this.jobs.delete(id)
      if (running) this.active--
    }
  }
}
