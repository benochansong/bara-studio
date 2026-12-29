import type { Source } from './model'
export interface SpeechInput {
  audio: { assetId: string; revision: string }
  language?: string
  model: string
  start: number
  end: number
  wordTimestamps: boolean
}
export interface TranscriptWord {
  text: string
  start: number
  end: number
  confidence?: number
}
export interface TranscriptSegment extends TranscriptWord {
  words?: TranscriptWord[]
  speaker?: string
}
export interface Transcript {
  text: string
  segments: TranscriptSegment[]
  words: TranscriptWord[]
  language: string
  duration: number
  confidence?: number
  timingSource: Extract<Source, 'SpeechRecognition' | 'ForcedAlignment' | 'TTS'>
  provider: { name: string; version: string; model: string }
}
export interface SpeechProvider {
  getCapabilities(): { wordTimestamps: boolean; languages: string[]; speakerLabels: boolean; local: boolean }
  checkAvailability(): Promise<{ available: boolean; reason?: string }>
  transcribe(input: SpeechInput): Promise<Transcript>
  transcribeWithWordTimestamps(input: SpeechInput): Promise<Transcript>
  detectLanguage(input: SpeechInput): Promise<string>
  cancel(): void
  getProgress(): number
}
export interface Translator {
  translate(text: string[], from: string, to: string, signal: AbortSignal): Promise<string[]>
}
export interface SpeakerProvider {
  identify(
    input: SpeechInput,
    signal: AbortSignal
  ): Promise<{ start: number; end: number; speakerId: string }[]>
}
