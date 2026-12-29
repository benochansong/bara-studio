import { join, basename, dirname } from 'node:path'
import { stat, writeFile } from 'node:fs/promises'
import { z } from 'zod'
import { TTSProvider, parts, type Request } from './provider'
import type { Input, Voice } from '../../shared/tts/model'
import { run } from '../engine/runner'
import { bounded } from '../services/files'
export class Piper extends TTSProvider {
  id = 'piper' as const
  private controller = new AbortController()
  bytes = 0
  constructor(
    readonly model: string,
    private exe: string
  ) {
    super()
  }
  async initialize() {
    const meta = z
      .object({
        language: z.object({ code: z.string().min(2).max(20) }),
        audio: z.object({ sample_rate: z.int().positive() })
      })
      .parse(JSON.parse(await bounded(this.model + '.json', 4000000)))
    const m = await stat(this.model)
    if (
      !m.isFile() ||
      !m.size ||
      !this.model.endsWith('.onnx') ||
      basename(this.exe).toLowerCase() !== 'python.exe'
    )
      throw Error('model')
    this.bytes = m.size
    await run(this.exe, ['-I', '-m', 'piper_tts', '--help'], { timeout: 30000 })
    return (this.voices = [
      {
        provider: this.id,
        voice: basename(this.model),
        model: 'Piper-' + m.size + '-' + m.mtimeMs,
        locale: meta.language.code.replace('_', '-'),
        age: '',
        gender: '',
        sampleRate: meta.audio.sample_rate
      }
    ])
  }
  async synthesize({ input, path }: Request) {
    this.validateSettings(input)
    this.controller = new AbortController()
    const file = join(dirname(path), 'input.txt')
    await writeFile(file, input.spoken, { flag: 'wx' })
    await run(
      this.exe,
      ['-I', '-X', 'utf8', '-m', 'piper_tts', '-m', this.model, '-f', path, '--input-file', file],
      { cwd: dirname(path), signal: this.controller.signal, timeout: 300000 }
    )
  }
  cancel() {
    this.controller.abort()
  }
}
const escape = (s: string) =>
  s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
export class Azure extends TTSProvider {
  id = 'azure' as const
  private controller = new AbortController()
  constructor(
    private region: string,
    private secret: string,
    readonly price: number,
    public remaining: number,
    private approve: (i: Input, cost: number) => Promise<boolean>
  ) {
    super()
  }
  private async call(route: string, body?: string) {
    if (!this.secret || !this.region.match(/^[a-z][a-z0-9]{2,31}$/)) throw Error('credentials')
    this.controller = new AbortController()
    const result = await fetch(
      'https://' + this.region + '.tts.speech.microsoft.com/cognitiveservices/' + route,
      {
        redirect: 'error',
        method: body ? 'POST' : 'GET',
        signal: AbortSignal.any([this.controller.signal, AbortSignal.timeout(60000)]),
        headers: {
          'Ocp-Apim-Subscription-Key': this.secret,
          'User-Agent': 'BARA-STUDIO',
          ...(body
            ? {
                'Content-Type': 'application/ssml+xml',
                'X-Microsoft-OutputFormat': 'riff-24khz-16bit-mono-pcm'
              }
            : {})
        },
        body
      }
    )
    if (!result.ok) throw Error('azure')
    return result
  }
  async initialize() {
    if (this.voices.length) return this.voices
    const rows = z
      .array(z.object({ ShortName: z.string(), Locale: z.string(), Gender: z.string() }))
      .parse(await (await this.call('voices/list')).json())
    return (this.voices = rows.map((v): Voice => ({
      voice: v.ShortName,
      model: 'Azure-' + this.region,
      locale: v.Locale,
      age: '',
      gender: v.Gender,
      sampleRate: 24000,
      provider: this.id
    })))
  }
  estimateCost(i: Input) {
    return ([...i.spoken].length * this.price) / 1e6
  }
  async synthesize({ input, path }: Request) {
    this.validateSettings(input)
    const cost = this.estimateCost(input)
    if (cost > this.remaining || !(await this.approve(input, cost))) throw Error('consent')
    this.remaining -= cost
    const { voice, locale, comma } = input.settings
    const xml =
      '<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="' +
      escape(locale) +
      '"><voice name="' +
      escape(voice) +
      '">' +
      parts(input.spoken, comma)
        .map((p) => ('text' in p ? escape(p.text) : '<break time="' + p.ms + 'ms"/>'))
        .join('') +
      '</voice></speak>'
    const result = await this.call('v1', xml)
    await writeFile(path, new Uint8Array(await result.arrayBuffer()), { flag: 'wx' })
  }
  cancel() {
    this.controller.abort()
  }
  dispose() {
    super.dispose()
    this.secret = ''
  }
}
