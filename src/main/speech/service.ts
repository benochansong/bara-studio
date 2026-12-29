import { dialog, type BrowserWindow } from 'electron'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { query, runtime, type Payload, type Reply, type Progress } from '../../shared/speech/ipc'
import { workerResult } from '../../shared/speech/model'
import { Models, hardware } from './models'
import { worker } from './runtime'
import { extract, type Resolve } from './extract'

export class RecognitionService {
  private models: Models
  private pending = new Map<string, AbortController>()
  private tail = Promise.resolve()
  constructor(
    private win: BrowserWindow,
    private home: string,
    private state: string,
    private resolve: Resolve
  ) {
    this.models = new Models(home, join(state, 'Models'))
  }
  close() {
    for (const job of this.pending.values()) job.abort()
  }
  private path(id: string) {
    return join(this.state, 'cache', createHash('sha256').update(id).digest('hex'))
  }
  async handle(input: unknown, ff?: string, fp?: string): Promise<Reply> {
    const parsed = query.safeParse(input)
    if (!parsed.success) return { error: 'invalid' }
    const q = parsed.data
    try {
      if (q.op === 'cancel') {
        this.pending.get(q.token)?.abort()
        return {}
      }
      if (q.op === 'check') {
        const [models, hw, v] = await Promise.all([
          this.models.list(),
          hardware(),
          worker(this.home, { op: 'check' }, AbortSignal.timeout(60000)).catch((e: Error) => ({
            error: e.message,
            info: undefined
          }))
        ])
        return {
          models,
          hardware: hw,
          ...(v.error ? { error: String(v.error) } : { info: runtime.parse(v.info) })
        }
      }
      if (q.op === 'export') {
        const out = await dialog.showSaveDialog(this.win, {
          defaultPath: 'Transcript.' + q.format,
          filters: [{ name: q.format, extensions: [q.format] }]
        })
        if (out.canceled || !out.filePath) return {}
        if (!out.filePath.toLowerCase().endsWith('.' + q.format)) return { error: 'invalid' }
        await writeFile(out.filePath, q.text, 'utf8')
        return { saved: true }
      }
      if (q.op === 'cache') {
        if (q.remove && this.pending.size) return { error: 'busy' }
        const path = this.path(q.projectId)
        await mkdir(path, { recursive: true })
        const cache = []
        for (const file of await readdir(path)) {
          if (!/^[a-f0-9]{64}\.json$/.test(file)) continue
          const key = file.slice(0, -5),
            p = join(path, file),
            info = await stat(p)
          if (
            q.remove === 'all' ||
            q.remove === key ||
            (q.remove === 'old' && Date.now() - info.mtimeMs > 30 * 86400000)
          )
            await unlink(p)
          else cache.push({ key, bytes: info.size, mtime: info.mtimeMs })
        }
        return { cache }
      }
      if (this.pending.has(q.token) || this.pending.size >= 4) return { error: 'busy' }
      const controller = new AbortController(),
        signal = controller.signal
      this.pending.set(q.token, controller)
      const send = (p: Progress) => {
        if (!this.win.isDestroyed()) this.win.webContents.send('studio:asr-progress', { token: q.token, p })
      }
      const wait = this.tail
      let release!: () => void
      this.tail = new Promise((done) => {
        release = done
      })
      try {
        send({ stage: 'queued', done: 0, duration: 0, elapsed: 0 })
        await wait
        signal.throwIfAborted()
        if (q.op === 'run') {
          if (!ff || !fp) throw Error('engine')
          return await heavy.run(signal, () => {
            send({ stage: 'preparing', done: 0, duration: 0, elapsed: 0 })
            return this.transcribe(q.data, ff, fp, signal, send)
          })
        }
        send({ stage: 'preparing', done: 0, duration: 0, elapsed: 0 })
        const { info } = await this.models.lookup(q.model)
        if (q.op === 'register') {
          const result = await dialog.showOpenDialog(this.win, {
            properties: ['openDirectory'],
            title: q.ko
              ? '신뢰할 수 있는 다국어 CTranslate2 모델 선택'
              : 'Choose a trusted multilingual CTranslate2 model'
          })
          if (result.canceled) return {}
          await this.models.register(q.model, result.filePaths[0], signal)
        } else if (q.op === 'verify') await this.models.register(q.model, info.root, signal, true)
        else {
          const res = await dialog.showMessageBox(this.win, {
            type: 'question',
            message: q.ko ? '인터넷으로 모델을 다운로드할까요?' : 'Download this model over the internet?',
            detail:
              'https://huggingface.co/' +
              info.repo +
              '\n~' +
              info.mb +
              ' MB · MIT · ' +
              this.models.destination(q.model),
            buttons: q.ko ? ['취소', '다운로드'] : ['Cancel', 'Download'],
            defaultId: 0,
            cancelId: 0
          })
          if (res.response !== 1) return {}
          await this.models.download(q.model, signal, send)
        }
        return { models: await this.models.list() }
      } finally {
        release()
        this.pending.delete(q.token)
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'worker'
      return {
        error: msg.includes('ENOSPC')
          ? 'storage'
          : msg.includes('aborted')
            ? 'cancel'
            : /^[a-zA-Z]{1,32}$/.test(msg)
              ? msg
              : 'files'
      }
    }
  }
  private async transcribe(
    q: Payload,
    ff: string,
    fp: string,
    signal: AbortSignal,
    send: (p: Progress) => void
  ) {
    const start = Date.now()
    const { info, identity } = await this.models.lookup(q.options.model)
    if (!identity || !info.installed) throw Error('model')
    const cache = this.path(q.projectId)
    await mkdir(cache, { recursive: true })
    const dir = await mkdtemp(join(cache, 'run-'))
    try {
      const update = (done: number) =>
        send({
          stage: 'extracting',
          done,
          duration: q.source.to - q.source.from,
          elapsed: (Date.now() - start) / 1000
        })
      update(0)
      const input = await extract(q, this.resolve, dir, ff, fp, signal, update)
      const extraction = (Date.now() - start) / 1000
      const response = await worker(
        this.home,
        {
          op: 'run',
          input,
          cache,
          root: info.root,
          identity,
          options: q.options,
          mapping: [q.source, q.revision],
          force: q.force
        },
        signal,
        (p) => send({ ...p, elapsed: (Date.now() - start) / 1000 })
      )
      const result = workerResult.parse(response.result)
      result.metrics.extraction = extraction
      result.metrics.wall = (Date.now() - start) / 1000
      return { result }
    } finally {
      await rm(dir, { force: true, recursive: true, maxRetries: 3 })
      for (const f of await readdir(cache))
        if (/^[a-f0-9]{64}\.part$/.test(f)) await unlink(join(cache, f)).catch(() => {})
    }
  }
}

import { heavy } from '../engine/workload'
