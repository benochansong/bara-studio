import { app, dialog, shell } from 'electron'
import { cpus, freemem } from 'node:os'
import { constants } from 'node:fs'
import { access, statfs, mkdtemp, mkdir, lstat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import { digest } from '../../shared/duck/model'
import { summary } from '../../shared/shorts/report'
import { action, library, shortState, shortStyles, type Reply } from '../../shared/oneclick/ipc'
import { active, contentLength, sequenceSettings, type Project } from '../../shared/project'
import { outputKey } from '../../shared/production/pipeline'
import { options } from '../../shared/engine'
import type { Engine } from '../engine/service'
import {
  atomic,
  decode,
  encode,
  writeIndex,
  bounded,
  safeDirectory,
  localPath,
  rebase
} from '../services/files'
import { documentFile } from './document'
import { outputCheck, savePackage } from './package47'
type Run = { id: string; project: Project; root: string; preview: boolean; writing?: Promise<string[]> }
const receipt = z.strictObject({
  outputs: z.array(z.string().max(4096)).length(2),
  bytes: z.number().positive(),
  revision: z.string()
})
export class Creator {
  readonly dir = join(app.getPath('userData'), 'production47')
  readonly store = join(this.dir, 'library.json')
  private runs = new Map<string, Run>()
  private busy = new Set<string>()
  constructor(private engine: Engine) {}
  completed(id: string) {
    return this.prior(id)
  }
  private async prior(id: string) {
    const file = join(this.dir, id + '.result')
    try {
      const r = receipt.parse(JSON.parse(await bounded(file)))
      const [p, v] = r.outputs
      if (
        !localPath(p) ||
        !localPath(v) ||
        !p.endsWith('.barastudio') ||
        !v.endsWith('.mp4') ||
        (await lstat(v)).size !== r.bytes ||
        outputKey(decode(await bounded(p))) !== r.revision
      )
        throw Error('verify')
      return r.outputs
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT' && !(await lstat(file).catch(() => null))) return
      throw Error('verify')
    }
  }
  async handle(raw: unknown): Promise<Reply> {
    try {
      const q = action.parse(raw),
        e = this.engine
      await safeDirectory(this.dir)
      const sourceFile = (source: string) =>
        join(this.dir, 'shorts-' + digest(source).replaceAll('/', '_') + '.json')
      const stylesFile = join(this.dir, 'shorts-presets.json')
      if (q.op === 'shortLoad') {
        const read = async (file: string) =>
          bounded(file).catch((e) => {
            if (e.code !== 'ENOENT') throw e
            return ''
          })
        const data = await read(sourceFile(q.source)),
          styles = await read(stylesFile)
        return {
          shortState: data ? shortState.parse(JSON.parse(data)) : undefined,
          shortStyles: styles ? shortStyles.parse(JSON.parse(styles)) : []
        }
      }
      if (q.op === 'shortSave' || q.op === 'shortStyles') {
        if (Buffer.byteLength(JSON.stringify(q.value)) > 12000000) throw Error('limit')
        await writeIndex(
          q.op === 'shortSave'
            ? sourceFile(q.value.request.sourceProjectId + '|' + q.value.request.sourceSequenceId)
            : stylesFile,
          q.value
        )
        return {}
      }
      if (q.op === 'shortReport') {
        const rows: { p: Project; files: string[] }[] = []
        for (const id of new Set(q.ids)) {
          const files = await this.prior(id)
          if (!files) throw Error('missing')
          const p = decode(await bounded(files[0]))
          if (active(p).shorts?.id !== id) throw Error('verify')
          rows.push({ p, files })
        }
        const root = dirname(dirname(rows[0].files[0]))
        await safeDirectory(root)
        const folder = await mkdtemp(join(root, 'Shorts_Reports-'))
        for (const [name, data] of Object.entries(summary(rows)))
          await writeFile(join(folder, name), data, { flag: 'wx' })
        return { outputs: [folder] }
      }
      if (q.op === 'load') {
        await e.ready
        await e.initialDetection
        const root = e.currentPath() ? dirname(e.currentPath()) : app.getPath('documents')
        const disk = await statfs(root).catch(() => null)
        const value = await bounded(this.store).catch((error) => {
          if (error.code !== 'ENOENT') throw error
          return ''
        })
        return {
          library: value ? library.parse(JSON.parse(value)) : { v: 1, jobs: [], profiles: [] },
          caps: {
            ram: freemem(),
            cores: cpus().length,
            disk: disk ? disk.bavail * disk.bsize : 0,
            writable: await access(root, constants.W_OK).then(
              () => true,
              () => false
            ),
            ffmpeg: !!e.caps.ffmpeg,
            ffprobe: !!e.caps.ffprobe,
            h264: e.caps.encoders.includes('libx264'),
            runtime: e.caps.runtime
          }
        }
      }
      if (q.op === 'store') {
        const b = JSON.stringify(q.value)
        if (Buffer.byteLength(b) > 12000000) throw Error('limit')
        await writeIndex(this.store, q.value)
        return {}
      }
      if (q.op === 'document') return await documentFile(e.win, q.data, q.ko)
      if (q.op === 'recover') {
        const outputs = await this.prior(q.id)
        const p = decode(await bounded(outputs?.[0] ?? join(this.dir, q.id + '.draft')))
        if (
          p.ai?.production?.creator?.request.id !== q.id ||
          outputKey(p) !== p.ai.production.creator.revision
        )
          throw Error('stale')
        return { project: p, outputs }
      }
      if (q.op === 'reveal') {
        const outputs = await this.prior(q.id)
        if (!outputs) throw Error('missing')
        shell.showItemInFolder(outputs[1])
        return {}
      }
      if (q.op === 'draft' || q.op === 'start') {
        const p = q.project,
          c = p.ai?.production?.creator
        if (!c || c.request.projectId !== p.id || c.revision !== outputKey(p)) throw Error('stale')
        const r = c.request,
          id = r.id
        if (this.busy.has(id) || this.runs.has(id)) throw Error('busy')
        this.busy.add(id)
        try {
          const outputs = await this.prior(id)
          if (outputs) return { outputs }
          await atomic(join(this.dir, id + '.draft'), encode(p), decode, true)
          if (q.op === 'draft') return {}
          const gen = e.media.generation
          const current = e.currentPath()
          const base = current
            ? dirname(current)
            : (
                await dialog.showOpenDialog(e.win, {
                  title: q.ko ? '영상 제작 폴더' : 'Production folder',
                  properties: ['openDirectory', 'createDirectory']
                })
              ).filePaths[0]
          if (!base || !localPath(base)) throw Error('cancelled')
          await safeDirectory(base)
          await outputCheck(p, base)
          if (r.copyMedia && !q.preview) {
            const yes = await dialog.showMessageBox(e.win, {
              type: 'question',
              message: q.ko
                ? '사용 권한을 확인한 로컬 자료를 복사합니다. 스톡과 AI 원본은 제외합니다.'
                : 'Copy authorized local originals? Stock and AI originals are excluded.',
              buttons: q.ko ? ['취소', '복사'] : ['Cancel', 'Copy'],
              defaultId: 0,
              cancelId: 0
            })
            if (yes.response !== 1) throw Error('cancelled')
          }
          if (gen !== e.media.generation) throw Error('stale')
          const root = await mkdtemp(
            join(base, (q.preview ? 'Preview_' : 'Production_') + p.name.slice(0, 32) + '-')
          )
          const folder = join(root, '02_Video')
          await mkdir(folder)
          const draft = join(root, 'Draft.barastudio')
          await atomic(draft, encode(rebase(p, draft)), decode, false)
          const scale = q.preview ? Math.min(1, 960 / Math.max(r.width, r.height)) : 1
          const { num, den } = sequenceSettings(p).frameRate
          const output = options.parse({
            name: p.name.replaceAll('%', '_') + (q.preview ? '_Preview' : ''),
            device: r.encoder,
            collision: 'stop',
            fps: num + '/' + den,
            width: Math.round((r.width * scale) / 2) * 2,
            height: Math.round((r.height * scale) / 2) * 2,
            quality: 'cq',
            crf: q.preview ? 28 : r.quality
          })
          const res = await e.request(
            {
              op: 'export',
              input: {
                project: p,
                output,
                range: { start: 0, end: contentLength(active(p)) },
                thorough: true
              },
              projectFolder: false,
              session: q.session,
              ko: q.ko,
              start: true
            },
            folder
          )
          if (!res.id)
            return { error: 'render', detail: JSON.stringify(res.check?.errors ?? res.issue)?.slice(0, 400) }
          this.runs.set(id, { id: res.id, project: p, root, preview: q.preview })
          return { render: res.id }
        } finally {
          this.busy.delete(id)
        }
      }
      const run = this.runs.get(q.id)
      if (!run) return { outputs: await this.prior(q.id) }
      const j = e.queue.find(run.id)
      if (q.op === 'cancel' && !run.writing && j.status !== 'completed') {
        e.queue.cancel(j)
        return {}
      }
      if (j.status === 'cancelled' || j.status === 'failed') {
        this.runs.delete(q.id)
        return { error: j.status === 'cancelled' ? 'cancelled' : 'render', detail: j.error }
      }
      if (j.status !== 'completed' || !j.report)
        return { progress: Math.min(0.999, (j.percent ?? 0) / 100), eta: j.eta }
      try {
        if (run.preview && j.output) return { outputs: [join(run.root, 'Draft.barastudio'), j.output] }
        run.writing ??= savePackage(run.root, run.project, j, e.media).then(async (outputs) => {
          await writeIndex(join(this.dir, q.id + '.result'), {
            outputs,
            bytes: j.result?.bytes,
            revision: outputKey(run.project)
          })
          return outputs
        })
        return { outputs: await run.writing }
      } finally {
        this.runs.delete(q.id)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : ''
      return {
        error:
          err instanceof z.ZodError
            ? 'invalid'
            : ['missing', 'limit', 'review', 'disk', 'busy', 'stale', 'cancelled', 'data', 'verify'].includes(
                  msg
                )
              ? msg
              : 'access'
      }
    }
  }
}
