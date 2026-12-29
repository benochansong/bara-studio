import { app, dialog, type BrowserWindow } from 'electron'
import { basename, extname, join } from 'node:path'
import { z } from 'zod'
import { brand, type Asset, book } from '../../shared/thumbnail/model'
import { command, type Video, type Response, type Option } from '../../shared/thumbnail/ipc'
import { context } from '../../shared/thumbnail/context'
import { render, release, type Media } from './render'
import { findFrames, extract, inspect, register, revision } from './frames'
import { families } from './type'
import { reopen, serialize, put, readImage } from './store'
import { batch } from './export'
import { bounded, localPath, decode } from '../services/files'
type Engine = () => Promise<{ ff?: string; probe?: string }>
export class ThumbnailService {
  private media: Media = new Map()
  private videos = new Map<string, { file: string; video: Video }>()
  private candidates = new Map<string, Option[]>()
  private frames = new Map<string, Asset>()
  private ctl = new AbortController()
  private busy = false
  private folder = join(app.getPath('userData'), 'ThumbnailStudio')
  constructor(
    private win: BrowserWindow,
    private tools: Engine,
    private asset: (id: string) => Promise<{ path: string }>,
    private completed: (id: string) => Promise<string[] | undefined>
  ) {}
  close() {
    this.ctl.abort()
    this.videos.clear()
    this.media.clear()
    this.frames.clear()
    this.candidates.clear()
    release()
  }
  private async select(folder = false, extensions = ['json'], multi = false) {
    const r = await dialog.showOpenDialog(this.win, {
      properties: folder
        ? ['openDirectory', 'createDirectory']
        : multi
          ? ['openFile', 'multiSelections']
          : ['openFile'],
      ...(folder ? {} : { filters: [{ name: 'BARA Studio', extensions }] })
    })
    if (r.canceled || r.filePaths.length === 0) throw Error('cancel')
    if (r.filePaths.length > 120 || !r.filePaths.every(localPath)) throw Error('access')
    return r.filePaths
  }
  private async add(files: string[], signal: AbortSignal) {
    const assets: Asset[] = [],
      videos: Video[] = [],
      errors: string[] = []
    for (const file of files) {
      signal.throwIfAborted()
      try {
        if (!localPath(file)) throw Error('access')
        if (/\.(webp|png|jpe?g)$/i.test(file)) {
          const a = await register(this.media, await readImage(file), basename(file), await revision(file))
          assets.push(a)
        } else {
          const { probe } = await this.tools()
          if (
            !probe ||
            !['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v'].includes(extname(file).toLowerCase())
          )
            throw Error('video')
          const video = await inspect(probe, file, signal)
          videos.push(video)
          this.videos.set(video.id, { file, video })
        }
      } catch {
        errors.push(basename(file))
      }
    }
    return { assets, videos, errors }
  }
  async handle(raw: unknown): Promise<Response> {
    try {
      const q = command.parse(raw)
      if (q.op === 'stop') {
        this.ctl.abort()
        return {}
      }
      if (q.op === 'reset') {
        this.close()
        return {}
      }
      if (q.op === 'fonts') return { fonts: families().filter((f) => !/[\\;",{}]/.test(f)) }
      if (this.busy) return { error: 'busy' }
      this.busy = true
      this.ctl = new AbortController()
      const { signal } = this.ctl
      try {
        switch (q.op) {
          case 'raster': {
            const { canvas, quality } = await render(q.doc, this.media, q.doc.width, undefined, false, null)
            if (quality.status === 'Error') throw Error('missing')
            const a = await register(this.media, await canvas.encode('png'), 'Raster', q.doc.id)
            return { assets: [{ ...a, origin: 'raster' }] }
          }
          case 'capture': {
            const a = await register(
              this.media,
              Buffer.from(q.data.split(',')[1], 'base64'),
              'Timeline',
              q.revision
            )
            return { assets: [{ ...a, origin: 'timeline', frame: q.frame }] }
          }
          case 'pick':
            return await this.add(
              await this.select(
                false,
                ['png', 'jpg', 'jpeg', 'webp', 'mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v'],
                true
              ),
              signal
            )
          case 'asset': {
            if (!q.job) return await this.add([(await this.asset(q.id)).path], signal)
            const files = await this.completed(z.uuid().parse(q.id))
            if (!files) throw Error('receipt')
            return {
              ...(await this.add([files[1]], signal)),
              sources: [context(decode(await bounded(files[0])))]
            }
          }
          case 'project': {
            const sources = [],
              errors = []
            for (const file of await this.select(false, ['barastudio'], true)) {
              try {
                sources.push(context(decode(await bounded(file))))
              } catch {
                errors.push(basename(file))
              }
            }
            return { sources, errors }
          }
          case 'scan':
          case 'frame': {
            const item = this.videos.get(q.id),
              { ff } = await this.tools()
            if (!item || !ff) throw Error('video')
            const { file, video } = item
            if ((await revision(file)) !== video.revision) throw Error('changed')
            const key = JSON.stringify(q)
            if (q.op === 'scan') {
              const options = this.candidates.get(key) || (await findFrames(ff, file, video, q.scan, signal))
              if (this.candidates.size > 18) this.candidates.clear()
              this.candidates.set(key, options)
              return { options }
            }
            const hit = this.frames.get(key)
            if (hit) return { assets: [hit] }
            const f = await extract(ff, file, video, Math.max(0, q.seconds - 0.00005), false, signal)
            const a = await register(this.media, f.bytes, video.name, video.revision, video, f.seconds)
            this.frames.set(key, a)
            return { assets: [a] }
          }
          case 'brandIn':
            return { brand: brand.parse(JSON.parse(await bounded((await this.select())[0], 65536))) }
          case 'brandOut':
            return {
              path: await put(
                (await this.select(true))[0],
                'Thumbnail_Brand.json',
                JSON.stringify(q.value, null, 2)
              )
            }
          case 'open':
          case 'restore': {
            const path = q.op === 'open' ? (await this.select())[0] : join(this.folder, 'Recovery.json')
            const loaded = await reopen(path)
            signal.throwIfAborted()
            this.media = loaded.media
            this.videos.clear()
            this.frames.clear()
            this.candidates.clear()
            return { path, value: loaded.value }
          }
          case 'save': {
            const dir = q.draft ? this.folder : (await this.select(true))[0]
            const encoded = serialize(q.value, this.media)
            return {
              path: await put(dir, q.draft ? 'Recovery.json' : 'Thumbnail_Project.json', encoded, q.draft)
            }
          }
          case 'export':
            return await batch(
              (await this.select(true))[0],
              book.parse(q.value),
              this.media,
              q.ids,
              q.settings,
              signal,
              q.only
            )
          case 'render': {
            const { canvas, quality } = await render(q.doc, this.media, q.width, q.only, q.mask)
            return { data: canvas.toDataURL('image/png'), quality }
          }
        }
        return { error: 'invalid' }
      } finally {
        this.busy = false
      }
    } catch (e) {
      const code = (e as NodeJS.ErrnoException)?.code
      return {
        error:
          e instanceof z.ZodError
            ? 'invalid'
            : code === 'ENOSPC'
              ? 'storage'
              : code === 'ENOENT'
                ? 'missing'
                : e instanceof Error && /^[\w-]{1,25}$/.test(e.message)
                  ? e.message
                  : 'failed'
      }
    }
  }
}
