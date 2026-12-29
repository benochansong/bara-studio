import { ProxyLibrary } from '../proxy/library'
import { proxyOperation, proxyWork } from '../proxy/operations'
import { smartRequest } from '../../shared/proxy/model'
import { HardwareMonitor } from '../performance/monitor'
import { app, dialog, shell, type BrowserWindow } from 'electron'
import { exportIPC, snapshotForRender } from '../../shared/render'
import { prepare, render, report, reportText, type RenderTask } from '../render/engine'
import { join, basename, dirname } from 'node:path'
import { appendFile, mkdir, writeFile, realpath, stat, rename, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { engineChannel } from '../../shared/bridge'
import {
  engineRequest,
  done,
  prefs,
  idle,
  type Job,
  type EngineReply,
  type EngineState,
  type Capabilities
} from '../../shared/engine'
import { readIndex, writeIndex } from '../services/files'
import type { MediaSession } from '../media/session'
import { inspectTool, engineRoot, testHardware } from './binary'
import { discover } from './discover'
import { Fault } from './runner'
import { framesToPng } from './stills'
import { cacheUsage, reclaim, fresh } from './output'
import { processFile, cached, type Context } from './process'
import { Queue } from './queue'
const tool = z.object({ path: z.string(), hash: z.string() }).optional()
const settings = z.object({
  prefs,
  folder: z.string(),
  recentFolders: z.array(z.string()).max(7).optional(),
  temp: z.string(),
  tools: z.object({ ffmpeg: tool, ffprobe: tool })
})
type Ticket = { generation: number; folder: string; ko: boolean }
export class Engine {
  proxies?: ProxyLibrary
  monitor = new HardwareMonitor()
  root = join(app.getPath('userData'), 'Engine')
  file = join(this.root, 'settings.json')
  journal = join(this.root, 'jobs')
  log = join(this.root, 'processing.log')
  defaults = { prefs: prefs.parse({}), folder: '', temp: join(this.root, 'Temp'), tools: {} }
  config: z.infer<typeof settings> = this.defaults
  caps: Capabilities = { ...idle }
  cache: Record<string, number> = {}
  tickets = new Map<string, Ticket>()
  answers = new Map<string, (ok: boolean) => void>()
  private frames?: { id: string; stop: AbortController }
  controller = new AbortController()
  testing = false
  checking = false
  timer?: NodeJS.Timeout
  queue = new Queue(
    this.config.prefs,
    (j, s, u) => this.work(j, s, u),
    () => this.send()
  )
  renders = new Map<string, RenderTask>()
  validation?: AbortController
  ready: Promise<void>
  initialDetection = Promise.resolve()
  constructor(
    readonly win: BrowserWindow,
    readonly media: MediaSession,
    readonly currentPath: () => string
  ) {
    this.ready = this.init().catch(() => {
      this.caps = { ...idle, status: 'error' }
      this.send()
    })
  }
  async init() {
    this.config = await readIndex(this.file, settings, this.defaults)
    this.queue.prefs = this.config.prefs
    await mkdir(this.root, { recursive: true })
    try {
      const proxies = new ProxyLibrary(this.root, () => this.media.protectedFiles())
      await proxies.init()
      this.media.proxies = this.proxies = proxies
    } catch {
      /* A damaged cache must not prevent opening a project. */
    }
    await reclaim(this.journal)
    await this.usage()
    this.initialDetection = this.detect()
  }
  async detect() {
    if (this.checking || this.testing || this.queue.running.size) return
    this.checking = true
    this.caps = { ...idle, status: 'checking' }
    this.send()
    try {
      this.caps =
        !app.isPackaged && process.argv.includes('--disable-bara-engine')
          ? { ...idle, status: 'missing' }
          : await discover(
              engineRoot(app.isPackaged ? process.resourcesPath : app.getAppPath(), app.isPackaged),
              this.config.tools
            )
    } catch {
      this.caps = { ...idle, status: 'error' }
    } finally {
      this.checking = false
      this.send()
    }
  }
  async usage(clear = false) {
    if (clear && (this.queue.running.size || this.testing)) throw new Fault('busy')
    const keep = new Set([...this.media.copies.values(), ...this.media.samples.values()].map((a) => a.path))
    for (const k of ['proxy', 'preview', 'filmstrip', 'probe'])
      this.cache[k] = await cacheUsage(join(this.root, k), clear, keep)
  }
  state(): EngineState {
    return {
      system: {
        cores: availableParallelism(),
        memory: Math.round(totalmem() / 1048576),
        free: Math.round(freemem() / 1048576)
      },
      caps: this.caps,
      prefs: this.config.prefs,
      folder: this.config.folder,
      recentFolders: this.config.recentFolders,
      temp: this.config.temp,
      paused: this.queue.paused,
      cache: this.cache,
      jobs: this.queue.jobs.map((j) =>
        j.kind === 'filmstrip' ? { ...j, probe: undefined, result: undefined } : j
      )
    }
  }
  send() {
    if (this.timer) return
    this.timer = setTimeout(() => {
      this.timer = undefined
      if (!this.win.isDestroyed() && !this.win.webContents.isDestroyed())
        this.win.webContents.send(engineChannel, this.state())
    }, 110)
  }
  async preview(j: Job, path: string, signal: AbortSignal) {
    const id = randomUUID()
    this.media.samples.set(id, { asset: j.asset, path, revision: j.revision })
    try {
      const ok = await new Promise<boolean>((resolve) => {
        const finish = (ok: boolean) => {
          clearTimeout(t)
          this.answers.delete(id)
          signal.removeEventListener('abort', abort)
          resolve(ok)
        }
        const abort = () => finish(false),
          t = setTimeout(abort, 13000)
        this.answers.set(id, finish)
        signal.addEventListener('abort', abort, { once: true })
        if (this.win.isDestroyed() || signal.aborted) abort()
        else this.win.webContents.send(engineChannel + ':decode', id)
      })
      if (!ok) throw new Fault('previewFailed')
    } finally {
      this.media.samples.delete(id)
    }
  }
  async confirm(path: string, ko: boolean) {
    return (
      (
        await dialog.showMessageBox(this.win, {
          type: 'warning',
          buttons: ko ? ['취소', '기존 파일 교체'] : ['Cancel', 'Replace existing file'],
          message: ko ? '검증이 끝나면 이 파일을 교체할까요?' : 'Replace this file after validation?',
          detail: path,
          defaultId: 0,
          cancelId: 0
        })
      ).response === 1
    )
  }
  async writeLog(j: Job) {
    if (((await stat(this.log).catch(() => null))?.size ?? 0) > 1024 * 1024) {
      await unlink(this.log + '.old').catch(() => {})
      await rename(this.log, this.log + '.old').catch(() => {})
    }
    await appendFile(
      this.log,
      JSON.stringify({
        id: j.id,
        kind: j.kind,
        created: j.created,
        encoder: j.encoder,
        warnings: j.warnings,
        error: j.error,
        detail: j.detail?.slice(-1024)
      }) + '\n'
    )
  }
  async work(j: Job, signal: AbortSignal, update: (data: Partial<Job>) => void) {
    const ticket = this.tickets.get(j.id)
    if (!ticket) throw new Fault('expired')
    const check = async () => {
      if (ticket.generation !== this.media.generation) throw new Fault('expired')
      const src = await this.media.source(j.asset)
      if (src.revision !== j.revision) throw new Fault('expired')
      return src.path
    }
    const ctx: Context = {
      prefs: this.config.prefs,
      caps: this.caps,
      folder: ticket.folder,
      root: this.root,
      journal: this.journal,
      check: this.config.prefs.decodeCheck,
      protect: this.media.protectedFiles(),
      confirm: (p) => this.confirm(p, ticket.ko),
      beforeCommit: async () => {
        await check()
      },
      preview: (p) => this.preview(j, p, signal)
    }
    try {
      if (j.kind === 'render') {
        const task = this.renders.get(j.id)
        if (!task) throw new Fault('expired')
        try {
          await heavy.run(signal, () => render(task, ctx, j, signal, update))
          if (j.output && task.input.openFolder) shell.showItemInFolder(j.output)
        } finally {
          setTimeout(() => {
            j.report = report(task, j, ctx)
            this.send()
          }, 0)
        }
        return
      }
      if (j.proxyProfile) return await proxyWork(this, j, ctx, signal, update)
      await processFile(await check(), j, ctx, signal, update)
      if (j.kind === 'filmstrip' && j.output)
        this.media.samples.set(j.id, { asset: j.asset, revision: j.revision, path: j.output })
    } finally {
      setTimeout(() => {
        void this.writeLog(j).catch(() => {})
        if (cached(j.kind))
          void this.usage()
            .then(() => this.send())
            .catch(() => {})
      }, 10)
    }
  }
  async request(input: unknown, productionFolder?: string): Promise<EngineReply> {
    try {
      await this.ready
      const command = typeof input === 'object' && input && 'op' in input ? input.op : ''
      if (['export', 'preflight', 'duplicate', 'reportJSON', 'reportText'].includes(String(command))) {
        const r = exportIPC.parse(input)
        if (r.op === 'export' || r.op === 'preflight') {
          const frozen = snapshotForRender(r.input)
          const current = this.currentPath(),
            generation = this.media.generation
          const folder =
            productionFolder ??
            (r.projectFolder && current ? join(dirname(current), 'Exports') : this.config.folder)
          const controller = new AbortController()
          if (r.op === 'preflight') {
            this.validation?.abort()
            this.validation = controller
          }
          const ctx: Context = {
            prefs: this.config.prefs,
            caps: this.caps,
            folder,
            root: this.root,
            journal: this.journal,
            check: true,
            protect: this.media.protectedFiles(),
            confirm: async () => false,
            beforeCommit: async () => {}
          }
          const { check, task } = await prepare(
            frozen,
            (id) => this.media.original(id),
            ctx,
            controller.signal
          )
          if (generation !== this.media.generation || controller.signal.aborted) throw new Fault('expired')
          if (r.op === 'preflight' || check.errors.length) return { check }
          return this.enqueueRender(task, r.session, r.start, r.ko, generation)
        }
        const job = this.queue.find(r.id),
          task = this.renders.get(job.id),
          ticket = this.tickets.get(job.id)
        if (!task || !ticket) throw new Fault('expired')
        if (r.op === 'duplicate')
          return this.enqueueRender(task, job.session, false, ticket.ko, ticket.generation)
        if (!job.report) throw new Fault('busy')
        const ext = r.op === 'reportJSON' ? '.json' : '.txt'
        const pick = await dialog.showSaveDialog(this.win, { defaultPath: 'Render_Report' + ext })
        if (pick.filePath?.endsWith(ext))
          await writeFile(
            pick.filePath,
            ext === '.json' ? JSON.stringify(job.report, null, 2) : reportText(job.report),
            { flag: 'wx' }
          )
        return {}
      }
      if (typeof command === 'string' && command.startsWith('proxy'))
        return await proxyOperation(this, smartRequest.parse(input))
      const r = engineRequest.parse(input)
      const ko = 'ko' in r && r.ko === true
      switch (r.op) {
        case 'state':
          return { state: this.state() }
        case 'detect':
          await this.detect()
          break
        case 'monitorGpu':
        case 'monitor':
        case 'refreshHardware':
          return {
            sample: await this.monitor.sample(
              this.config.temp,
              r.op === 'refreshHardware',
              r.op === 'monitorGpu'
            )
          }
        case 'savePerformance':
          return { saved: await this.monitor.save(this.win, this.state()) }
        case 'hardware': {
          if (this.testing || this.checking || this.queue.running.size) throw new Fault('busy')
          this.testing = true
          const signal = this.controller.signal
          this.caps.runtime = { test: 'running' }
          this.send()
          void mkdir(this.config.temp, { recursive: true })
            .then(() => testHardware(this.caps, this.config.temp, this.journal, signal, () => this.send()))
            .catch(() => {
              this.caps.runtime.test = 'failed'
            })
            .finally(() => {
              this.testing = false
              if (this.caps.runtime.test === 'running') delete this.caps.runtime.test
              this.send()
            })
          break
        }
        case 'config':
          this.config = { ...this.config, prefs: r.value }
          break
        case 'reset':
          this.config = this.defaults
          break
        case 'recentFolder': {
          const folder = this.config.recentFolders?.[r.index]
          if (!folder || (await realpath(folder)) !== folder || !(await stat(folder)).isDirectory())
            throw new Fault('access')
          this.config = { ...this.config, folder }
          break
        }
        case 'folder':
        case 'temp': {
          const { filePaths, canceled } = await dialog.showOpenDialog(this.win, {
            properties: ['openDirectory', 'createDirectory']
          })
          if (canceled) return {}
          const path = await realpath(filePaths[0])
          if (path.startsWith('\\\\')) throw new Fault('access')
          this.config = { ...this.config, [r.op]: path }
          if (r.op === 'folder')
            this.config.recentFolders = Array.from(
              new Set([path, ...(this.config.recentFolders ?? [])])
            ).slice(0, 7)
          break
        }
        case 'binary': {
          if (this.testing || this.checking || this.queue.running.size) throw new Fault('busy')
          const pick = await dialog.showOpenDialog(this.win, {
            properties: ['openFile'],
            filters: [{ name: r.tool, extensions: ['exe'] }]
          })
          if (pick.canceled) return {}
          const path = pick.filePaths[0],
            hash = await inspectTool(path, r.tool)
          if (
            (
              await dialog.showMessageBox(this.win, {
                type: 'warning',
                message: ko
                  ? '동봉본이 없을 때 이 프로그램 실행을 허용할까요? 신뢰하는 배포본인지 확인하세요.'
                  : 'Trust this executable when the verified bundle is absent? Check its source first.',
                detail: path + '\nSHA-256 ' + hash,
                buttons: ko ? ['취소', '허용'] : ['Cancel', 'Trust'],
                cancelId: 0,
                defaultId: 0
              })
            ).response !== 1
          )
            return {}
          this.config = { ...this.config, tools: { ...this.config.tools, [r.tool]: { path, hash } } }
          break
        }
        case 'add': {
          if (!this.caps.ffprobe || this.testing || this.checking)
            throw new Fault(this.caps.status === 'missing' ? 'missing' : 'busy')
          const generation = this.media.generation
          const { asset, revision } = await this.media.source(r.asset)
          if (generation !== this.media.generation) throw new Fault('expired')
          if (this.queue.jobs.length >= 300) this.prune()
          if (this.queue.jobs.length >= 300) throw new Fault('busy')
          const j = this.queue.enqueue({ ...r, start: false }, asset.originalName, revision)
          this.tickets.set(j.id, { generation, folder: this.config.folder, ko })
          if (r.start) {
            j.status = 'queued'
            this.queue.pump()
          }
          return { id: j.id, state: this.state() }
        }
        case 'resume':
          this.queue.resume()
          break
        case 'pause':
          this.queue.paused = true
          break
        case 'stop':
          this.queue.stop()
          break
        case 'cancel':
          this.queue.cancel(this.queue.find(r.id))
          break
        case 'retry':
          this.queue.retry(r.id)
          break
        case 'raise':
          this.queue.move(r.id)
          break
        case 'drop': {
          const j = this.queue.find(r.id)
          this.queue.cancel(j)
          if (done(j.status)) this.remove(j)
          break
        }
        case 'clean':
          await this.usage(true)
          break
        case 'clear':
          this.prune()
          break
        case 'logs':
          shell.showItemInFolder(this.log)
          break
        case 'original':
          this.media.copies.delete(r.id)
          for (const j of this.queue.jobs) if (j.asset === r.id) j.active = false
          break
        case 'stopFrames60':
          if (this.frames?.id === r.id) this.frames.stop.abort()
          return {}
        case 'json':
        case 'import':
        case 'use':
        case 'frames60':
        case 'reveal':
        case 'play': {
          const j = this.queue.find(r.id)
          if (j.status !== 'completed') throw new Fault('expired')
          if (r.op === 'json') {
            if (!j.probe) throw new Fault('probeFailed')
            const save = await dialog.showSaveDialog(this.win, {
              defaultPath: basename(j.name) + '.json',
              filters: [{ name: 'JSON', extensions: ['json'] }]
            })
            if (save.filePath?.endsWith('.json'))
              await writeFile(save.filePath, JSON.stringify(j.probe, null, 2), { flag: 'wx' })
            break
          }
          if (!j.output) throw new Fault('expired')
          await fresh(j.output)
          if (r.op === 'frames60') {
            const exe = this.caps.ffmpeg?.path
            if (
              !exe ||
              j.kind !== 'render' ||
              !j.frames ||
              !['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(j.settings.format)
            )
              throw new Fault('invalid')
            if (this.frames) throw new Fault('busy')
            const stop = new AbortController()
            this.frames = { id: j.id, stop }
            try {
              const dest = await dialog.showOpenDialog(this.win, {
                properties: ['openDirectory', 'createDirectory']
              })
              if (dest.canceled || !dest.filePaths[0]) return {}
              const output = await framesToPng(
                exe,
                j.output,
                dest.filePaths[0],
                j.frames,
                j.settings.width,
                j.settings.height,
                AbortSignal.any([stop.signal, this.controller.signal])
              )
              shell.showItemInFolder(output)
              return { saved: true }
            } finally {
              this.frames = undefined
            }
          }
          if (r.op === 'reveal') {
            shell.showItemInFolder(j.output)
            break
          }
          if (r.op === 'play') {
            if (await shell.openPath(j.output)) throw new Fault('access')
            break
          }
          if (
            this.tickets.get(j.id)?.generation !== this.media.generation ||
            (j.kind !== 'render' && (await this.media.source(j.asset)).revision !== j.revision)
          )
            throw new Fault('expired')
          if (r.op === 'import') {
            if (cached(j.kind)) throw new Fault('access')
            return { files: await this.media.scan([j.output]) }
          }
          if (j.proxyProfile || !['preview', 'proxy'].includes(j.kind)) throw new Fault('access')
          this.media.copies.set(j.asset, { path: j.output, revision: j.revision })
          for (const other of this.queue.jobs) if (other.asset === j.asset) other.active = j === other
          break
        }
      }
      if (['config', 'reset', 'folder', 'recentFolder', 'temp', 'binary'].includes(r.op)) {
        await writeIndex(this.file, this.config)
        this.queue.prefs = this.config.prefs
        this.queue.pump()
        if (r.op === 'binary' || r.op === 'reset') await this.detect()
      }
      this.send()
      return { state: this.state() }
    } catch (e) {
      return {
        issue: e instanceof Fault ? e.message : e instanceof z.ZodError ? 'invalid' : 'access',
        detail: e instanceof Fault ? e.detail : String(e).slice(-320)
      }
    }
  }
  enqueueRender(
    task: RenderTask,
    session: string,
    now: boolean,
    ko: boolean,
    generation: number
  ): EngineReply {
    if (this.renders.size >= 50 || this.testing) throw new Fault('busy')
    const { input, plan } = task
    const j = this.queue.enqueue(
      {
        op: 'add',
        kind: 'conversion',
        settings: input.output,
        project: input.project.id,
        asset: input.project.id,
        session,
        start: false,
        ko
      },
      input.output.name + '.' + input.output.format,
      String(input.revision),
      true
    )
    j.projectName = input.project.name
    j.duration = plan.duration
    j.frames = plan.frames
    this.renders.set(j.id, task)
    this.tickets.set(j.id, { generation, ko, folder: task.folder })
    if (now) {
      j.status = 'queued'
      this.queue.pump()
    }
    return { id: j.id, state: this.state() }
  }
  remove(j: Job) {
    this.renders.delete(j.id)
    if (j.active) return
    this.media.samples.delete(j.id)
    this.tickets.delete(j.id)
    this.queue.jobs = this.queue.jobs.filter((a) => a !== j)
  }
  prune() {
    for (const j of this.queue.jobs) if (done(j.status) && !j.active && j.kind !== 'filmstrip') this.remove(j)
  }
  shutdown() {
    this.validation?.abort()
    this.controller.abort()
    return this.queue.shutdown()
  }
}

import { availableParallelism, totalmem, freemem } from 'node:os'
import { heavy } from '../engine/workload'
