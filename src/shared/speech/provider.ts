import type { SpeechInput, SpeechProvider, SpeakerProvider, Transcript } from '../subtitles/speech'
import type { Payload, Query, Reply } from './ipc'
import type { Result } from './model'
export type SpeakerDiarizationProvider = SpeakerProvider
export class FasterWhisperProvider implements SpeechProvider {
  private fraction = 0
  constructor(
    private api: (q: Query) => Promise<Reply>,
    private token: string,
    private runtime: Reply,
    private resolve: (input: SpeechInput) => Payload
  ) {}
  getCapabilities() {
    return {
      wordTimestamps: true,
      languages: this.runtime.info?.languages ?? [],
      speakerLabels: false,
      local: true
    }
  }
  getAvailableModels() {
    return this.runtime.models?.filter((m) => m.installed) ?? []
  }
  async checkAvailability() {
    if (!this.runtime.info) this.runtime = await this.api({ op: 'check' })
    const reason = this.runtime.error ?? (!this.getAvailableModels().length ? 'model' : undefined)
    return { available: !reason, reason }
  }
  async loadModel(model: Payload['options']['model']) {
    const r = await this.api({ op: 'verify', token: this.token, ko: false, model })
    if (r.error) throw Error(r.error)
  }
  unloadModel() {
    this.cancel()
  }
  cancel() {
    void this.api({ op: 'cancel', token: this.token })
  }
  getProgress() {
    return this.fraction
  }
  updateProgress(done: number, total: number) {
    this.fraction = total > 0 ? done / total : 0
  }
  async recognize(data: Payload): Promise<Result> {
    const r = await this.api({ op: 'run', token: this.token, data })
    if (!r.result) throw Error(r.error ?? 'worker')
    this.fraction = 1
    return r.result
  }
  async transcribe(input: SpeechInput): Promise<Transcript> {
    const data = this.resolve(input)
    const result = await this.recognize({
      ...data,
      options: { ...data.options, language: input.language ?? '', words: input.wordTimestamps }
    })
    const offset = data.source.offset
    const segments = result.parts.map((s) => ({
      ...s,
      start: s.start + offset,
      end: s.end + offset,
      words: s.words.map((w) => ({ ...w, start: w.start + offset, end: w.end + offset }))
    }))
    return {
      text: segments.map((s) => s.text).join(' '),
      segments,
      words: segments.flatMap((s) => s.words),
      duration: result.duration,
      language: result.language,
      timingSource: 'SpeechRecognition',
      provider: { name: 'faster-whisper', version: result.version, model: input.model }
    }
  }
  transcribeWithWordTimestamps(input: SpeechInput) {
    return this.transcribe({ ...input, wordTimestamps: true })
  }
  async detectLanguage(input: SpeechInput) {
    return (await this.transcribe({ ...input, language: '' })).language
  }
}
export const providers = { 'faster-whisper': FasterWhisperProvider }
