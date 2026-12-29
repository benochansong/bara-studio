import { join, isAbsolute } from 'node:path'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readFile, stat, writeFile, rename, mkdir, open } from 'node:fs/promises'
import { cpus, totalmem } from 'node:os'
import { execFile } from 'node:child_process'
import { z } from 'zod'
import { names, type Model } from '../../shared/speech/model'
import { type ModelInfo, type Progress } from '../../shared/speech/ipc'
import { worker } from './runtime'
const catalog: Record<Model, [number, number]> = {
  tiny: [76, 1],
  base: [145, 1],
  small: [486, 2],
  medium: [1530, 4],
  'large-v3': [3090, 8],
  'large-v3-turbo': [1630, 5]
}
const manifest = z.object({
  root: z.string().refine(isAbsolute),
  identity: z.string().regex(/^[a-f0-9]{64}$/)
})
const files = [
  'config.json',
  'model.bin',
  'tokenizer.json',
  'vocabulary.txt',
  'vocabulary.json',
  'preprocessor_config.json'
]
const hash = async (path: string) => {
  const h = createHash('sha256')
  for await (const b of createReadStream(path)) h.update(b)
  return h.digest('hex')
}
export async function hardware() {
  const cpu = cpus()[0]?.model + ' · ' + (totalmem() / 2 ** 30).toFixed(1) + ' GiB'
  if (process.platform !== 'win32') return cpu
  return new Promise<string>((done) =>
    execFile(
      join(process.env.SystemRoot ?? 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'),
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        'Get-CimInstance Win32_VideoController | ForEach-Object { $_.Name + " " + [math]::Round($_.AdapterRAM/1MB) + " MiB (WMI)" }'
      ],
      { windowsHide: true, timeout: 10000 },
      (_, out) => done(cpu + ' · ' + out.trim())
    )
  )
}
export class Models {
  constructor(
    readonly home: string,
    readonly state: string
  ) {}
  private index(name: Model) {
    return join(this.state, name + '.json')
  }
  async lookup(name: Model) {
    const [mb, ram] = catalog[name]
    const repo =
      name === 'large-v3-turbo'
        ? 'mobiuslabsgmbh/faster-whisper-large-v3-turbo'
        : 'Systran/faster-whisper-' + name
    const fallback = join(this.home, '.tools/speech/models', name)
    const stored = await readFile(this.index(name), 'utf8')
      .then((s) => manifest.parse(JSON.parse(s)))
      .catch(() => undefined)
    const root = stored?.root ?? fallback
    const identity =
      stored?.identity ??
      (name === 'small' ? '7d183970a47aff61e4778a3998f7c8ff4c964f89ad718bf2a9aa70d508031031' : undefined)
    const sizes = await Promise.all(
      files.map((f) =>
        stat(join(root, f))
          .then((s) => (s.isFile() ? s.size : 0))
          .catch(() => 0)
      )
    )
    const bytes = sizes.reduce((a, b) => a + b, 0)
    const installed = !!identity && !!sizes[0] && sizes[1] > 1e7 && !!sizes[2] && !!(sizes[3] || sizes[4])
    const info: ModelInfo = {
      name,
      root,
      bytes,
      installed,
      mb,
      ram,
      repo,
      broken: !!(bytes || stored) && !installed
    }
    return { info, identity }
  }
  async list() {
    return Promise.all(names.map(async (n) => (await this.lookup(n)).info))
  }
  async register(name: Model, root: string, signal: AbortSignal, verify = false) {
    const { identity } = await worker(this.home, { op: 'verify', root, load: true }, signal)
    if (verify) {
      if ((await this.lookup(name)).identity !== identity) throw Error('model')
      return
    }
    const rec = manifest.parse({ identity, root })
    await mkdir(this.state, { recursive: true })
    await writeFile(this.index(name) + '.part', JSON.stringify(rec))
    await rename(this.index(name) + '.part', this.index(name))
  }
  destination(name: Model) {
    return join(this.state, 'downloads', name)
  }
  async download(name: Model, signal: AbortSignal, progress: (p: Progress) => void) {
    const { info } = await this.lookup(name)
    const base = 'https://huggingface.co/'
    const start = Date.now()
    const request = async (url: string) => {
      const res = await fetch(url, { signal, headers: { 'Accept-Encoding': 'identity' } })
      if (!res.ok || !res.body || !res.url.startsWith('https://')) throw Error('network')
      return res
    }
    const meta = await (await request(base + 'api/models/' + info.repo + '?blobs=true')).json()
    const rev = z
      .string()
      .regex(/^[a-f0-9]{40}$/)
      .parse(meta.sha)
    const dest = join(this.destination(name), rev)
    await mkdir(dest, { recursive: true })
    const list = z
      .array(
        z.object({
          rfilename: z.string(),
          size: z.int().nonnegative(),
          lfs: z.object({ sha256: z.string() }).optional(),
          blobId: z.string().optional()
        })
      )
      .parse(meta.siblings)
      .filter((x) => files.includes(x.rfilename))
    const total = list.reduce((a, b) => a + b.size, 0)
    if (!list.find((x) => x.rfilename === 'model.bin')?.lfs || total > info.mb * 1.2e6) throw Error('model')
    let done = 0
    for (const { rfilename: f, size, lfs, blobId } of list) {
      const path = join(dest, f)
      if (lfs && (await hash(path).catch(() => '')) === lfs.sha256) {
        done += size
        continue
      }
      const res = await request(base + info.repo + '/resolve/' + rev + '/' + f)
      const file = await open(path + '.part', 'w')
      const h = createHash(lfs ? 'sha256' : 'sha1')
      if (!lfs) h.update('blob ' + size + '\0')
      let bytes = 0,
        stamp = 0
      try {
        for await (const chunk of res.body!) {
          bytes += chunk.byteLength
          if (bytes > size) throw Error('model')
          h.update(chunk)
          await file.writeFile(chunk)
          if (Date.now() - stamp > 200) {
            stamp = Date.now()
            progress({
              stage: 'download',
              duration: total,
              done: done + bytes,
              elapsed: (stamp - start) / 1000
            })
          }
        }
      } finally {
        await file.close()
      }
      if (bytes !== size || h.digest('hex') !== (lfs?.sha256 ?? blobId)) throw Error('model')
      await rename(path + '.part', path)
      done += size
    }
    await this.register(name, dest, signal)
  }
}
