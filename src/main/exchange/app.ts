import { app, dialog, type BrowserWindow } from 'electron'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { spawn } from 'node:child_process'
import { basename, join, dirname } from 'node:path'
import { stat } from 'node:fs/promises'
import { z } from 'zod'
import { localFile } from '../media/analysis'
import { readIndex, writeIndex } from '../services/files'
import { stable, invalid } from './safe'
import type { AppInfo, appOps } from '../../shared/exchange/model'
export interface ApplicationAdapter {
  inspect(path: string): Promise<{ version: string; identity: string }>
  launch(file?: string): Promise<void>
}
const config = z.object({
  path: z.string(),
  identity: z.string(),
  version: z.string(),
  lastLaunch: z.string().optional(),
  off: z.boolean().optional()
})
const meta = z.object({
  name: z.literal('bara-canvas'),
  productName: z.literal('BARA CANVAS'),
  version: z.string().regex(/^\d+\.\d+\.\d+[a-z0-9.-]*$/i),
  main: z.literal('main.mjs')
})
export class CanvasAdapter implements ApplicationAdapter {
  private data?: z.infer<typeof config>
  private get product() {
    return this.engine ? 'BARA ENGINE' : 'BARA CANVAS'
  }
  private get settings() {
    return join(app.getPath('userData'), this.engine ? 'engine-connection.json' : 'canvas-connection.json')
  }
  private ready: Promise<void>
  constructor(
    private win: BrowserWindow,
    private korean: () => boolean,
    private engine = false
  ) {
    this.ready = readIndex(this.settings, config.optional(), undefined).then((v) => {
      this.data = v
    })
  }
  async inspect(path: string) {
    if (basename(path).toLowerCase() !== this.product.toLowerCase() + '.exe' || process.platform !== 'win32')
      invalid('identity')
    const { version, h } = this.engine ? await this.engineIdentity(path) : await this.canvasIdentity(path)
    const file = await localFile(path),
      info = await stat(file)
    if (!info.isFile() || info.size < 1024 * 1024 || info.size > 512 * 1024 * 1024) invalid('identity')
    for await (const bytes of createReadStream(file)) h.update(bytes)
    return { version, identity: h.digest('hex') }
  }
  private async engineIdentity(path: string) {
    const dir = join(dirname(path), 'resources')
    const raw: typeof import('node:fs/promises') = createRequire(__filename)('original-fs').promises
    const asar = join(dir, 'app.asar'),
      stat = await raw.lstat(asar)
    if (
      !stat.isFile() ||
      stat.isSymbolicLink() ||
      stat.size > 4 * 1024 * 1024 ||
      (await raw.realpath(asar).then((v) => v.toLowerCase() !== asar.toLowerCase()))
    )
      invalid('identity')
    const pack = await raw.readFile(asar)
    const version = pack
      .toString()
      .match(/"name":"bara-engine","productName":"BARA ENGINE","version":"([56]\.\d+\.\d+[a-z0-9.-]*)"/i)?.[1]
    if (!version || !pack.includes('com.bara.engine.editor') || !pack.includes('"main":"main.cjs"'))
      return invalid('identity')
    const index = (await stable(join(dir, 'web', 'index.html'), 2e6)).data
    const entry = index.toString().match(/src="\.?\/?(assets\/editor-[\w-]+\.js)"/)?.[1]
    if (!entry || !index.includes('BARA ENGINE')) return invalid('identity')
    return {
      version,
      h: createHash('sha256')
        .update(pack)
        .update(index)
        .update((await stable(join(dir, 'web', entry))).data)
    }
  }
  private async canvasIdentity(path: string) {
    const dir = join(dirname(path), 'resources', 'app')
    const pack = (await stable(join(dir, 'package.json'), 65536)).data
    const spec = meta.parse(JSON.parse(pack.toString()))
    const entry = (await stable(join(dir, 'main.mjs'), 2e6)).data
    if (!entry.includes('com.bara.canvas') || !entry.includes('launch(process.argv)')) invalid('identity')
    const h = createHash('sha256').update(pack).update(entry)
    return { version: spec.version, h }
  }
  async launch(file?: string) {
    await this.ready
    const d = this.data
    if (!d || d.off) return invalid('identity')
    if (this.engine && file) invalid('unsupported')
    if (file) await localFile(file)
    if ((await this.inspect(d.path)).identity !== d.identity) invalid('identity')
    const child = spawn(d.path, file ? [file] : [], {
      cwd: dirname(d.path),
      shell: false,
      windowsHide: true,
      stdio: 'ignore',
      detached: true
    })
    await new Promise<void>((resolve, reject) => {
      child.once('error', reject)
      child.once('spawn', resolve)
    })
    child.unref()
    d.lastLaunch = new Date().toISOString()
    await writeIndex(this.settings, d)
  }
  async run(action: (typeof appOps)[number]): Promise<AppInfo> {
    await this.ready
    const ko = this.korean()
    if (action === 'reset') {
      this.data = undefined
      await writeIndex(this.settings, null)
    }
    if (action === 'locate' || action === 'detect') {
      const paths =
        action === 'locate'
          ? (
              await dialog.showOpenDialog(this.win, {
                properties: ['openFile'],
                filters: [{ name: this.product, extensions: ['exe'] }]
              })
            ).filePaths
          : [
              this.data?.path,
              join(
                process.env.LOCALAPPDATA ?? app.getPath('home'),
                'Programs',
                this.product,
                this.product + '.exe'
              ),
              join(process.env.ProgramFiles ?? 'C:/Program Files', this.product, this.product + '.exe'),
              ...(this.engine
                ? ['r1/release/windows', 'windows'].map((folder) =>
                    join(
                      app.getAppPath(),
                      '..',
                      'Bara Engine',
                      'release',
                      folder,
                      'win-unpacked',
                      'BARA ENGINE.exe'
                    )
                  )
                : [join(app.getAppPath(), '..', 'Bara-Canvas', 'release', 'windows-x64', 'BARA CANVAS.exe')])
            ]
      for (const path of paths) {
        if (!path) continue
        const details = await this.inspect(path).catch(() => null)
        if (!details) {
          if (action === 'locate') return { state: 'incompatible' }
          continue
        }
        const result = await dialog.showMessageBox(this.win, {
          message: ko
            ? '이 ' + this.product + ' 설치본을 신뢰하고 등록할까요?'
            : 'Trust and register this ' + this.product + ' installation?',
          detail: path + '\n' + details.version + '\nSHA-256 ' + details.identity,
          buttons: ko ? ['취소', '등록'] : ['Cancel', 'Register'],
          defaultId: 0,
          cancelId: 0
        })
        if (result.response === 1) {
          this.data = { path, ...details }
          await writeIndex(this.settings, this.data)
        }
        break
      }
    }
    const d = this.data
    if (!d) return { state: action === 'detect' ? 'missing' : 'notConfigured' }
    if (action === 'disconnect' || action === 'reconnect') {
      d.off = action === 'disconnect'
      await writeIndex(this.settings, d)
    }
    const fields = { path: d.path, version: d.version, lastLaunch: d.lastLaunch }
    if (d.off) return { ...fields, state: 'disconnected' }
    if (!(await stat(d.path).catch(() => null))) return { ...fields, state: 'missing' }
    if (action === 'launch') {
      try {
        await this.launch()
      } catch {
        return { ...fields, state: 'failed' }
      }
    } else if (action !== 'status') {
      const check = await this.inspect(d.path).catch(() => null)
      if (check?.identity !== d.identity) return { ...fields, state: 'incompatible' }
    }
    return { ...fields, lastLaunch: d.lastLaunch, state: 'available' }
  }
}
