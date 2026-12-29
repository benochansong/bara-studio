import { app, dialog, type BrowserWindow } from 'electron'
import { randomUUID } from 'node:crypto'
import { join, extname, basename } from 'node:path'
import { writeFile, stat } from 'node:fs/promises'
import { z } from 'zod'
import { request, type Request, type Reply } from '../../shared/scene3d/ipc'
import { hash, type Bundle } from '../../shared/scene3d/model'
import { readIndex, writeIndex, keyOf, safeDirectory } from '../services/files'
import { CanvasAdapter } from '../exchange/app'
import { SourceWatch } from '../exchange/watch'
import { invalid, digest, stable } from '../exchange/safe'
import type { MediaSession } from '../media/session'
import { ingest, pngURI } from './read'
import { Renders, type Tools } from './renders'
const entries = z.array(z.tuple([z.uuid(), z.string(), hash, z.string()]))
export class Scenes {
  private index = join(app.getPath('userData'), '3d-index.json')
  private items: z.infer<typeof entries> = []
  private queue: Promise<unknown> = readIndex(this.index, entries, []).then((v) => {
    this.items = v
  })
  private renders: Renders
  private adapter: CanvasAdapter
  private watch: SourceWatch
  constructor(
    private win: BrowserWindow,
    private media: MediaSession,
    path: () => string,
    korean: () => boolean,
    tools: Tools
  ) {
    this.renders = new Renders(media, tools, path)
    this.adapter = new CanvasAdapter(win, korean, true)
    this.watch = new SourceWatch((h) => this.notify(h))
  }
  private notify(h: string) {
    if (!this.win.isDestroyed()) this.win.webContents.send('studio:scene-change', h)
  }
  close() {
    this.renders.cancel()
    this.watch.close()
  }
  run(raw: unknown): Promise<Reply> {
    const q = request.safeParse(raw)
    if (!q.success) return Promise.resolve({ error: 'badSource' })
    const g = this.media.generation
    const result = this.queue
      .then(() => {
        if (g !== this.media.generation || this.win.isDestroyed()) return { error: 'stale' }
        return this.action(q.data, g)
      })
      .catch((e: unknown) => {
        const m = e instanceof Error ? e.message : ''
        return {
          error:
            (e as NodeJS.ErrnoException)?.code === 'ENOENT'
              ? 'missing'
              : [
                    'stale',
                    'integrity',
                    'version',
                    'saveFirst',
                    'unsupported',
                    'budget',
                    'encode',
                    'corrupt',
                    'unsafe'
                  ].includes(m)
                ? m
                : 'badSource'
        }
      })
    this.queue = result.then(() => {})
    return result
  }
  private async action(q: Request, g: number): Promise<Reply> {
    switch (q.op) {
      case 'app':
        return { app: await this.adapter.run(q.action) }
      case 'watch': {
        const paths = new Map<string, string>()
        for (const h of Object.keys(q.stamps)) {
          const entry = this.items.find((v) => v[0] === h)
          if (entry) paths.set(h, entry[1])
          else this.notify(h)
        }
        this.watch.sync(paths, q.stamps)
        return {}
      }
      case 'open': {
        const entry = this.items.find((v) => v[2] === q.digest) ?? invalid('missing')
        const local = join(await this.renders.dir(), 'Scenes', q.digest + '.json')
        const path =
          (await stat(local).then(
            () => local,
            () => entry?.[3]
          )) ?? invalid('missing')
        const handle = entry[0]
        const { data, modified } = await stable(path, 190 * 1024 * 1024)
        if (digest(data) !== q.digest) invalid('integrity')
        const bundle: Bundle = JSON.parse(data.toString())
        return { load: { bundle, digest: q.digest, handle, stamp: modified } }
      }
      case 'pick':
      case 'refresh':
      case 'movie':
      case 'sequence': {
        let path: string
        if (q.op === 'refresh') path = this.items.find((v) => v[0] === q.handle)?.[1] ?? invalid('missing')
        else {
          const ext =
            q.op === 'pick'
              ? ['json', 'gltf', 'glb']
              : q.op === 'sequence'
                ? ['png', 'jpg', 'jpeg', 'webp']
                : ['mov', 'mp4', 'webm']
          const r = await dialog.showOpenDialog(this.win, {
            properties: q.op === 'sequence' ? ['openFile', 'multiSelections'] : ['openFile'],
            filters: [{ name: 'BARA ENGINE', extensions: ext }]
          })
          if (r.canceled || !r.filePaths.length) return { error: 'cancelled' }
          if (!r.filePaths.every((p) => ext.includes(extname(p).slice(1).toLowerCase()))) invalid()
          path = r.filePaths[0]
          if (q.op === 'movie') return this.renders.transcode(path, q.rate, g)
          if (q.op === 'sequence') {
            const list = r.filePaths.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
            if (list.length > 5000) invalid('budget')
            const first = basename(list[0]).match(/^(.*?)(\d+)(\.\w+)$/)
            if (
              list.length > 1 &&
              (!first ||
                list.some(
                  (f, i) =>
                    basename(f) !==
                    first[1] + String(Number(first[2]) + i).padStart(first[2].length, '0') + first[3]
                ))
            )
              invalid('integrity')
            return this.renders.sequence(list, g)
          }
        }
        const read = await ingest(path)
        const handle = this.items.find((v) => keyOf(v[1]) === keyOf(path))?.[0] ?? randomUUID()
        const dir = join(await this.renders.dir(), 'Scenes')
        await safeDirectory(dir)
        const dest = join(dir, read.digest + '.json')
        const serialized = JSON.stringify(read.bundle)
        if (Buffer.byteLength(serialized) > 190 * 1024 * 1024) invalid('budget')
        await writeFile(dest, serialized, { flag: 'wx' }).catch(async (err: NodeJS.ErrnoException) => {
          if (err.code !== 'EEXIST' || digest((await stable(dest, 190 * 1024 * 1024)).data) !== read.digest)
            throw err
        })
        if (!this.items.some((v) => v[2] === read.digest && v[0] === handle && v[3] === dest)) {
          this.items.push([handle, path, read.digest, dest])
          await writeIndex(this.index, this.items)
        }
        return { load: { handle, ...read } }
      }
      case 'texture': {
        const { path, asset } = await this.media.source(q.assetId)
        if (asset.type !== 'image') invalid()
        const { data } = await stable(path)
        return { uri: pngURI(data), signature: digest(data) }
      }
      case 'start':
        if (!this.items.some((v) => v[2] === q.job.digest)) invalid('missing')
        return this.renders.start(q.job)
      case 'frame':
        return this.renders.frame(q.handle, q.frame, Buffer.from(q.png))
      case 'finish':
        return this.renders.finish(q.handle)
      case 'cancel':
        return this.renders.cancel()
    }
  }
}
