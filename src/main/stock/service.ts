import { join, dirname } from 'node:path'
import { dialog, safeStorage, shell, type BrowserWindow } from 'electron'
import { statfs } from 'node:fs/promises'
import type { MediaSession } from '../media/session'
import {
  external,
  clean,
  type Command,
  type Reply,
  type Remote,
  type Progress
} from '../../shared/stock/model'
import { canDownload, authorized, creditText } from '../../shared/stock/plan'
import { videoOf } from '../../shared/stock/search'
import { registry } from './catalog'
import { urlFor } from './adapters'
import { ranges, Transfer } from './download'
import { writeUnique } from '../imageGen/storage'
import { readIndex, writeIndex, safeDirectory } from '../services/files'
import { z } from 'zod'
import { hash } from '../imageGen/pixels'
export class Stock {
  private catalogs: ReturnType<typeof registry>
  private ready: Promise<unknown>
  private active = new Map<string, Transfer>()
  private downloads = new Set<string>()
  private pending = new Map<string, AbortController>()
  constructor(
    private win: BrowserWindow,
    private root: string,
    private media: MediaSession,
    private path: () => string,
    private ff: () => string | undefined,
    private probe: () => string | undefined,
    private blocked: () => boolean
  ) {
    this.catalogs = registry(root, safeStorage, blocked)
    this.ready = Promise.all([...this.catalogs.values()].map((c) => c.initialize()))
  }
  get busy() {
    return this.active.size > 0 || this.pending.size > 0
  }
  close() {
    for (const c of this.catalogs.values()) c.dispose()
    for (const d of this.active.values()) d.control('cancel')
    for (const c of this.pending.values()) c.abort()
  }
  hotlink(value: string) {
    return this.catalogs.get('Unsplash')!.allowPhoto(value)
  }
  private find(token: string) {
    const c = [...this.catalogs.values()].find((x) => x.has(token))
    if (!c) throw Error('expired')
    return c
  }
  async preview(req: Request) {
    try {
      if (req.method !== 'GET') throw Error('access')
      const [, token, kind] = new URL(req.url).pathname.split('/')
      return await this.find(token).getPreview(token, kind, req.headers.get('range') ?? '', req.signal)
    } catch {
      return new Response(null, { status: 403 })
    }
  }
  private async confirm(ko: boolean, message: string, detail: string) {
    const result = await dialog.showMessageBox(this.win, {
      type: 'question',
      message,
      detail,
      buttons: ko ? ['취소', '승인'] : ['Cancel', 'Approve'],
      defaultId: 0,
      cancelId: 0
    })
    if (result.response !== 1) throw Error('cancelled')
  }
  private async acquire(q: Extract<Command, { action: 'acquire' }>): Promise<Reply> {
    const catalog = this.find(q.token),
      item = catalog.getAssetDetails(q.token),
      p = catalog.getProviderInfo(),
      uns = p === 'Unsplash'
    if (!authorized(q.license) || (!uns && !canDownload(q.license))) throw Error('license')
    const path = this.path(),
      generation = this.media.generation
    if (!path) throw Error('saveFirst')
    const guard = () => {
      if (generation !== this.media.generation || path !== this.path()) throw Error('stale')
      if (this.blocked()) throw Error('privacy')
    }
    const stamp = hash(path + item.id),
      name = join(this.root, 'Stock', 'Acquired', stamp + '.json')
    if (this.active.size >= 2 || this.active.has(q.id)) throw Error('busy')
    if (this.downloads.has(stamp)) throw Error('duplicate')
    this.downloads.add(stamp)
    const notify = (stock: Progress) => {
      if (!this.win.isDestroyed())
        this.win.webContents.send('studio:ai-update', { id: q.id, stage: 'running', stock })
    }
    const task = new Transfer(q.id, notify, guard)
    this.active.set(q.id, task)
    try {
      task.progress('Checking')
      const previous = await readIndex(name, z.object({ at: z.number() }), { at: 0 })
      const file = item.files.find((r) => r.id === q.file)
      if (!uns && !file?.url) throw Error('expired')
      const l = (en: string, ko: string) => (q.ko ? ko : en)
      let dir = dirname(path)
      if (q.custom && !uns) {
        const r = await dialog.showOpenDialog(this.win, { properties: ['openDirectory', 'createDirectory'] })
        if (r.canceled) throw Error('cancelled')
        dir = r.filePaths[0]
        await safeDirectory(dir)
      }
      const d = await statfs(dir),
        free = d.bavail * d.bsize
      await this.confirm(
        q.ko,
        uns
          ? l(
              'Register the online reference and notify Unsplash?',
              '온라인 참조로 등록하고 Unsplash에 선택을 알릴까요?'
            )
          : l('Download this version to your media folder?', '이 버전을 미디어 폴더에 저장할까요?'),
        [
          previous.at
            ? l('Acquired before. Check for duplicates.', '이전에 받은 자료입니다. 중복을 확인하세요.')
            : '',
          creditText(item),
          uns ? '' : dir,
          uns
            ? ''
            : (file?.quality ?? '') +
              ' · ' +
              (file?.bytes ?? 'N/A') +
              ' B · ' +
              l('Available', '여유') +
              ' ' +
              Math.floor(free / 1048576) +
              ' MiB',
          q.license.name,
          q.license.notes.slice(0, 300)
        ]
          .filter(Boolean)
          .join('\n')
      )
      guard()
      await task.wait()
      const record = { ...clean(item), license: { ...q.license, attribute: true }, acquired: Date.now() }
      if (uns) {
        await catalog.track(q.token, q.id)
        guard()
        return { tracked: true, record }
      }
      const output = await task.file(dir, p, file!.url!, videoOf(item), this.ff() ?? '', this.probe() ?? '')
      guard()
      const asset = await this.media.grantStock(
        output.file,
        { type: 'stock', url: item.page, creator: item.creator.slice(0, 512), usage: q.license.notes },
        creditText(item),
        q.license.name,
        generation
      )
      guard()
      await writeIndex(name, { at: record.acquired })
      return { asset, record: { ...record, media: asset.id, hash: output.hash } }
    } catch (e) {
      if (task.signal.aborted) throw Error('cancelled')
      throw e
    } finally {
      this.downloads.delete(stamp)
      this.active.delete(q.id)
    }
  }
  async handle(q: Command): Promise<Reply> {
    try {
      await this.ready
      if (q.action === 'control') {
        this.active.get(q.id)?.control(q.operation)
        if (q.operation === 'cancel') {
          this.pending.get(q.id)?.abort()
          for (const c of this.catalogs.values()) c.cancel(q.id)
        }
        return {}
      }
      if (q.action === 'report') {
        const r = await dialog.showSaveDialog(this.win, {
          defaultPath: 'MediaCredits-' + Date.now() + '.' + q.format
        })
        if (r.canceled || !r.filePath) throw Error('cancelled')
        if (!r.filePath.toLowerCase().endsWith('.' + q.format)) throw Error('access')
        await writeUnique(r.filePath, Buffer.from(q.text))
        return {}
      }
      if (q.action === 'analyze') {
        const c = new AbortController()
        this.pending.set(q.id, c)
        try {
          const { asset, path } = await this.media.source(q.asset)
          if (asset.type !== 'video' || !q.seconds) throw Error('short')
          return {
            ranges: await ranges(
              path,
              this.ff() ?? '',
              asset.metadata.duration ?? 0,
              q.seconds,
              q.used,
              c.signal
            )
          }
        } finally {
          this.pending.delete(q.id)
        }
      }
      if (q.action === 'clear') {
        await Promise.all([...this.catalogs.values()].map((x) => x.clear()))
        return {}
      }
      if (q.action === 'credentials' || q.action === 'keys') {
        if (q.action === 'credentials') await this.catalogs.get(q.provider)!.credentials(q.secret, q.persist)
        const keys: Partial<Record<Remote, string>> = {}
        for (const p of external) keys[p] = this.catalogs.get(p)!.status()
        const disk = await statfs(this.path() ? dirname(this.path()) : this.root)
        return { keys, secure: this.catalogs.get('Pexels')!.secure(), free: disk.bavail * disk.bsize }
      }
      if (this.blocked()) throw Error('privacy')
      if (q.action === 'open') {
        await shell.openExternal(urlFor(q.provider, q.url, 'page').href)
        return {}
      }
      if (q.action === 'acquire') return await this.acquire(q)
      const provider = this.catalogs.get(q.provider)!
      provider.validateConfiguration()
      const generation = this.media.generation
      await this.confirm(
        q.ko,
        q.ko
          ? '검색어와 필터를 이 서비스로 전송할까요?'
          : 'Send the search terms and filters to this provider?',
        q.provider +
          ' · ' +
          q.query +
          '\n' +
          [q.filter.kind, q.filter.color, q.filter.category, q.filter.lang].join(' ')
      )
      if (generation !== this.media.generation) throw Error('stale')
      return await provider.search(q)
    } catch (e) {
      const code = e instanceof Error ? e.message : ''
      return {
        error:
          /^(auth|network|access|rate|cancelled|reference|restricted|corrupt|size|privacy|response|unsupported|storage|stale|disk|duplicate|license|expired|address|short|range|busy|saveFirst|ffmpeg)$/.test(
            code
          )
            ? code
            : 'invalid'
      }
    }
  }
}
