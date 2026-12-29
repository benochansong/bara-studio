import { app, dialog, shell, clipboard, type BrowserWindow } from 'electron'
import { stat, readdir } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { Readable } from 'node:stream'
import { join, dirname, extname } from 'node:path'
import { z } from 'zod'
import { type MediaAsset, mediaSchema } from '../../shared/project'
import { type MediaRequest, type MediaResponse, mediaProgressChannel } from '../../shared/media'
import { failure, formats, keyOf, mediaType, ProjectError, readIndex, writeIndex } from '../services/files'
import { copySource, discover, type Entry } from './folders'
import { localFile, inspectMedia, cacheKey, mime, subtitles } from './analysis'
import { Cache } from './cache'

const filters = (ko: boolean) => [
  {
    name: ko ? '지원하는 모든 미디어' : 'All Supported Media',
    extensions: Object.values(formats)
      .flat()
      .map((e) => e.slice(1))
  },
  ...Object.entries(formats).map(([type, ext], i) => ({
    name: ko ? ['이미지', '오디오', '비디오', '자막'][i] : type.toUpperCase(),
    extensions: ext.map((e) => e.slice(1))
  })),
  { name: ko ? '모든 파일' : 'All Files', extensions: ['*'] }
]
export class MediaSession {
  proxies?: import('../proxy/library').ProxyLibrary
  private proxyRef(id: string) {
    const current = this.granted.get(id)
    const asset = current ?? this.offline.find((a) => a.id === id)
    if (
      !asset ||
      (!current && !this.approved.has(keyOf(asset.absolutePath))) ||
      asset.extension === '.svg' ||
      !['image', 'video'].includes(asset.type)
    )
      return
    return { asset, offline: !current }
  }
  proxyRefs() {
    const refs = [...this.granted.values()].map((asset) => ({ asset, offline: false }))
    for (const asset of this.offline)
      if (!this.granted.has(asset.id) && this.approved.has(keyOf(asset.absolutePath)))
        refs.push({ asset, offline: true })
    return refs.filter((x) => ['video', 'image'].includes(x.asset.type) && x.asset.extension !== '.svg')
  }
  async original(id: string) {
    const value = await this.source(id)
    await this.proxies?.original(value.asset)
    return value
  }
  private approved = new Set<string>()
  private granted = new Map<string, MediaAsset>()
  private entries = new Map<string, Entry>()
  private known = new Set<string>()
  private replacement?: { old: MediaAsset; candidate: MediaAsset }
  private controller = new AbortController()
  private readonly root = app.getPath('userData')
  private readonly grantsFile = join(this.root, 'media-access.json')
  readonly cache = new Cache(this.root)
  private ready = this.init()
  private initialized = false
  private writes = Promise.resolve()
  private offline: MediaAsset[] = []
  private async init() {
    this.approved = new Set(await readIndex(this.grantsFile, z.array(z.string()), []))
    await this.cache.load()
    this.initialized = true
  }
  constructor(
    private win: BrowserWindow,
    private projectPath: () => string
  ) {}
  private persist() {
    const task = this.writes.then(() => writeIndex(this.grantsFile, [...this.approved]))
    this.writes = task.catch(console.error)
    return task
  }
  generation = 0
  copies = new Map<string, { path: string; revision: string }>()
  samples = new Map<string, { asset: string; path: string; revision: string }>()
  async recoveryGrants() {
    await this.ready
    return [...this.approved]
  }
  protectedFiles() {
    return [...this.approved, ...this.known, ...Array.from(this.granted.values(), (a) => a.absolutePath)]
  }
  async source(id: string) {
    const asset = this.get(id)
    if (asset.extension === '.svg') throw new ProjectError('invalid')
    const path = await this.safe(asset)
    return { asset, path, revision: cacheKey(asset) }
  }
  reset() {
    this.generation++
    this.samples.clear()
    this.copies.clear()
    this.controller.abort()
    this.controller = new AbortController()
    this.granted.clear()
    this.entries.clear()
    this.known.clear()
    this.offline = []
    this.replacement = undefined
  }
  // A portable project can reference files this profile has never imported.
  // Ask separately for Media and referenced speech takes. External paths still require a picker.
  private async requestBundledMedia(
    assets: MediaAsset[],
    offline: Set<string>,
    ko: boolean,
    speech?: ReadonlyMap<string, string>
  ) {
    const project = this.projectPath()
    if (!project) return
    const folder = join(dirname(project), speech ? 'Speech' : 'Media')
    const prefix = keyOf(folder) + '/'
    const candidates = assets.filter((a) => {
      const key = keyOf(a.absolutePath)
      return (
        !offline.has(a.id) &&
        !this.approved.has(key) &&
        key.startsWith(prefix) &&
        (!speech ||
          (a.type === 'audio' &&
            a.extension === '.wav' &&
            /^bara-[a-f0-9-]{36}-(raw|processed)\.wav$/.test(key.slice(prefix.length)) &&
            key.slice(prefix.length) === speech.get(a.id))) &&
        mediaType(a.absolutePath) === a.type &&
        extname(a.absolutePath).toLowerCase() === a.extension
      )
    })
    if (!candidates.length) return
    const paths = new Set(candidates.map((a) => keyOf(a.absolutePath)))
    const reply = await dialog.showMessageBox(this.win, {
      type: 'question',
      title: 'BARA STUDIO',
      message: speech
        ? ko
          ? '이 프로젝트에서 생성한 내레이션 WAV를 열까요?'
          : 'Open the narration WAV files included with this project?'
        : ko
          ? '이 프로젝트에 포함된 미디어를 열까요?'
          : 'Open the media included with this project?',
      detail: ko
        ? '아래 폴더에서 프로젝트가 참조하는 파일 ' +
          paths.size +
          '개의 읽기 권한을 이 PC에 저장합니다. 신뢰하는 프로젝트에만 허용하세요.\n\n' +
          folder
        : 'Remember read access on this PC for ' +
          paths.size +
          ' referenced file(s) in the folder below. Only allow access for a project you trust.\n\n' +
          folder,
      buttons: ko ? ['오프라인으로 열기', '허용하고 기억하기'] : ['Keep Offline', 'Allow and Remember'],
      defaultId: 0,
      cancelId: 0
    })
    if (reply.response !== 1) return
    for (const a of candidates) {
      try {
        const resolved = await this.safe(a)
        if (keyOf(resolved).startsWith(prefix)) this.approved.add(keyOf(resolved))
      } catch {
        offline.add(a.id)
      }
    }
    await this.persist().catch(console.error)
  }
  async activate(assets: MediaAsset[], missing: string[], ko = false, speech?: ReadonlyMap<string, string>) {
    this.reset()
    await this.ready
    const offline = new Set(missing)
    await this.requestBundledMedia(assets, offline, ko)
    if (speech?.size) await this.requestBundledMedia(assets, offline, ko, speech)
    for (const a of assets) {
      this.known.add(keyOf(a.absolutePath))
      if (a.copiedFrom) this.known.add(keyOf(a.copiedFrom))
      if (
        offline.has(a.id) ||
        !this.approved.has(keyOf(a.absolutePath)) ||
        mediaType(a.absolutePath) !== a.type
      ) {
        offline.add(a.id)
        this.offline.push(a)
        continue
      }
      this.granted.set(a.id, a)
    }
    return [...offline]
  }
  async scan(paths: string[]): Promise<MediaResponse> {
    this.controller.abort()
    this.controller = new AbortController()
    const { signal } = this.controller
    const entries = await discover(paths, signal, (n) => {
      if (!this.win.isDestroyed()) this.win.webContents.send(mediaProgressChannel, n)
    })
    if (signal.aborted) return { cancelled: true }
    this.entries = new Map(entries.map((e) => [e.token, e]))
    return {
      files: entries.map((e) => ({
        token: e.token,
        name: e.name,
        bytes: e.bytes,
        type: e.type,
        problem: e.problem,
        folders: e.folders
      }))
    }
  }
  // Only called from Main with a picker-approved or locally generated source.
  async grantAudio(a: MediaAsset, copy: boolean) {
    await this.ready
    const generation = this.generation
    const path = await this.safe(a)
    if (a.type !== 'audio' || mediaType(path) !== 'audio') throw new ProjectError('access')
    const existing = Array.from(this.granted.values()).find(
      (v) => keyOf(v.absolutePath) === keyOf(path) && v.bytes === a.bytes && v.modifiedAt === a.modifiedAt
    )
    if (!copy && existing) return existing
    const dest = copy ? await copySource(a, this.projectPath(), 'autoRename') : null
    const asset = dest
      ? { ...(await inspectMedia(dest)), copiedFrom: path }
      : { ...a, id: crypto.randomUUID() }
    if (generation !== this.generation) throw new ProjectError('access')
    this.authorize(asset)
    return asset
  }
  async grantStock(
    file: string,
    source: MediaAsset['source'],
    attribution: string,
    license: string,
    generation: number
  ) {
    await this.ready
    const original = await inspectMedia(file)
    if (!['video', 'image'].includes(original.type) || generation !== this.generation) throw Error('stale')
    const asset = mediaSchema.parse({
      ...original,
      source,
      attribution: attribution.slice(0, 2048),
      license: license.slice(0, 512),
      tags: ['Stock']
    })
    this.authorize(asset)
    await this.persist()
    return asset
  }
  async grantScene(path: string, generation: number) {
    const a = await inspectMedia(path)
    if (a.type !== 'video' || a.extension !== '.mp4' || this.generation !== generation) throw Error('stale')
    this.authorize(a)
    await this.persist()
    return a
  }
  async grantExchange(paths: string[], generation: number) {
    await this.ready
    const assets: MediaAsset[] = []
    for (const file of paths) {
      const a = await inspectMedia(file)
      if (a.type !== 'image' || a.extension !== '.png' || a.preview === 'unsupported')
        throw Error('badSource')
      assets.push(a)
    }
    if (generation !== this.generation) throw Error('stale')
    for (const a of assets) this.authorize(a)
    await this.persist()
    return assets
  }
  async grantImage(file: string, id: string, thumbnail: string, tags: string[], generation: number) {
    await this.ready
    const original = await inspectMedia(file)
    if (original.type !== 'image' || original.preview === 'unsupported' || generation !== this.generation)
      throw Error('access')
    const asset = mediaSchema.parse({
      ...original,
      id,
      tags,
      source: { type: 'aiGenerated', creator: 'BARA STUDIO', usage: 'Review rights before publication' }
    })
    await this.cache.update({ key: cacheKey(asset), image: thumbnail })
    if (generation !== this.generation) throw Error('stale')
    this.authorize(asset)
    await this.persist()
    return asset
  }
  async saveAudioGrants() {
    await this.persist()
  }
  private authorize(asset: MediaAsset) {
    this.approved.add(keyOf(asset.absolutePath))
    this.granted.set(asset.id, asset)
    this.known.add(keyOf(asset.absolutePath))
    if (asset.copiedFrom) this.known.add(keyOf(asset.copiedFrom))
  }
  private get(id: string) {
    const a = this.granted.get(id)
    if (!a) throw new ProjectError('access')
    return a
  }
  private async safe(a: MediaAsset) {
    const path = await localFile(a.absolutePath)
    const info = await stat(path)
    if (!info.isFile() || info.mtime.toISOString() !== a.modifiedAt || info.size !== a.bytes)
      throw new ProjectError('invalid')
    return path
  }
  async serve(req: Request) {
    try {
      const u = new URL(req.url),
        id = decodeURIComponent(u.pathname.slice(1))
      const sample = u.hostname === 'sample' ? this.samples.get(id) : undefined
      const editing = u.hostname === 'editing'
      const ref = editing ? this.proxyRef(id) : undefined
      const a = ref?.asset ?? this.get(sample?.asset ?? id)
      const thumb = u.hostname === 'thumb'
      if (
        (!thumb && !sample && !editing && u.hostname !== 'original' && u.hostname !== 'asset') ||
        !['GET', 'HEAD'].includes(req.method)
      )
        throw Error()
      const source = editing ? a.absolutePath : await this.safe(a)
      if (a.type === 'subtitle' || (a.preview === 'unsupported' && a.extension === '.svg')) throw Error()
      const alt = sample ?? (u.hostname === 'asset' ? this.copies.get(id) : undefined)
      if (sample && sample.revision !== cacheKey(a)) throw Error()
      const path = editing
        ? ref
          ? await this.proxies?.path(ref, u.searchParams.get('v') ?? '')
          : undefined
        : thumb
          ? await this.cache.find(cacheKey(a))
          : alt && alt.revision === cacheKey(a)
            ? alt.path
            : source
      if (
        !path ||
        mediaType(source) !== a.type ||
        (!thumb && a.extension === '.svg' && (await inspectMedia(source, a)).preview === 'unsupported')
      )
        throw Error()
      const { size } = await stat(path)
      const headers = new Headers({
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Type': thumb ? 'image/png' : mime[extname(path).toLowerCase()],
        'Accept-Ranges': 'bytes',
        'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'"
      })
      const range = req.headers.get('range')?.match(/^bytes=(\d*)-(\d*)$/)
      const start = range ? (range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))) : 0
      const end = range?.[1] && range[2] ? Math.min(size - 1, Number(range[2])) : size - 1
      if (start > end || start >= size) return new Response(null, { status: 416 })
      if (range) headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size)
      headers.set('Content-Length', String(end - start + 1))
      const stream =
        req.method === 'HEAD'
          ? null
          : (Readable.toWeb(createReadStream(path, { start, end, signal: req.signal })) as ReadableStream)
      return new Response(stream, { status: range ? 206 : 200, headers })
    } catch {
      return new Response(null, { status: 404 })
    }
  }
  async run(r: MediaRequest): Promise<MediaResponse> {
    try {
      if (!this.initialized) await this.ready
      const { signal } = this.controller
      switch (r.op) {
        case 'restore': {
          const assets = z.array(mediaSchema).max(50000).parse(r.assets)
          if (new Set(assets.map((a) => a.id)).size !== assets.length) throw new ProjectError('invalid')
          const next = new Map<string, MediaAsset>()
          const known = new Set<string>()
          let index = 0
          const worker = async () => {
            while (index < assets.length && !signal.aborted) {
              const a = assets[index++]
              const key = keyOf(a.absolutePath)
              known.add(key)
              if (a.copiedFrom) known.add(keyOf(a.copiedFrom))
              if (
                !this.approved.has(key) ||
                mediaType(a.absolutePath) !== a.type ||
                extname(a.absolutePath).toLowerCase() !== a.extension
              )
                continue
              try {
                await this.safe(a)
                next.set(a.id, a)
              } catch {
                /* Keep offline references. */
              }
            }
          }
          await Promise.all(Array.from({ length: Math.min(8, assets.length) }, worker))
          if (signal.aborted) return { cancelled: true }
          this.controller.abort()
          this.controller = new AbortController()
          this.granted = next
          this.known = known
          this.entries.clear()
          this.replacement = undefined
          this.offline = assets.filter((a) => !next.has(a.id))
          return { offline: this.offline.map((a) => a.id) }
        }
        case 'pick': {
          const result = await dialog.showOpenDialog(this.win, {
            properties: r.folder ? ['openDirectory'] : ['openFile', 'multiSelections'],
            filters: filters(r.lang === 'ko')
          })
          if (result.canceled || signal.aborted) return { cancelled: true }
          return await this.scan(result.filePaths)
        }
        case 'register': {
          const entry = this.entries.get(r.token)
          if (!entry || entry.problem || signal.aborted) throw new ProjectError('access')
          this.entries.delete(r.token)
          const path = await localFile(entry.path)
          if (r.skipDuplicates && this.known.has(keyOf(path))) {
            const existing = Array.from(this.granted.values()).find(
              (a) => keyOf(a.absolutePath) === keyOf(path)
            )
            const info = await stat(path)
            if (
              existing &&
              (existing.bytes !== info.size || existing.modifiedAt !== info.mtime.toISOString())
            )
              return { issue: 'changedSource', skipped: true }
            return { issue: 'already', skipped: true, existingId: existing?.id }
          }
          let asset = await inspectMedia(path)
          if (signal.aborted) return { cancelled: true }
          if (r.copy) {
            const file = await copySource(
              asset,
              this.projectPath(),
              z.enum(['skip', 'cancel', 'autoRename']).parse(r.collision)
            )
            if (!file)
              return r.collision === 'cancel' ? { cancelled: true } : { issue: 'collision', skipped: true }
            asset = { ...(await inspectMedia(file)), copiedFrom: path }
          }
          if (signal.aborted) return { cancelled: true }
          this.authorize(asset)
          return { asset }
        }
        case 'finish':
          this.entries.clear()
          await this.persist()
          return {}
        case 'cancel':
          this.controller.abort()
          this.controller = new AbortController()
          this.entries.clear()
          return {}
        case 'clone': {
          const old = this.get(r.id)
          this.authorize({ ...old, id: z.uuid().parse(r.newId), thumbnailKey: null })
          return {}
        }
        case 'release': {
          const ids = z.array(z.string()).parse(r.ids)
          for (const id of ids) this.granted.delete(id)
          this.known = new Set(
            [...this.granted.values()].flatMap((a) =>
              a.copiedFrom ? [keyOf(a.absolutePath), keyOf(a.copiedFrom)] : [keyOf(a.absolutePath)]
            )
          )
          return {}
        }
        case 'replacement': {
          const old = mediaSchema.parse(r.asset),
            ko = r.lang === 'ko'
          const result = await dialog.showOpenDialog(this.win, {
            properties: ['openFile'],
            filters: filters(ko)
          })
          if (result.canceled) return { cancelled: true }
          const candidate = await inspectMedia(result.filePaths[0])
          if (candidate.type !== old.type) throw new ProjectError('unsupported')
          if (signal.aborted) return { cancelled: true }
          if (this.replacement) this.granted.delete(this.replacement.candidate.id)
          this.replacement = { old, candidate }
          this.granted.set(candidate.id, candidate)
          return { asset: candidate }
        }
        case 'confirmReplacement': {
          if (!this.replacement || this.replacement.candidate.id !== r.id) throw new ProjectError('access')
          const { old, candidate } = this.replacement
          this.granted.delete(candidate.id)
          this.replacement = undefined
          const ko = r.lang === 'ko'
          const asset = await inspectMedia(candidate.absolutePath, old)
          asset.copiedFrom = null
          for (const k of ['width', 'height', 'duration'] as const)
            asset.metadata[k] = z.number().nonnegative().nullable().parse(r[k])
          const diffs = [old, asset].map((a) =>
            [
              a.originalName,
              a.type,
              a.bytes + ' B',
              a.metadata.width ? a.metadata.width + ' × ' + a.metadata.height : '—',
              a.metadata.duration === null ? '—' : a.metadata.duration.toFixed(2) + ' s'
            ].join(' · ')
          )
          const same = await this.proxies?.relink(old, asset.absolutePath)
          if (diffs[0] !== diffs[1] || same === false) {
            const reply = await dialog.showMessageBox(this.win, {
              type: 'warning',
              message: ko ? '다른 파일입니다. 다시 연결할까요?' : 'The files differ. Relink anyway?',
              detail:
                (same === false
                  ? ko
                    ? '원본 내용이 일치하지 않습니다. 기존 프록시를 다시 확인하세요.\n'
                    : 'Contents differ from the cached source. Recheck proxies.\n'
                  : '') + diffs.join('\n'),
              buttons: ko ? ['취소', '다시 연결'] : ['Cancel', 'Relink'],
              defaultId: 0,
              cancelId: 0
            })
            if (reply.response !== 1) return { cancelled: true }
          }
          if (signal.aborted) return { cancelled: true }
          this.authorize(asset)
          this.offline = this.offline.filter((a) => a.id !== old.id)
          await this.persist()
          const names = new Set(await readdir(dirname(asset.absolutePath)).catch(() => [] as string[]))
          return {
            asset,
            candidates: this.offline
              .filter((a) => a.id !== old.id && names.has(a.originalName))
              .map((a) => a.id)
          }
        }
        case 'check':
        case 'refresh': {
          const old = this.get(r.id)
          if (r.op === 'check') {
            const path = await localFile(old.absolutePath),
              info = await stat(path)
            if (
              info.size === old.bytes &&
              info.mtime.toISOString() === old.modifiedAt &&
              old.preview !== 'unknown' &&
              old.thumbnailKey === cacheKey(old)
            )
              return { asset: old, cached: !!(await this.cache.find(old.thumbnailKey)) }
          }
          const asset = await inspectMedia(old.absolutePath, old)
          if (signal.aborted) return { cancelled: true }
          this.granted.set(asset.id, asset)
          return { asset }
        }
        case 'thumbnail': {
          const a = this.get(r.id)
          await this.cache.update({ key: cacheKey(a), image: r.image })
          return {}
        }
        case 'cache':
          return { cache: this.cache.info }
        case 'clearCache':
          return { cache: await this.cache.update('clear') }
        case 'limit':
          return { cache: await this.cache.update(r.mb) }
        case 'reveal':
          shell.showItemInFolder(await localFile(this.get(r.id).absolutePath))
          return {}
        case 'copyPath':
          clipboard.writeText(this.get(r.id).absolutePath)
          return {}
        case 'subtitle': {
          const asset = this.get(r.id)
          if (asset.type !== 'subtitle') throw new ProjectError('unsupported')
          return {
            cues: (
              await subtitles(await this.safe(asset), z.enum(['auto', 'utf-8', 'euc-kr']).parse(r.encoding))
            ).cues
          }
        }
        default:
          throw new ProjectError('unsupported')
      }
    } catch (e) {
      const { issue } = failure(e)
      return { issue: issue === 'invalid' ? 'invalidMedia' : issue }
    }
  }
}
