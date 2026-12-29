import { dialog, type BrowserWindow } from 'electron'
import { basename } from 'node:path'
import { formats, type Asset } from '../../shared/research/model'
import { type Query, type Report } from '../../shared/research/ipc'
import { searchWeb, address } from './providers'
import { webUrl, collect } from './network'
import { Archive } from './storage'
import { ocr } from './ocr'
export class Research {
  private tasks = new Map<string, AbortController>()
  private grants = new Set<string>()
  constructor(
    private win: BrowserWindow,
    private archive: Archive,
    private local: () => boolean
  ) {}
  close() {
    for (const v of this.tasks.values()) v.abort()
  }
  private async confirm(ko: boolean, message: string, detail: string) {
    const r = await dialog.showMessageBox(this.win, {
      type: 'question',
      message,
      detail,
      buttons: ko ? ['취소', '한 번 허용'] : ['Cancel', 'Allow once'],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    })
    if (r.response !== 1) throw Error('cancelled')
  }
  private async files(paths: string[], signal: AbortSignal) {
    const assets: Asset[] = [],
      failed: string[] = []
    for (const p of paths) {
      signal.throwIfAborted()
      try {
        if ((!/^[A-Za-z]:[\\/]/.test(p) && process.platform === 'win32') || /^(?:\\\\|\/\/)/.test(p))
          throw Error('privacy')
        const a = await this.archive.import(p)
        this.grants.add(a.key)
        assets.push(a)
      } catch {
        failed.push(basename(p))
      }
    }
    return { assets, failed }
  }
  async handle(q: Query, drop?: string[]): Promise<Report> {
    const a = q.action,
      ko = q.lang === 'ko'
    if (a.kind === 'cancel') {
      this.tasks.get(q.job)?.abort()
      return {}
    }
    if (this.tasks.size >= 2 || this.tasks.has(q.job)) throw Error('busy')
    const controller = new AbortController()
    this.tasks.set(q.job, controller)
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(q.seconds * 1000)])
    try {
      if (a.kind === 'web' || a.kind === 'search') {
        if (this.local()) throw Error('privacy')
        const url = a.kind === 'web' ? webUrl(a.url).href : address(a.query)
        await this.confirm(
          ko,
          ko ? '외부 주소로 요청을 보낼까요?' : 'Send this external request?',
          (a.kind === 'search'
            ? a.query.provider +
              ' · ' +
              a.query.term +
              '\n' +
              (a.query.token
                ? ko
                  ? '키 사용 · 요금이 발생할 수 있습니다.\n'
                  : 'Uses key · fees may apply.\n'
                : '')
            : '') + url
        )
        if (this.local()) throw Error('privacy')
        if (a.kind === 'search') return { results: await searchWeb(a.query, signal) }
        const p = await collect(url, signal, undefined, a.official)
        const ext = /application\/pdf/i.test(p.type)
          ? 'pdf'
          : /text\/html|application\/xhtml/i.test(p.type)
            ? 'html'
            : /text\/plain/i.test(p.type)
              ? 'txt'
              : /text\/csv/i.test(p.type)
                ? 'csv'
                : /application\/json/i.test(p.type)
                  ? 'json'
                  : ''
        if (!ext) throw Error('unsupported')
        const asset = await this.archive.store(new URL(p.url).hostname + '.' + ext, ext, p.data)
        this.grants.add(asset.key)
        return { assets: [asset], final: p.url }
      }
      if (a.kind === 'pick') {
        if (drop) {
          if (!drop.length || drop.length > a.count) throw Error('size')
          await this.confirm(
            ko,
            ko ? '문서를 로컬 자료실에 복사할까요?' : 'Copy documents into the local library?',
            drop.join('\n')
          )
          return await this.files(drop, signal)
        }
        const r = await dialog.showOpenDialog(this.win, {
          properties: ['openFile', 'multiSelections'],
          filters: [{ name: 'Research', extensions: [...formats, 'htm', 'jpeg'] }]
        })
        if (r.filePaths.length > a.count) throw Error('size')
        return await this.files(r.filePaths, signal)
      }
      if (a.kind === 'ocr') return { ocr: await ocr(a.lang, a.image, signal) }
      if (a.kind === 'load') {
        if (!this.grants.has(a.asset.key)) {
          await this.confirm(
            ko,
            ko ? '이 자료를 현재 작업에 불러올까요?' : 'Load this cached source into this session?',
            a.asset.name + '\n' + a.asset.hash
          )
          this.grants.add(a.asset.key)
        }
        return { data: await this.archive.read(a.asset) }
      }
      if (a.kind === 'backup') {
        await this.confirm(
          ko,
          ko ? '선택한 원문을 별도 폴더로 복사할까요?' : 'Copy selected originals to a separate folder?',
          a.assets
            .map((v) => v.name)
            .join('\n')
            .slice(0, 2000)
        )
        const f = await dialog.showOpenDialog(this.win, { properties: ['openDirectory'] })
        if (f.canceled) return {}
        await this.archive.backup(f.filePaths[0], a.assets)
        return { count: a.assets.length }
      }
      const r = await dialog.showOpenDialog(this.win, {
        properties: ['openFile'],
        filters: [{ name: 'library.json', extensions: ['json'] }]
      })
      return r.canceled ? {} : { count: await this.archive.restore(r.filePaths[0]) }
    } catch (e) {
      if (signal.aborted) throw Error(controller.signal.aborted ? 'cancelled' : 'timeout')
      throw e
    } finally {
      this.tasks.delete(q.job)
    }
  }
}
