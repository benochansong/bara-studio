import { app, dialog, type BrowserWindow } from 'electron'
import { join } from 'node:path'
import { platform, release, cpus, freemem } from 'node:os'
import { statfs, writeFile } from 'node:fs/promises'
import { GlobalFonts } from '@napi-rs/canvas'
import { videoEncoders, done } from '../../shared/engine'
import { query, type Snapshot, type Check, type Answer } from '../../shared/qa/model'
import type { Engine } from '../engine/service'
import type { AIService } from '../ai/service'
import { checkFile } from './checks'
const now = () => new Date().toISOString()
export class QA {
  private lifetime = new AbortController()
  private busy = false
  private media: Check = 'unknown'
  private render: Check = 'unknown'
  private last?: Snapshot['lastTest']
  constructor(
    private win: BrowserWindow,
    private engine: Engine,
    private ai: AIService
  ) {}
  close() {
    this.lifetime.abort()
  }
  private async snapshot(): Promise<Snapshot> {
    const e = this.engine,
      c = e.caps
    const disk = await statfs(app.getPath('temp')).catch(() => null)
    const info = (await app.getGPUInfo('basic').catch(() => null)) as {
      gpuDevice?: { deviceString?: string; vendorId?: number; deviceId?: number }[]
    } | null
    const gpu =
      info?.gpuDevice
        ?.map(
          (a) =>
            a.deviceString ||
            [a.vendorId, a.deviceId]
              .filter(Boolean)
              .map((n) => n!.toString(16))
              .join('-')
        )
        .filter(Boolean)
        .join(', ') || ''
    const j = e.queue.jobs
      .filter((j) => j.kind === 'render' && done(j.status) && j.finished)
      .sort((a, b) => b.finished! - a.finished!)[0]
    const state: Check =
      j?.status === 'completed' ? 'ready' : j?.status === 'failed' ? 'error' : j ? 'limited' : 'unknown'
    const engine: Check = (
      {
        ready: 'ready',
        partial: 'limited',
        checking: 'unknown',
        missing: 'setup',
        invalid: 'error',
        unsupported: 'unavailable',
        error: 'error'
      } as const
    )[c.status]
    return {
      at: now(),
      version: app.getVersion(),
      mode: app.isPackaged ? 'packaged' : process.env.ELECTRON_RENDERER_URL ? 'dev' : 'built',
      platform: platform() + ' ' + release() + ' ' + process.arch,
      cpu: cpus()[0]?.model ?? '',
      gpu,
      ram: Math.floor(freemem() / 1048576),
      free: disk ? Math.floor((disk.bavail * disk.bsize) / 1048576) : null,
      fonts: ['Malgun Gothic', '맑은 고딕', 'Arial', 'Noto Sans KR', 'Segoe UI'].filter((f) =>
        GlobalFonts.has(f)
      ),
      ff: c.ffmpeg?.version ?? '',
      probe: c.ffprobe?.version ?? '',
      engine,
      codecs: c.encoders.filter((x) => [...videoEncoders, 'aac'].includes(x)),
      hardware: { ...c.runtime },
      providers: this.ai.engine.registry
        .list()
        .filter((p) => p.kind === 'local')
        .map((p) => ({
          name: p.name,
          state: p.status,
          models: p.models
            .filter((m) => m.online)
            .map((m) => m.name)
            .slice(0, 50)
        })),
      media: this.media,
      audio: this.media === 'unknown' ? this.render : this.media,
      render: this.render,
      pipeline: state,
      lastTest: this.last,
      lastExport: j ? { at: new Date(j.finished!).toISOString(), state } : undefined
    }
  }
  async handle(input: unknown): Promise<Answer> {
    const q = query.safeParse(input)
    if (!q.success) return { error: 'invalid' }
    if (this.busy) return { error: 'busy' }
    this.busy = true
    const { op, ko } = q.data,
      e = this.engine
    try {
      await e.ready
      await e.initialDetection
      if (
        ['detect', 'hardware', 'render', 'import'].includes(op) &&
        (e.testing || e.checking || e.queue.running.size)
      )
        return { error: 'busy' }
      if (op === 'detect') {
        await e.detect()
        this.media = this.render = 'unknown'
      }
      if (op === 'hardware') {
        const reply = await e.request({ op: 'hardware' })
        if (reply.issue) return { error: 'failed' }
      }
      if (op === 'models' && (await this.ai.handle({ op: 'refresh' })).error) return { error: 'failed' }
      if (op === 'render' || op === 'import') {
        const state = await checkFile(e.caps, op === 'render', this.lifetime.signal).catch(
          () => 'error' as const
        )
        if (op === 'render') this.render = state
        else this.media = state
        this.last = { action: op, state, at: now() }
      }
      const snapshot = await this.snapshot()
      if (op !== 'save') return { snapshot }
      const d = await dialog.showOpenDialog(this.win, {
        title: ko ? '진단 보고서 저장 폴더' : 'Diagnostic report folder',
        properties: ['openDirectory', 'createDirectory']
      })
      if (d.canceled || !d.filePaths[0]) return { snapshot, saved: false }
      // Export only aggregate provider counts, never custom model names or paths.
      const safe = {
        ...snapshot,
        providers: snapshot.providers.map(({ state, models }) => ({ state, available: models.length }))
      }
      await writeFile(
        join(d.filePaths[0], 'BARA-diagnostics-' + Date.now() + '.json'),
        JSON.stringify(safe, null, 2),
        { flag: 'wx' }
      )
      return { snapshot, saved: true }
    } catch {
      return { error: 'failed' }
    } finally {
      this.busy = false
    }
  }
}
