import { installExample } from './examples'
import { fingerprint } from '../proxy/library'
import { projectCopy } from '../recovery/copy'
import type { Project } from '../../shared/project'
import { changes } from '../../shared/large/recovery'
import { checkpoint } from '../large/journal'
import { collect } from '../large/archive'
import { app, dialog, shell, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import { z } from 'zod'
import { extension, type FileRequest, type FileResult } from '../../shared/files'
import { MediaSession } from '../media/session'
import { projectSchema } from '../../shared/project'
import {
  exists,
  failure,
  keyOf,
  ProjectError,
  readIndex,
  readProject,
  safeDirectory,
  withExtension,
  writeIndex
} from './files'
import { History, ProjectFiles, record } from './history'

const filters = [{ name: 'BARA STUDIO', extensions: ['barastudio'] }]
const locationOptions = z.object({
  location: z.string(),
  folder: z.boolean(),
  subfolders: z.boolean(),
  remember: z.boolean()
})
export class Projects {
  readonly history = new History(app.getPath('userData'))
  readonly files = new ProjectFiles(this.history)
  readonly preferences = join(this.history.root, 'location.json')
  location = join(app.getPath('documents'), 'BARA STUDIO')
  private locations = new Set<string>()
  private path = ''
  private digest = ''
  async changed() {
    return !!this.path && (!this.digest || (await fingerprint(this.path).catch(() => '')) !== this.digest)
  }
  async adopt(p: Project, missing: string[], ko: boolean) {
    const ids = await this.media.activate(p.mediaAssets, missing, ko)
    this.path = ''
    this.digest = ''
    return ids
  }
  get currentPath() {
    return this.path
  }
  private queue = Promise.resolve()
  private ready = this.initialize()
  readonly media: MediaSession
  constructor(private win: BrowserWindow) {
    this.media = new MediaSession(win, () => this.path)
  }
  private async initialize() {
    await this.history.load()
    this.location = await readIndex(this.preferences, z.string().min(1), this.location)
    this.locations.add(this.location)
  }
  private async picker() {
    const result = await dialog.showOpenDialog(this.win, { properties: ['openFile'], filters })
    return result.filePaths[0]
  }
  private async remember(result: FileResult, remove?: string, preview?: string, lastOffline?: number) {
    if (result.path && result.project) {
      this.path = result.path
      this.digest = await fingerprint(this.path).catch(() => '')
      try {
        await this.history.update(
          record(
            this.history.recent.filter((r) => r.path !== remove),
            result.path,
            result.project,
            preview,
            lastOffline ?? result.offline?.length
          )
        )
      } catch (e) {
        console.error('Recent project', e)
        result.detail = String(e)
      }
    }
    return result
  }
  async run(request: FileRequest | { op: 'drop'; path: string }, ko = false): Promise<FileResult> {
    const result = this.queue
      .then(async () => {
        await this.ready
        const result = await this.execute(request)
        if (result.project && request.op !== 'save' && request.op !== 'saveAs') {
          const speech = new Map<string, string>()
          for (const seq of result.project.sequences)
            for (const row of seq.narration?.segments ?? [])
              for (const take of row.takes) {
                speech.set(take.asset, 'bara-' + take.id.toLowerCase() + '-processed.wav')
                speech.set(take.raw, 'bara-' + take.id.toLowerCase() + '-raw.wav')
              }
          result.offline = await this.media.activate(
            result.project.mediaAssets,
            result.offline ?? [],
            ko,
            speech
          )
          if (
            result.path &&
            this.history.recent.find((r) => r.path === result.path)?.lastOffline !== result.offline.length
          ) {
            const latest = this.history.recent.map((r) =>
              r.path === result.path ? { ...r, lastOffline: result.offline!.length } : r
            )
            await this.history.update(latest).catch((e) => console.error('Recent media state', e))
          }
        }
        return result
      })
      .catch(failure)
    this.queue = result.then(() => {})
    return result
  }
  private async execute(r: FileRequest | { op: 'drop'; path: string }): Promise<FileResult> {
    const history = this.history
    const cancel = { cancelled: true }
    switch (r.op) {
      case 'init':
        return { location: this.location }
      case 'browse': {
        const result = await dialog.showOpenDialog(this.win, {
          properties: ['openDirectory', 'createDirectory']
        })
        if (result.canceled) return cancel
        const location = result.filePaths[0]
        this.locations.add(location)
        return { location }
      }
      case 'example': {
        const id = z.enum(['Welcome', 'News', 'Cinematic', 'Education', 'Studio3D', 'Shorts']).parse(r.id)
        const result = await dialog.showOpenDialog(this.win, {
          properties: ['openDirectory', 'createDirectory']
        })
        if (result.canceled || !result.filePaths[0]) return cancel
        const source = join(
          app.isPackaged ? process.resourcesPath : join(app.getAppPath(), 'resources'),
          'examples'
        )
        return this.remember(
          await installExample(source, id, result.filePaths[0], this.files),
          undefined,
          undefined,
          0
        )
      }
      case 'create': {
        const opts = locationOptions.parse(r.options),
          p = projectSchema.parse(r.project)
        if (!this.locations.has(opts.location)) throw new ProjectError('access')
        const dir = opts.folder ? join(opts.location, p.name) : opts.location
        const path = join(dir, p.name + extension)
        const replace = await exists(path)
        if (replace) {
          const ko = r.lang === 'ko'
          const reply = await dialog.showMessageBox(this.win, {
            type: 'warning',
            title: 'BARA STUDIO',
            message: ko ? '기존 프로젝트를 덮어쓸까요?' : 'Replace the existing project?',
            detail: path,
            buttons: ko ? ['취소', '덮어쓰기'] : ['Cancel', 'Replace'],
            defaultId: 0,
            cancelId: 0
          })
          if (!reply.response) return cancel
        }
        await safeDirectory(dir)
        if (opts.subfolders)
          for (const sub of [
            'Media',
            'Media/Videos',
            'Media/Images',
            'Media/Audio',
            'Media/Music',
            'Media/SFX',
            'Scripts',
            'Subtitles',
            'Exports',
            'Backups',
            'Cache'
          ])
            await safeDirectory(join(dir, sub))
        const project = await this.files.save(path, p, replace)
        if (opts.remember) {
          this.location = opts.location
          await writeIndex(this.preferences, this.location).catch(console.error)
        }
        return this.remember({ path, project })
      }
      case 'copy': {
        const p = projectSchema.parse(r.project)
        const sel = await dialog.showSaveDialog(this.win, {
          filters,
          defaultPath: join(this.location, p.name + ' - Copy' + extension)
        })
        if (sel.canceled || !sel.filePath) return cancel
        const path = withExtension(sel.filePath)
        if (await exists(path)) throw new ProjectError('saveFailed')
        await this.files.save(path, await projectCopy(p), false)
        return { path }
      }
      case 'archive': {
        const p = projectSchema.parse(r.project)
        const choice = await dialog.showOpenDialog(this.win, { properties: ['openDirectory'] })
        if (choice.canceled || !choice.filePaths[0]) return { cancelled: true }
        const generation = this.media.generation
        const path = await collect(choice.filePaths[0], p, (id) => {
          if (generation !== this.media.generation) throw new ProjectError('access')
          return this.media.original(id)
        })
        return { path }
      }
      case 'save':
      case 'saveAs': {
        const project = projectSchema.parse(r.project)
        let path = this.path
        if (r.op === 'saveAs' || !path) {
          const selected = await dialog.showSaveDialog(this.win, {
            filters,
            defaultPath: path || join(this.location, project.name + extension)
          })
          if (!selected.filePath || selected.canceled) return cancel
          path = withExtension(selected.filePath)
          if (path !== selected.filePath && (await exists(path))) throw new ProjectError('saveFailed')
        }
        const delta = r.changes === undefined ? null : changes.parse(r.changes)
        const same = !!this.path && keyOf(path) === keyOf(this.path)
        if (same && (!this.digest || (await this.changed()))) throw new ProjectError('saveFailed')
        const saved = await this.files.save(path, project, true, same ? this.digest : undefined)
        if (delta)
          try {
            await checkpoint(this.history.root, path, saved.id, saved.updatedAt, delta)
          } catch (error) {
            console.warn('Checkpoint metadata', error)
          }
        const preview =
          typeof r.preview === 'string' &&
          r.preview.length < 65536 &&
          /^data:image\/jpeg;base64,[0-9a-zA-Z+/]+={0,2}$/.test(r.preview)
            ? r.preview
            : undefined
        return this.remember(
          { path, project: saved },
          undefined,
          preview,
          typeof r.lastOffline === 'number' &&
            Number.isSafeInteger(r.lastOffline) &&
            r.lastOffline >= 0 &&
            r.lastOffline <= project.mediaAssets.length
            ? r.lastOffline
            : undefined
        )
      }
      case 'open':
      case 'drop':
      case 'openRecent':
      case 'locate': {
        if ((r.op === 'openRecent' || r.op === 'locate') && !history.recent.some((x) => x.path === r.path))
          throw new ProjectError('access')
        const path = r.op === 'open' || r.op === 'locate' ? await this.picker() : 'path' in r ? r.path : ''
        if (!path) return cancel
        return this.remember({ path, ...(await readProject(path)) }, r.op === 'locate' ? r.path : undefined)
      }
      case 'close':
        this.path = ''
        this.media.reset()
        return {}
      case 'pin':
      case 'show':
      case 'remove': {
        const item = history.recent.find((x) => x.path === r.path)
        if (!item) throw new ProjectError('missing')
        if (r.op === 'show') {
          shell.showItemInFolder(item.path)
          return {}
        }
        await history.update(
          r.op === 'remove'
            ? history.recent.filter((x) => x !== item)
            : history.recent.map((x) => (x === item ? { ...x, pinned: !x.pinned } : x))
        )
        return { recent: await history.status() }
      }
      case 'clear':
        await history.update([])
        return { recent: [] }
      case 'recent':
        return { recent: await history.status() }
      case 'backups': {
        const file = r.path ?? this.path
        if (!file) return { backups: [] }
        if (file !== this.path && !history.recent.some((r) => keyOf(r.path) === keyOf(file)))
          throw new ProjectError('access')
        return { backups: history.list(file) }
      }
      case 'backup': {
        const result = await history.recover(z.uuid().parse(r.id))
        this.path = ''
        return result
      }
      default:
        throw new ProjectError('unsupported')
    }
  }
}
