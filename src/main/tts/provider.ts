import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import type { Input, Voice } from '../../shared/tts/model'

export type Request = { input: Input; path: string }
export abstract class TTSProvider {
  abstract id: Voice['provider']
  protected voices: Voice[] = []
  protected completed = 0
  getProviderInfo() {
    return {
      id: this.id,
      version: this.voices[0]?.model,
      local: this.id !== 'azure',
      formats: ['wav'],
      requiresNetwork: this.id === 'azure',
      requiresAPIKey: this.id === 'azure',
      languages: this.getSupportedLanguages(),
      available: this.checkAvailability(),
      maxInputLength: 2000
    }
  }
  getCapabilities() {
    return {
      rate: this.id === 'windows',
      pitch: false,
      emotion: false,
      break: this.id !== 'piper',
      wordTiming: false,
      streaming: false
    }
  }
  abstract initialize(): Promise<Voice[]>
  listVoices() {
    return this.voices
  }
  getSupportedLanguages() {
    return [...new Set(this.voices.map((x) => x.locale))]
  }
  checkAvailability() {
    return !!this.voices.length
  }
  validateSettings({ settings: s, spoken }: Input) {
    if (
      !spoken.trim() ||
      !this.voices.some(
        (v) => s.provider === this.id && v.voice === s.voice && v.model === s.model && v.locale === s.locale
      )
    )
      throw Error('voice')
  }
  estimateCost(input: Input): number | null {
    this.validateSettings(input)
    return this.id === 'azure' ? null : 0
  }
  abstract synthesize(r: Request): Promise<void>
  async synthesizeBatch(batch: Request[]) {
    this.completed = 0
    for (const r of batch) {
      await this.synthesize(r)
      this.completed++
    }
  }
  getProgress() {
    return this.completed
  }
  abstract cancel(): void
  dispose() {
    this.cancel()
    this.voices = []
  }
}
// Only static program text is executable. Input travels on a private pipe.
const program = String.raw`
$ErrorActionPreference='Stop'
[Console]::InputEncoding=[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
Add-Type -AssemblyName System.Speech
$s=[System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
while ($null -ne ($line=[Console]::ReadLine())) {
 try {
 $q=ConvertFrom-Json -InputObject $line
 if ($q.op -eq 'list') {
 $a=@($s.GetInstalledVoices() | Where-Object Enabled | ForEach-Object {
 $v=$_.VoiceInfo
 @{provider='windows';voice=$v.Name;locale=$v.Culture.Name;gender=$v.Gender.ToString();age=$v.Age.ToString();sampleRate=0;model=('SAPI-'+[Environment]::OSVersion.Version.ToString())}
 })
 [Console]::WriteLine((ConvertTo-Json -InputObject $a -Compress))
 } else {
 $s.SelectVoice($q.voice)
 if($s.Voice.Name -ne $q.voice){throw 'voice'}
 $s.Rate=$q.rate
 $p=[System.Speech.Synthesis.PromptBuilder]::new($s.Voice.Culture)
 foreach ($item in $q.parts) {
 if ($item.text) { $p.AppendText([string]$item.text) }
 elseif ($item.ms) { $p.AppendBreak([TimeSpan]::FromMilliseconds($item.ms)) }
 }
 $s.SetOutputToWaveFile([string]$q.path)
 try { $s.Speak($p) } finally { $s.SetOutputToNull() }
 [Console]::WriteLine('true')
 }
 } catch { [Console]::WriteLine('false') }
}
} finally { $s.Dispose() }`
export function parts(spoken: string, comma: number) {
  return spoken
    .split(/(\[\[\d{1,5}ms\]\]|[,，](?!\d))/u)
    .flatMap<{ text: string } | { ms: number }>((t) =>
      !t
        ? []
        : t.startsWith('[[') && /^\[\[\d+ms\]\]$/.test(t)
          ? [{ ms: Math.min(10000, Number(t.slice(2, -4))) }]
          : comma && /^[,，]$/.test(t)
            ? [{ ms: comma }]
            : [{ text: t }]
    )
}
export class WindowsSpeechProvider extends TTSProvider {
  id = 'windows' as const
  private child?: ChildProcessWithoutNullStreams
  private pending?: (v: unknown) => void
  private request(q: unknown) {
    if (process.platform !== 'win32' || this.pending) throw Error('unavailable')
    if (!this.child) {
      const c = (this.child = spawn(
        join(process.env.SystemRoot ?? 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'),
        [
          '-NoLogo',
          '-NonInteractive',
          '-NoProfile',
          '-EncodedCommand',
          Buffer.from(program, 'utf16le').toString('base64')
        ],
        { windowsHide: true }
      ))
      const fail = () => {
        if (this.child === c) this.cancel()
      }
      c.stderr.resume()
      c.once('error', fail)
      c.stdin.once('error', fail)
      c.once('exit', fail)
      createInterface({ input: c.stdout }).on('line', (l) => {
        if (this.child === c)
          try {
            this.pending?.(JSON.parse(l))
          } catch {
            fail()
          }
      })
    }
    return new Promise<unknown>((ok, no) => {
      const timeout = setTimeout(() => this.cancel(), 120000)
      this.pending = (v) => {
        clearTimeout(timeout)
        this.pending = undefined
        if (v) ok(v)
        else no(Error('sapi'))
      }
      this.child!.stdin.write(JSON.stringify(q) + '\n')
    })
  }
  private listing?: Promise<Voice[]>
  initialize() {
    return (this.listing ??= this.requestWindowsVoices().finally(() => {
      this.listing = undefined
    }))
  }
  private async requestWindowsVoices() {
    const voices = await this.request({ op: 'list' })
    if (!Array.isArray(voices)) throw Error('sapi')
    return (this.voices = voices as Voice[])
  }
  async synthesize({ input, path }: Request) {
    this.validateSettings(input)
    const { voice, native, rate, comma } = input.settings
    await this.request({
      op: 'speak',
      voice,
      path,
      rate: native ? Math.round(Math.log2(rate) * 6) : 0,
      parts: parts(input.spoken, comma)
    })
  }
  cancel() {
    const c = this.child
    this.child = undefined
    this.pending?.(false)
    c?.kill()
  }
}
