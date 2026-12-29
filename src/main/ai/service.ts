import { writeFile } from 'node:fs/promises'
import { deliver } from '../production/service'
import { Stock } from '../stock/service'
import { Images } from '../imageGen/service'
import { files } from '../storyboard/files'
import type { MediaSession } from '../media/session'
import { Research } from '../research/service'
import { Archive } from '../research/storage'
import { scriptFile } from './scriptFile'
import { Ollama } from './ollama/provider'
import { Manager } from './ollama/manager'
import { query as tts } from '../../shared/tts/ipc'
import { query as asr } from '../../shared/speech/ipc'
import { Cloud } from './cloud/provider'
import { Ledger } from './cloud/ledger'
import { Vault } from './cloud/vault'
import { handleCloud } from './cloud/actions'
import { target } from './cloud/network'
import { safeStorage, dialog, type BrowserWindow } from 'electron'
import { cpus, freemem } from 'node:os'
import { join } from 'node:path'
import { query, type Reply, type Info } from '../../shared/ai/ipc'
import { template, saveVersion } from '../../shared/ai/prompts'
import { bounded, writeIndex } from '../services/files'
import { base } from './registry'
import { AIEngine } from './engine'
import { Journal } from './journal'
import { safeError, guard } from './security'
export class AIService {
  readonly engine: AIEngine
  readonly journal: Journal
  stock?: Stock
  private images?: Images
  private research: Research
  private cloud: Cloud
  private configuring = false
  private manager: Manager
  private ready: Promise<void>
  private refresh?: Promise<void>
  private lifetime = new AbortController()
  constructor(
    private win: BrowserWindow,
    root: string,
    private media?: MediaSession,
    private projectFile: () => string = () => '',
    ff: () => string | undefined = () => undefined,
    probe: () => string | undefined = () => undefined,
    private jobs: () => import('../../shared/engine').Job[] = () => []
  ) {
    const path = projectFile
    this.journal = new Journal(join(root, 'AI'))
    this.research = new Research(win, new Archive(join(root, 'Research')), () => {
      const s = this.journal.data.settings
      return s.privacy === 'localOnly' || s.mode === 'localOnly'
    })
    const setup = this.journal.load()
    this.engine = new AIEngine(this.journal, (event) => {
      if (!win.isDestroyed()) win.webContents.send('studio:ai-update', event)
    })
    const ollama = new Ollama(() => this.journal.data.settings.port)
    this.engine.registry.register(ollama)
    this.manager = new Manager(win, ollama)
    const dir = join(root, 'AI')
    this.cloud = new Cloud(
      new Vault(dir, safeStorage),
      new Ledger(dir),
      this.engine.registry,
      () => this.journal.data.settings,
      (preview) => {
        if (!win.isDestroyed())
          win.webContents.send('studio:ai-update', { id: preview.id, stage: 'warning', preview })
      }
    )
    if (media)
      this.images = new Images(win, root, media, path, ff, () => this.journal.data.settings, this.cloud)
    if (media)
      this.stock = new Stock(win, root, media, path, ff, probe, () => {
        const s = this.journal.data.settings
        return s.privacy === 'localOnly' || s.mode === 'localOnly'
      })
    this.ready = setup.then(() => this.cloud.load())
    for (const name of ['llama.cpp', 'LM Studio', 'Transformers', 'Local Image']) {
      const kind = ['OpenAI', 'Anthropic', 'Gemini'].includes(name)
        ? 'cloud'
        : name.includes(' ') && name !== 'LM Studio' && name !== 'Local Image'
          ? 'custom'
          : 'local'
      this.engine.registry.register({
        info: base(name.toLowerCase(), name, name, kind),
        check: async () => ({ models: [] })
      })
    }
  }
  async voice(q: unknown, run: () => Promise<import('../../shared/tts/ipc').Reply>) {
    await this.ready
    const v = tts.safeParse(q).data,
      c = this.journal.data.settings
    if (
      (v?.op === 'azure' || (v?.op === 'generate' && v.input.settings.provider === 'azure')) &&
      (c.privacy === 'localOnly' || c.mode === 'localOnly')
    )
      return { error: 'privacy' }
    if (v?.op !== 'generate') return run()
    const created = Date.now(),
      o = await run(),
      s = v.input.settings
    await this.journal
      .record({
        id: crypto.randomUUID(),
        projectId: v.projectId ?? 'preview',
        task: 'NARRATION_GENERATION',
        model: { provider: s.provider === 'azure' ? 'azure' : 'voice', model: s.provider + '/' + s.voice },
        created,
        elapsed: Date.now() - created,
        status: o.take ? 'completed' : o.error === 'cancel' ? 'cancelled' : 'failed',
        format: 'text',
        warnings: [],
        cache: !!o.take?.cache,
        usage: { source: o.take?.cache ? 'cache' : 'unknown' }
      })
      .catch(() => {})
    return o
  }
  async recognize(q: unknown, run: () => Promise<import('../../shared/speech/ipc').Reply>) {
    if (!q || typeof q !== 'object' || !('op' in q) || q.op !== 'run') return run()
    const created = Date.now(),
      o = await run(),
      v = asr.safeParse(q).data
    if (v?.op === 'run')
      await this.journal
        .record({
          id: crypto.randomUUID(),
          projectId: v.data.projectId,
          task: 'SPEECH_RECOGNITION',
          model: { provider: 'whisper', model: v.data.options.model },
          created,
          elapsed: Date.now() - created,
          status: o.result ? 'completed' : o.error === 'cancel' ? 'cancelled' : 'failed',
          format: 'text',
          warnings: [],
          cache: false,
          usage: { source: 'unknown' }
        })
        .catch(() => {})
    return o
  }
  close() {
    this.stock?.close()
    this.images?.close()
    this.research.close()
    this.cloud.close()
    this.manager.close()
    this.lifetime.abort()
    this.engine.close()
  }
  async info(): Promise<Info> {
    return {
      ...this.journal.data,
      cloud: this.cloud.status(),
      providers: this.engine.registry.list().map((p) => ({
        ...p,
        models: p.models.map((m) => ({
          ...m,
          lastUsed: this.journal.history.find(
            (o) => o.model.provider === m.provider && o.model.model === m.model
          )?.created
        }))
      })),
      history: this.journal.history,
      cache: await this.journal.list(),
      free: freemem(),
      cpu: cpus().length
    }
  }
  async handle(input: unknown, drop?: string[]): Promise<Reply> {
    try {
      const parsed = query.safeParse(input)
      if (!parsed.success) return { error: 'invalid' }
      const q = parsed.data,
        engine = this.engine,
        j = this.journal
      await this.ready
      if (drop && q.op !== 'research') throw Error('invalid')
      if (q.op === 'research') return { research: await this.research.handle(q, drop) }
      if (q.op === 'production' && this.media)
        return {
          production: await deliver(
            this.win,
            q,
            this.media,
            this.projectFile(),
            this.jobs(),
            this.cloud.ledger.rows
          )
        }
      if (q.op === 'stock') return { stock: await this.stock?.handle(q.value) }
      if (q.op === 'imageGen') return { image: (await this.images?.handle(q.value)) ?? { error: 'offline' } }
      if (q.op === 'storyboardFile') return await files(this.win, q, this.media)
      if (q.op === 'scriptFile') return await scriptFile(this.win, q)
      if (q.op === 'cancel') {
        engine.cancel(q.id)
        return {}
      }
      if (q.op === 'consent') {
        this.cloud.consent(q.token, q.allow)
        return {}
      }
      if (this.configuring && ['cloud', 'configure', 'run'].includes(q.op)) throw Error('busy')
      if (q.op === 'cloud') {
        if (engine.busy) throw Error('busy')
        this.configuring = true
        try {
          const result = await handleCloud(this.win, this.cloud, q, j.data.settings)
          return { ...result, info: await this.info() }
        } finally {
          this.configuring = false
        }
      }
      if (q.op === 'priority') return engine.order(q.id, q.priority) ? {} : { error: 'busy' }
      if (q.op === 'run' && this.manager.busy) throw Error('busy')
      if (q.op === 'run') return { result: await engine.run(q.request) }
      if (q.op === 'ollama') return { local: await this.manager.handle(q, j.data.settings, engine.busy) }
      if (q.op === 'conversation') {
        if (!q.remove && !j.data.settings.saveChat) throw Error('privacy')
        await j.change((p) => ({
          ...p,
          conversations: [
            ...(q.remove ? [] : [q.value]),
            ...p.conversations.filter((x) => x.id !== q.value.id)
          ]
        }))
      }
      if (q.op === 'configure') {
        if (engine.busy || this.manager.busy || this.images?.busy || this.stock?.busy) throw Error('busy')
        if (q.settings.privacy === 'localOnly' || q.settings.mode === 'localOnly') this.research.close()
        const old = j.data.settings
        for (const e of q.settings.cloud) if (e.enabled || e.base) target(e)
        if (new Set(q.settings.cloud.map((e) => e.id)).size !== q.settings.cloud.length) throw Error('config')
        this.configuring = true
        try {
          await j.change((p) => ({ ...p, settings: q.settings }))
          if (
            JSON.stringify(old.cloud) !== JSON.stringify(q.settings.cloud) ||
            q.settings.privacy === 'localOnly' ||
            q.settings.mode === 'localOnly'
          )
            this.cloud.reset()
          if (old.port !== q.settings.port) this.engine.registry.get('ollama').info.models = []
          await j.clear()
        } finally {
          this.configuring = false
        }
      }
      if (q.op === 'refresh') {
        this.refresh ??= engine.registry.refresh(j.data.settings, this.lifetime.signal).finally(() => {
          this.refresh = undefined
        })
        await this.refresh
      }
      if (q.op === 'removeHistory') await j.delete(q.id)
      if (q.op === 'clearCache') await j.clear(q.id)
      if (q.op === 'saveTemplate')
        await j.change((p) => ({ ...p, templates: saveVersion(p.templates, q.template, q.copy) }))
      if (q.op === 'removeTemplate')
        await j.change((p) => ({ ...p, templates: p.templates.filter((t) => t.id !== q.id) }))
      if (q.op === 'import') {
        const file = await dialog.showOpenDialog(this.win, {
          properties: ['openFile'],
          filters: [{ name: 'JSON', extensions: ['json'] }]
        })
        if (file.canceled) return {}
        const item = template.parse(JSON.parse(await bounded(file.filePaths[0], 1000000)))
        await j.change((p) => ({ ...p, templates: saveVersion(p.templates, item, true) }))
      }
      if (q.op === 'directorExport') {
        guard(q.data, 16000000)
        const file = await dialog.showSaveDialog(this.win, {
          defaultPath: 'DirectorPlan.json',
          filters: [{ name: 'JSON', extensions: ['json'] }]
        })
        if (file.canceled) return {}
        if (!file.filePath.toLowerCase().endsWith('.json')) throw Error('invalid')
        await writeFile(file.filePath, JSON.stringify(q.data, null, 2), { flag: 'wx' })
        return { saved: true }
      }
      if (q.op === 'exportHistory' || q.op === 'exportTemplate') {
        const data = 'template' in q ? q.template : j.history
        guard(data, 4000000)
        const file = await dialog.showSaveDialog(this.win, {
          defaultPath: q.op === 'exportHistory' ? 'AI-history.json' : 'Prompt.json',
          filters: [{ name: 'JSON', extensions: ['json'] }]
        })
        if (file.canceled) return {}
        if (!file.filePath.toLowerCase().endsWith('.json')) throw Error('invalid')
        await writeIndex(file.filePath, data)
        return { saved: true }
      }
      return { info: await this.info() }
    } catch (e) {
      return { error: safeError(e) }
    }
  }
}
