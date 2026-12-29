export const channel = 'studio:window'
export const commands = ['fullscreen', 'exit', 'minimize', 'maximize', 'previewOn', 'previewOff'] as const
export type WindowCommand = (typeof commands)[number]
import type { FileRequest, FileResult } from './files'
import type { MediaRequest, MediaResponse } from './media'
export const snapshotChannel = 'studio:snapshot'
import type { EngineRequest, EngineReply, EngineState } from './engine'
export const engineChannel = 'studio:processing'
export interface Bridge {
  desktop: (action: import('./desktop').ShellAction) => Promise<import('./desktop').ShellInfo | null>
  onLaunch: (fn: () => void) => () => void
  scene: (q: import('./scene3d/ipc').Request) => Promise<import('./scene3d/ipc').Reply>
  onScene: (fn: (h: string) => void) => () => void
  exchange: (q: import('./exchange/model').Request) => Promise<import('./exchange/model').Reply>
  onExchange: (fn: (handle: string) => void) => () => void
  locale: (language: 'en' | 'ko') => Promise<string>
  recovery: (request: import('./recovery/model').Request) => Promise<import('./recovery/model').Reply>
  rhythm: (q: import('./rhythm/ipc').Request) => Promise<import('./rhythm/ipc').Reply>
  thumbnail: (q: import('./thumbnail/ipc').Request) => Promise<import('./thumbnail/ipc').Response>
  creator: (q: import('./oneclick/ipc').Query) => Promise<import('./oneclick/ipc').Reply>
  ai: (q: import('./ai/ipc').Query) => Promise<import('./ai/ipc').Reply>
  onAI: (fn: (data: import('./ai/ipc').Event) => void) => () => void
  asr: (q: import('./speech/ipc').Query) => Promise<import('./speech/ipc').Reply>
  onAsr: (fn: (data: { token: string; p: import('./speech/ipc').Progress }) => void) => () => void
  tts: (q: import('./tts/ipc').Query) => Promise<import('./tts/ipc').Reply>
  library: (q: import('./library/ipc').Request) => Promise<import('./library/ipc').Response>
  onLibrary: (fn: (value: import('./library/ipc').Progress | null) => void) => () => void
  onMeter: (fn: (data: { token: string; progress: number }) => void) => () => void
  onDuck: (fn: (data: { token: string; progress: number }) => void) => () => void
  audio: (request: import('./audio/ipc').Request) => Promise<import('./audio/ipc').Reply>
  engine: (request: EngineRequest | import('./render').ExportRequest) => Promise<EngineReply>
  onEngine: (fn: (state: EngineState) => void) => () => void
  onDecode: (fn: (id: string) => Promise<boolean>) => () => void
  qa: (input: { op: import('./qa/model').Action; ko: boolean }) => Promise<import('./qa/model').Answer>
  diagnostics: () => Promise<{ cpu: number; gpu: number | null; memory: number } | null>
  timeProxy: (
    request:
      | {
          id: string
          clip: import('./project').TimelineClip
          rate: import('./project').FrameRate
          start: number
          count: number
        }
      | { cancel: string }
  ) => Promise<Uint8Array<ArrayBuffer> | null>
  colorFile: (request: import('./color/files').Request) => Promise<import('./color/files').Reply>
  subtitleFile: (request: import('./subtitles/wave').Request) => Promise<import('./subtitles/wave').Reply>
  dataFile: (
    q: import('./visualization/files').DataRequest
  ) => Promise<import('./visualization/files').DataReply>
  graphicFile: (q: import('./graphics/files').Request) => Promise<import('./graphics/files').Reply>
  titleAssets: (
    input: 'fonts' | 'font' | 'data' | null | import('./titles/model').Brand
  ) => Promise<
    | 'cancelled'
    | 'saved'
    | 'failed'
    | { name: string; bytes: Uint8Array }
    | { fonts: string[] }
    | { data: string; format: 'json' | 'csv' | 'plain' }
    | { brand: import('./titles/model').Brand }
  >
  motionPreset: (
    data: import('./animation/presets').Preset | null
  ) => Promise<import('./animation/presets').Preset | 'failed' | 'cancelled' | 'saved'>
  snapshot: (request: {
    frame: number
    format: 'png' | 'jpg' | 'webp'
    bytes: Uint8Array
  }) => Promise<'saved' | 'cancelled' | 'failed'>
  media: (request: MediaRequest) => Promise<MediaResponse>
  dropResearch: (q: import('./research/ipc').Query, files: File[]) => Promise<import('./ai/ipc').Reply>
  dropMedia: (files: File[]) => Promise<MediaResponse>
  onScan: (fn: (n: number) => void) => () => void
  project: (request: FileRequest, lang?: 'ko' | 'en') => Promise<FileResult>
  drop: (file: File, lang?: 'ko' | 'en') => Promise<FileResult>
  onClose: (fn: () => void) => () => void
  setProtected: (value: boolean) => void
  command: (action: WindowCommand) => Promise<boolean>
}
