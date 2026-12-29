import { join } from 'node:path'
import {
  mkdir,
  copyFile,
  mkdtemp,
  rm,
  readFile,
  writeFile,
  rename,
  constants,
  readdir,
  stat
} from 'node:fs/promises'
import { createHash } from 'node:crypto'
import type { Input, Take, Voice } from '../../shared/tts/model'
import { inspectMedia } from '../media/analysis'
import { WindowsSpeechProvider, type TTSProvider } from './provider'
import { filters, analyzePCM, convert, data } from './audio'
export const key = (r: Input) =>
  createHash('sha256')
    .update(JSON.stringify(['speech-3', r.spoken, r.settings, r.cacheSalt]))
    .digest('hex')
export class TTSEngine {
  providers = new Map<string, TTSProvider>()
  private control = new AbortController()
  private busy = false
  constructor(
    readonly root: string,
    readonly ff: string,
    readonly media = join(root, 'Recordings')
  ) {
    this.register(new WindowsSpeechProvider())
  }
  register(p: TTSProvider) {
    this.providers.get(p.id)?.dispose()
    this.providers.set(p.id, p)
  }
  async voices(localOnly = false) {
    const voices: Voice[] = []
    for (const p of this.providers.values())
      if (!localOnly || p.id !== 'azure') voices.push(...(await p.initialize().catch(() => [])))
    return voices
  }
  cancel() {
    this.control.abort()
    for (const p of this.providers.values()) p.cancel()
  }
  close() {
    this.cancel()
    for (const provider of this.providers.values()) provider.dispose()
    this.providers.clear()
  }
  get cache() {
    return join(this.root, 'Cache')
  }
  async usage(clear = false) {
    let bytes = 0
    for (const f of await readdir(this.cache).catch(() => [])) {
      if (!/^[0-9a-f]{64}$/.test(f)) continue
      const dir = join(this.cache, f)
      if (clear && !this.busy) await rm(dir, { recursive: true, force: true })
      else
        for (const n of ['raw.wav', 'processed.wav'])
          bytes += (await stat(join(dir, n)).catch(() => ({ size: 0 }))).size
    }
    return bytes
  }
  async generate(input: Input, force = false, preview = false) {
    if (this.busy) throw Error('busy')
    const p = this.providers.get(input.settings.provider)
    if (!p) throw Error('provider')
    p.validateSettings(input)
    this.busy = true
    this.control = new AbortController()
    const signal = this.control.signal,
      start = performance.now(),
      id = crypto.randomUUID(),
      dest = join(this.cache, key(input))
    let tmp = ''
    try {
      await mkdir(this.cache, { recursive: true })
      const inspect = async (dir: string) => {
        const rawQuality = analyzePCM(await data(join(dir, 'raw.wav'))),
          quality = analyzePCM(await data(join(dir, 'processed.wav')))
        const hz = Number(await readFile(join(dir, 'hz'), 'utf8'))
        if (!Number.isSafeInteger(hz) || hz < 8000 || hz > 192000) throw Error('rate')
        return { quality, rawQuality, hz }
      }
      let result = force ? null : await inspect(dest).catch(() => null)
      const cache = !!result
      if (!result) {
        tmp = await mkdtemp(join(this.cache, 'job-'))
        const path = join(tmp, 'voice.wav'),
          raw = join(tmp, 'raw.wav'),
          out = join(tmp, 'processed.wav')
        signal.throwIfAborted()
        await p.synthesize({ input, path })
        signal.throwIfAborted()
        const bytes = await readFile(path)
        await writeFile(join(tmp, 'hz'), String(bytes.readUInt32LE(24)))
        await convert(this.ff, path, raw, [], signal)
        const chain = filters(input.settings)
        if (chain.length) await convert(this.ff, raw, out, chain, signal)
        else await copyFile(raw, out)
        await rm(path)
        await rm(join(tmp, 'input.txt'), { force: true })
        result = await inspect(tmp)
        signal.throwIfAborted()
        await rm(dest, { recursive: true, force: true })
        await rename(tmp, dest)
        tmp = ''
      }
      const { quality, rawQuality, hz } = result
      if (
        (/^[a-zA-Z]{5}/.test(input.spoken) && input.settings.locale.startsWith('ko')) ||
        (/[가-힣]/.test(input.spoken) && !input.settings.locale.startsWith('ko'))
      )
        quality.warnings.push('language')
      const record = async (n: string) => {
        const from = join(dest, n + '.wav'),
          to = preview ? from : join(this.media, 'BARA-' + id + '-' + n + '.wav')
        if (!preview) {
          await mkdir(this.media, { recursive: true })
          await copyFile(from, to, constants.COPYFILE_EXCL)
        }
        return inspectMedia(to)
      }
      const audio = await record('processed'),
        raw = preview ? audio : await record('raw')
      signal.throwIfAborted()
      const take: Take = {
        ...input,
        id,
        quality,
        rawQuality,
        hz,
        asset: audio.id,
        raw: raw.id,
        cost: cache ? 0 : p.estimateCost(input),
        created: new Date().toISOString(),
        cache,
        ms: Math.round(performance.now() - start)
      }
      return { take, audio, raw }
    } finally {
      this.busy = false
      if (tmp) await rm(tmp, { recursive: true, force: true }).catch(() => {})
    }
  }
}
