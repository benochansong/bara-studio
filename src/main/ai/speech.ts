import { base, type Registry } from './registry'
import type { SpeechService } from '../tts/service'
import type { RecognitionService } from '../speech/service'
export function registerSpeech(
  registry: Registry,
  speech: Pick<SpeechService, 'localVoices'>,
  asr: Pick<RecognitionService, 'handle'>,
  ff: () => Promise<string | undefined>
) {
  registry.register({
    info: {
      ...base('voice', 'Windows / Piper', 'TTS'),
      status: 'unconfigured',
      cancel: true,
      enabled: true,
      capabilities: ['tts', 'local']
    },
    async check() {
      const voices = await speech.localVoices(await ff())
      return {
        models: voices
          .filter((v) => v.provider !== 'azure')
          .map((v) => ({
            provider: 'voice',
            type: 'tts',
            model: v.provider + '/' + v.voice,
            name: v.voice,
            local: true,
            installed: true,
            online: true,
            capabilities: ['tts', 'local'],
            evidence: 'reported',
            languages: [v.locale]
          }))
      }
    }
  })
  registry.register({
    info: {
      ...base('whisper', 'Whisper', 'Python · faster-whisper'),
      status: 'unconfigured',
      cancel: true,
      enabled: true,
      capabilities: ['asr', 'local']
    },
    async check() {
      const v = await asr.handle({ op: 'check' })
      return {
        version: v.info?.version,
        ...(v.error ? { error: v.error, status: 'error' as const } : {}),
        models: (v.models ?? []).map((m) => ({
          provider: 'whisper',
          type: 'asr',
          model: m.name,
          name: 'Whisper ' + m.name,
          local: true,
          installed: m.installed && !m.broken,
          online: !!v.info && m.installed && !m.broken,
          capabilities: ['asr', 'local'],
          evidence: 'reported',
          size: m.bytes || undefined,
          device: v.info?.devices.cuda ? 'CPU / CUDA' : v.info ? 'CPU' : undefined,
          languages: v.info?.languages
        }))
      }
    }
  })
}
