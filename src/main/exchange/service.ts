import { app, dialog, shell, type BrowserWindow } from 'electron'
import { randomUUID } from 'node:crypto'
import { basename, dirname, extname, join } from 'node:path'
import { writeFile, mkdir, opendir, stat } from 'node:fs/promises'
import { setTimeout as pause } from 'node:timers/promises'
import { z } from 'zod'
import { request, extensions, type Reply, type Request } from '../../shared/exchange/model'
import { readIndex, writeIndex, safeDirectory, keyOf } from '../services/files'
import { localFile } from '../media/analysis'
import type { MediaSession } from '../media/session'
import { CanvasAdapter } from './app'
import { prepare } from './decode'
import { digest, picture, stable, invalid } from './safe'
import { SourceWatch } from './watch'
import { collectExchange } from './package'
const messages = [
  'offline',
  'badSource',
  'unsupported',
  'version',
  'budget',
  'rasterize',
  'unsafe',
  'writing',
  'integrity',
  'stale',
  'identity',
  'access',
  'saveFirst'
]
export class Exchange {
  private adapter: CanvasAdapter
  private sources = new Map<string, string>()
  private index = join(app.getPath('userData'), 'exchange-sources.json')
  private ready = readIndex(this.index, z.array(z.tuple([z.uuid(), z.string().max(4096)])), []).then(
    (list) => {
      this.sources = new Map(list)
    }
  )
  private watch: SourceWatch
  private queue: Promise<unknown> = Promise.resolve()
  private closed = false
  constructor(
    private win: BrowserWindow,
    private media: MediaSession,
    private project: () => string,
    private ko: () => boolean
  ) {
    this.adapter = new CanvasAdapter(win, ko)
    this.watch = new SourceWatch((id) => {
      if (!win.isDestroyed()) win.webContents.send('studio:exchange-update', id)
    })
  }
  close() {
    this.closed = true
    this.watch.close()
  }
  async run(raw: unknown): Promise<Reply> {
    const parsed = request.safeParse(raw)
    if (!parsed.success) return { error: 'badSource' }
    const generation = this.media.generation
    const task = this.queue
      .then(async () => {
        await this.ready
        if (this.closed || generation !== this.media.generation) return { error: 'stale' }
        return this.handle(parsed.data, generation)
      })
      .catch((e: unknown) => {
        const code = (e as NodeJS.ErrnoException)?.code
        return {
          error:
            code === 'ENOENT'
              ? 'missing'
              : code === 'EACCES' || code === 'EPERM'
                ? 'access'
                : e instanceof Error && messages.includes(e.message)
                  ? e.message
                  : 'badSource'
        }
      })
    this.queue = task.then(() => {})
    return task
  }
  private path(handle: string) {
    return this.sources.get(handle) ?? invalid('offline')
  }
  private async inspect(path: string, launch = false): Promise<Reply> {
    const handle = [...this.sources].find(([, p]) => keyOf(p) === keyOf(path))?.[0] ?? randomUUID()
    const { sheet } = await prepare(path, handle)
    if (!this.sources.has(handle)) {
      this.sources.set(handle, path)
      await writeIndex(this.index, [...this.sources])
    }
    if (launch) {
      try {
        await this.adapter.launch(path)
      } catch {
        return { sheet, error: 'identity' }
      }
    }
    return { sheet, launched: launch }
  }
  private async handle(q: Request, generation: number): Promise<Reply> {
    const ko = this.ko()
    switch (q.op) {
      case 'app':
        return { app: await this.adapter.run(q.action) }
      case 'pick': {
        const selected = await dialog.showOpenDialog(this.win, {
          properties: ['openFile'],
          filters: [{ name: 'BARA CANVAS · PNG / JPEG / WebP / BMP / SVG', extensions }]
        })
        if (selected.canceled || !selected.filePaths.length) return { cancelled: true }
        const path = selected.filePaths[0]
        if (!extensions.includes(extname(path).slice(1).toLowerCase())) invalid('unsupported')
        return this.inspect(path)
      }
      case 'inspect':
        return { sheet: (await prepare(this.path(q.handle), q.handle)).sheet }
      case 'watch': {
        const sources = new Map<string, string>()
        for (const id of new Set(q.handles)) {
          const path = this.sources.get(id)
          if (path) sources.set(id, path)
        }
        this.watch.sync(sources, q.stamps)
        for (const id of q.handles)
          if (!sources.has(id) && !this.win.isDestroyed())
            this.win.webContents.send('studio:exchange-update', id)
        return {}
      }
      case 'locate': {
        const picked = await dialog.showOpenDialog(this.win, {
          properties: ['openDirectory'],
          title: ko ? '체크섬이 일치하는 원본 모두 다시 연결' : 'Relink all matching sources by checksum'
        })
        if (picked.canceled || !picked.filePaths.length) return { cancelled: true }
        const dir = picked.filePaths[0]
        await safeDirectory(dir)
        const wanted = new Set(q.hashes),
          files = new Map<string, string | null>()
        let remaining = 512 * 1024 * 1024,
          count = 0
        for await (const item of await opendir(dir)) {
          if (++count > 5000) invalid('budget')
          if (!item.isFile() || !extensions.includes(extname(item.name).slice(1).toLowerCase())) continue
          const path = join(dir, item.name)
          const size = (await stat(path)).size
          if (!size || size > 96 * 1024 * 1024) continue
          if ((remaining -= size) < 0) invalid('budget')
          const hash = digest((await stable(path)).data)
          if (wanted.has(hash)) files.set(hash, files.has(hash) ? null : path)
        }
        const matches = []
        for (const [hash, path] of files) {
          if (!path) continue
          if (generation !== this.media.generation || this.closed) invalid('stale')
          const { sheet } = await this.inspect(path)
          if (!sheet || sheet.hash !== hash) return invalid('stale')
          const { source, handle, documentId, modified, parts } = sheet
          matches.push({
            hash,
            source,
            handle,
            documentId,
            modified,
            layers: Object.fromEntries(parts.map((p) => [p.layerId, p.partHash]))
          })
        }
        return { matches }
      }
      case 'reveal':
        shell.showItemInFolder(await localFile(this.path(q.handle)))
        return {}
      case 'apply': {
        const project = this.project()
        if (!project) invalid('saveFirst')
        const path = this.path(q.handle)
        await pause(350)
        const { sheet, png } = await prepare(path, q.handle, q.ids)
        if (sheet.hash !== q.hash || png.size !== new Set(q.ids).size) invalid('stale')
        const dir = join(dirname(project), 'Media')
        await safeDirectory(dir)
        const parts = q.ids.map((id) => sheet.parts.find((p) => p.layerId === id) ?? invalid('stale'))
        if (parts.reduce((n, p) => n + png.get(p.layerId)!.length, 0) > 180 * 1024 * 1024) invalid('budget')
        const paths: string[] = []
        for (const p of parts) {
          const file = join(dir, 'Canvas-' + randomUUID() + '.png')
          const b = png.get(p.layerId)!
          await writeFile(file, b, { flag: 'wx' })
          if (digest((await stable(file)).data) !== p.partHash) invalid('integrity')
          paths.push(file)
        }
        if (
          this.project() !== project ||
          generation !== this.media.generation ||
          digest((await stable(path)).data) !== q.hash
        )
          invalid('stale')
        const assets = await this.media.grantExchange(paths, generation)
        return {
          sheet,
          assets: assets.map((asset, i) => ({ asset: { ...asset, name: parts[i].name }, part: parts[i] }))
        }
      }
      case 'package': {
        const dir = await dialog.showOpenDialog(this.win, {
          properties: ['openDirectory', 'createDirectory']
        })
        if (dir.canceled) return { cancelled: true }
        let original: Buffer | undefined
        if (q.original) {
          const source = this.path(q.original.handle)
          if (extname(source).toLowerCase() !== '.bcanvas') invalid('unsupported')
          const answer = await dialog.showMessageBox(this.win, {
            type: 'warning',
            message: ko
              ? '원본 CANVAS 문서를 패키지에 포함할까요?'
              : 'Include the original CANVAS document in this package?',
            detail: source,
            buttons: ko ? ['취소', '포함'] : ['Cancel', 'Include'],
            cancelId: 0,
            defaultId: 0
          })
          if (answer.response !== 1) return { cancelled: true }
          original = (await stable(source)).data
          if (digest(original) !== q.original.hash) invalid('stale')
        }
        return { saved: await collectExchange(dir.filePaths[0], this.media, q.assets, q.name, original) }
      }
      case 'edit':
      case 'frame': {
        if (q.op === 'edit' && q.handle) {
          const path = this.path(q.handle)
          if (
            !['.bcanvas', '.png', '.jpg', '.jpeg', '.bmp', '.webp', '.svg'].includes(
              extname(path).toLowerCase()
            )
          )
            invalid('unsupported')
          const confirm = await dialog.showMessageBox(this.win, {
            type: 'warning',
            message: ko ? '외부 원본을 편집할까요?' : 'Edit the original external document?',
            detail: path,
            buttons: ko ? ['취소', '원본 열기'] : ['Cancel', 'Open original'],
            defaultId: 0,
            cancelId: 0
          })
          if (confirm.response !== 1) return { cancelled: true }
          return this.inspect(path, true)
        }
        const base = await dialog.showOpenDialog(this.win, {
          properties: ['openDirectory', 'createDirectory'],
          title: ko ? '작업 사본 폴더' : 'Working copy folder'
        })
        if (base.canceled || !base.filePaths.length) return { cancelled: true }
        const dest = join(base.filePaths[0], 'BARA-' + randomUUID())
        await safeDirectory(base.filePaths[0])
        await mkdir(dest)
        if (q.op === 'edit') {
          const { asset, path } = await this.media.source(q.assetId)
          if (asset.type !== 'image' || !extensions.includes(extname(path).slice(1).toLowerCase()))
            invalid('unsupported')
          const out = join(dest, basename(path))
          await writeFile(out, (await stable(path)).data, { flag: 'wx' })
          return this.inspect(out, q.launch)
        }
        const b = Buffer.from(q.bytes)
        const { width, height, type } = picture(b)
        if (type !== 'png') invalid('badSource')
        const path = join(dest, q.monitor + '-' + q.frame + '.png')
        await writeFile(path, b, { flag: 'wx' })
        const { projectId, sequenceId, frame, timecode, monitor, revision } = q
        await writeFile(
          join(dest, 'frame.json'),
          JSON.stringify({
            projectId,
            sequenceId,
            frame,
            timecode,
            monitor,
            revision,
            width,
            height,
            colorSpace: 'sRGB',
            checksum: digest(b)
          }),
          { flag: 'wx' }
        )
        return this.inspect(path, q.launch)
      }
    }
  }
}
