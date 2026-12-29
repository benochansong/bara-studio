import { dialog, shell, type BrowserWindow } from 'electron'
import { z } from 'zod'
import { basename, extname } from 'node:path'
import { copyFile, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { randomUUID } from 'node:crypto'
import type { Engine } from '../engine/service'
import type { MediaSession } from '../media/session'
import { bounded, keyOf } from '../services/files'
import { localFile } from '../media/analysis'
import { request, type Response, type AudioProvider } from '../../shared/library/ipc'
import {
  formats,
  collection,
  projectItem,
  initial,
  type Item,
  stamp,
  type Catalog
} from '../../shared/library/model'
import { indexText } from '../../shared/library/search'
import { Manager, merge } from './manager'
import { Audition, thumbnail } from './audition'
import { seconds } from '../../shared/library/model'
import { inspect, metadata, safe, fingerprint } from './assets'

const exchange = z.strictObject({
  version: z.literal(1),
  collection,
  hashes: z.array(z.string().regex(/^[a-f0-9]{64}$/)).max(50000)
})
export class LibraryService extends Manager implements AudioProvider {
  private audition = new Audition()
  private previewSignal = new AbortController()
  constructor(
    root: string,
    private win: BrowserWindow,
    engine: Engine,
    private media: MediaSession
  ) {
    super(
      root,
      () => ({ ff: engine.caps.ffmpeg?.path ?? '', fp: engine.caps.ffprobe?.path ?? '' }),
      (p) => {
        if (!win.isDestroyed()) win.webContents.send('studio:library-event', p)
      }
    )
  }
  getCapabilities() {
    return ['Local', 'Folder', 'Generated', 'Project']
  }
  getProgress() {
    return this.progress
  }
  async checkAvailability(id: string) {
    try {
      await safe(await this.getAudioMetadata(id))
      return true
    } catch {
      return false
    }
  }
  searchAudio(term: string) {
    return this.db?.items.filter((a) => indexText(a).includes(term.toLowerCase())) ?? []
  }
  async getAudioMetadata(id: string) {
    if (id.startsWith('p/')) {
      const { asset, path } = await this.media.source(id.slice(2))
      const a = projectItem(asset)
      if (!a.hash) a.hash = await fingerprint(path, this.previewSignal.signal)
      return a
    }
    return lookup(await this.open(), id)
  }
  async getLicenseInformation(id: string) {
    return (await this.getAudioMetadata(id)).note.rights
  }
  async getPreview(id: string, start: number, length: number) {
    const row = id.startsWith('p/')
      ? projectItem((await this.media.source(id.slice(2))).asset)
      : await this.getAudioMetadata(id)
    return this.audition.read(row, this.tools().ff, start, length, this.previewSignal.signal)
  }
  async importAuthorizedAudio(id: string, copy: boolean) {
    const a = await this.getAudioMetadata(id)
    if (a.provider === 'Project' && !copy) return a.asset
    const asset = await this.media.grantAudio(a.asset, copy)
    return {
      ...asset,
      preview: a.asset.preview,
      metadata: a.asset.metadata,
      streams: a.asset.streams,
      audioLibrary: stamp(a)
    }
  }
  close() {
    super.close()
    this.audition.clear()
    this.previewSignal.abort()
  }
  async handle(raw: unknown): Promise<Response> {
    const parsed = request.safeParse(raw)
    if (!parsed.success) return { error: 'invalid' }
    const q = parsed.data
    try {
      if (q.op === 'cancel') {
        this.cancel()
        this.previewSignal.abort()
        this.previewSignal = new AbortController()
        return {}
      }
      const db = await this.open()
      if (q.op === 'load') return { catalog: db, cache: this.cache }
      if (q.op === 'listen') return { pcm: await this.getPreview(q.id, q.start, q.length) }
      if (q.op === 'detail') {
        const a = await this.getAudioMetadata(q.id)
        await safe(a)
        const item =
          a.asset.streams || !this.tools().fp
            ? a
            : await metadata({ ...a }, this.tools().fp, this.previewSignal.signal)
        const analysis = await this.storage.get(a.hash)
        if (!analysis && !item.thumbnail && seconds(item) > 0 && seconds(item) <= 6 && this.tools().ff) {
          const pcm = await this.audition.read(item, this.tools().ff, 0, 6, this.previewSignal.signal)
          return { item: { ...item, thumbnail: thumbnail(pcm) }, analysis }
        }
        return { item, analysis }
      }
      if (q.op === 'link') {
        const generation = this.media.generation,
          assets = []
        for (const id of new Set(q.ids)) {
          if (generation !== this.media.generation) throw Error('stale')
          assets.push({ id, asset: await this.importAuthorizedAudio(id, q.copy) })
        }
        await this.media.saveAudioGrants()
        return { assets }
      }
      if (q.op === 'export') {
        const ext = q.format === 'collection' ? 'json' : q.format === 'public' ? 'csv' : q.format
        if (ext === 'json') exchange.parse(JSON.parse(q.content))
        const d = await dialog.showSaveDialog(this.win, {
          defaultPath:
            ext === 'json'
              ? 'Collection.json'
              : ext === 'csv'
                ? q.format === 'public'
                  ? 'Audio_Credits.csv'
                  : 'Audio_License_Report.csv'
                : 'Audio_Credits.txt',
          filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
        })
        if (d.canceled || !d.filePath) return { cancelled: true }
        if (extname(d.filePath).toLowerCase() !== '.' + ext) throw Error('invalid')
        await writeFile(d.filePath, q.content, { flag: 'wx' })
        return {}
      }
      if (q.op === 'purge')
        return await this.change(async (next) => {
          this.audition.clear()
          this.cache = await this.storage.trim(0)
          next.items = next.items.map((v) => ({ ...v, summary: undefined }))
          return {}
        })
      return await this.change(async (next, signal) => {
        switch (q.op) {
          case 'read': {
            const pick = await dialog.showOpenDialog(this.win, {
              properties: ['openFile'],
              filters: [{ name: 'JSON', extensions: ['json'] }]
            })
            if (pick.canceled) return { cancelled: true }
            const obj = exchange.parse(JSON.parse(await bounded(pick.filePaths[0], 4000000)))
            const rows = new Map(next.items.map((v) => [v.hash, v.id])),
              ids = obj.hashes.flatMap((h) => (rows.has(h) ? [rows.get(h)!] : []))
            if (next.collections.length >= 500) throw Error('tooLarge')
            next.collections.push({ ...obj.collection, ids, id: randomUUID() })
            return { unmatched: obj.hashes.length - ids.length }
          }
          case 'collections':
            next.collections = q.values
            return {}
          case 'prefs':
            next.prefs = q.value
            return {}
          case 'generate':
            return this.generate(next, q.recipes, signal)
          case 'used': {
            const ids = new Set(q.ids)
            next.items = next.items.map((a) =>
              ids.has(a.id) ? { ...a, uses: a.uses + 1, last: new Date().toISOString() } : a
            )
            return {}
          }
          case 'reference': {
            const from = lookup(next, q.from),
              into = lookup(next, q.into)
            if (
              from.id === into.id ||
              from.hash !== into.hash ||
              from.offline ||
              from.asset.absolutePath === into.asset.absolutePath
            )
              throw Error('invalid')
            if ((await fingerprint(await safe(from), signal)) !== into.hash) throw Error('changedSource')
            next.items[next.items.indexOf(into)] = {
              ...into,
              asset: { ...from.asset, id: into.asset.id },
              offline: false,
              folder: undefined,
              provider: into.provider === 'Generated' ? 'Generated' : 'Local',
              updated: new Date().toISOString()
            }
            return { selected: [into.id] }
          }
          case 'merge':
            merge(next, lookup(db, q.from), lookup(db, q.into))
            return {}
          case 'info': {
            const row = lookup(next, q.id)
            next.items[next.items.indexOf(row)] = { ...row, note: q.value, updated: new Date().toISOString() }
            return {}
          }
          case 'folder': {
            const f = next.folders.find((x) => x.id === q.id)
            if (!f) throw Error('missing')
            if (q.action === 'remove') {
              next.folders = next.folders.filter((v) => v.id !== q.id)
              next.items = next.items.map((v) =>
                v.folder === q.id ? { ...v, folder: undefined, provider: 'Local' } : v
              )
            } else if (q.action === 'reveal') {
              await shell.openPath(await localFile(f.path))
            } else if (q.action === 'watch')
              next.folders = next.folders.map((x) =>
                x === f ? { ...x, options: { ...x.options, watch: !x.options.watch } } : x
              )
            else return this.scan(next, [f.path], f.options, signal, f.id)
            return {}
          }
          case 'import': {
            const opts = q.options,
              extensions = opts.extensions.filter((v) => formats.includes(v))
            if (!extensions.length) throw Error('invalid')
            const d = await dialog.showOpenDialog(this.win, {
              properties: q.mode === 'files' ? ['multiSelections', 'openFile'] : ['openDirectory'],
              filters: [{ name: 'Audio', extensions }]
            })
            if (d.canceled) return { cancelled: true }
            let id: string | undefined
            if (q.mode === 'register') {
              const path = await localFile(d.filePaths[0])
              id = next.folders.find((v) => keyOf(v.path) === keyOf(path))?.id ?? randomUUID()
              next.folders = next.folders.filter((v) => v.id !== id)
              next.folders.push({ id, path, options: opts })
            }
            return this.scan(next, d.filePaths, opts, signal, id)
          }
          case 'peaks': {
            const peaks: { id: string; peakTime: number }[] = []
            const index = new Map(next.items.map((row, i) => [row.id, i]))
            for (const [n, id] of [...new Set(q.ids)].entries()) {
              signal.throwIfAborted()
              this.tick(n, q.ids.length, 'analyze')
              const i = index.get(id)
              const a = i === undefined ? await this.getAudioMetadata(id) : next.items[i]
              const updated =
                seconds(a) <= 6
                  ? { ...a, thumbnail: thumbnail(await this.audition.read(a, this.tools().ff, 0, 6, signal)) }
                  : await this.analysis(a, signal)
              if (i !== undefined) next.items[i] = updated
              const peakTime = updated.thumbnail?.peakTime ?? updated.summary?.peakTime
              if (peakTime === undefined) throw Error('noAudio')
              peaks.push({ id, peakTime })
            }
            return { peaks }
          }
          case 'analyze': {
            const issues: string[] = [],
              index = new Map(next.items.map((a, i) => [a.id, i]))
            let analysis
            for (const [j, id] of q.ids.entries()) {
              signal.throwIfAborted()
              this.tick(j, q.ids.length, 'analyze')
              try {
                const row = await this.getAudioMetadata(id)
                const value = await this.analysis(row, signal, q.start ?? 0, true)
                if (index.has(id)) next.items[index.get(id)!] = value
                if (j === 0) analysis = await this.storage.get(value.hash)
              } catch {
                signal.throwIfAborted()
                issues.push(id)
              }
            }
            return { issues, analysis }
          }
          case 'item': {
            const row = await this.getAudioMetadata(q.id),
              i = next.items.indexOf(row)
            if (q.action === 'reveal') {
              shell.showItemInFolder(await safe(row))
              return {}
            }
            if (q.action === 'wav') {
              if (row.asset.extension !== '.wav') throw Error('invalid')
              const d = await dialog.showSaveDialog(this.win, {
                defaultPath: basename(row.asset.absolutePath),
                filters: [{ name: 'WAV', extensions: ['wav'] }]
              })
              if (d.canceled || !d.filePath) return { cancelled: true }
              if (extname(d.filePath).toLowerCase() !== '.wav') throw Error('invalid')
              await copyFile(await safe(row), d.filePath, constants.COPYFILE_EXCL)
              return {}
            }
            if (q.action === 'collect' && i < 0) {
              const found = next.items.find((a) => a.hash === row.hash)
              if (found) return { selected: [found.id] }
              const v = await inspect(row.asset.absolutePath, initial, signal, this.tools().fp)
              v.note = row.note
              next.items.push(v)
              return { selected: [v.id] }
            }
            if (i < 0) throw Error('missing')
            if (q.action === 'remove') {
              next.items.splice(i, 1)
              next.collections = next.collections.map((c) => ({ ...c, ids: c.ids.filter((v) => v !== q.id) }))
            }
            if (q.action === 'evidence') {
              const d = await dialog.showOpenDialog(this.win, { properties: ['openFile'] })
              if (d.canceled) return { cancelled: true }
              const evidence = await localFile(d.filePaths[0])
              next.items[i] = { ...row, note: { ...row.note, rights: { ...row.note.rights, evidence } } }
              return { evidence }
            }
            if (q.action === 'relink') {
              const d = await dialog.showOpenDialog(this.win, {
                properties: ['openFile'],
                filters: [{ name: 'Audio', extensions: formats }]
              })
              if (d.canceled) return { cancelled: true }
              const v = await inspect(d.filePaths[0], initial, signal, this.tools().fp)
              if (v.hash !== row.hash) throw Error('changedSource')
              next.items[i] = {
                ...row,
                asset: { ...v.asset, id: row.asset.id },
                updated: new Date().toISOString(),
                offline: false,
                folder: undefined,
                provider: row.provider === 'Generated' ? 'Generated' : 'Local'
              }
            }
            return {}
          }
        }
      })
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'failed'
      return {
        error:
          (e as NodeJS.ErrnoException).code === 'EEXIST'
            ? 'exists'
            : (e as Error).name === 'AbortError'
              ? 'cancelled'
              : [
                    'noAudio',
                    'engine',
                    'busy',
                    'tooLarge',
                    'changedSource',
                    'stale',
                    'rightsConflict',
                    'range',
                    'missing',
                    'invalid'
                  ].includes(msg)
                ? msg
                : 'failed'
      }
    }
  }
}
function lookup(db: Catalog, id: string): Item {
  const a = db.items.find((x) => x.id === id)
  if (!a) throw Error('missing')
  return a
}
