import { z } from 'zod'
import type { MediaResponse } from './media'
export const operations = [
  'conversion',
  'remux',
  'audio',
  'frame',
  'sequence',
  'thumbnail',
  'preview',
  'proxy',
  'probe',
  'deep',
  'quick',
  'verify',
  'filmstrip'
] as const
export type Operation = (typeof operations)[number]
export const videoFormats = ['mp4', 'mov', 'mkv', 'webm', 'avi'] as const
export const audioFormats = ['wav', 'mp3', 'aac', 'm4a', 'flac', 'ogg', 'opus'] as const
export const imageFormats = ['png', 'jpg', 'webp', 'bmp'] as const
export const videoEncoders = [
  'libx264',
  'libx265',
  'libvpx',
  'libvpx-vp9',
  'libaom-av1',
  'libsvtav1',
  'mpeg4',
  'prores_ks',
  'dnxhd',
  'dnxhr'
] as const
export const audioEncoders = [
  'aac',
  'libopus',
  'libmp3lame',
  'pcm_s16le',
  'pcm_s24le',
  'pcm_f32le',
  'flac',
  'libvorbis',
  'copy',
  'none'
] as const
export const hw = ['auto', 'cpu', 'nvenc', 'amf', 'qsv'] as const
export const sizes = [
  '426x240',
  '640x360',
  '854x480',
  '960x540',
  '1280x720',
  '1920x1080',
  '2560x1440',
  '3840x2160',
  '1080x1920',
  '1080x1080',
  '1080x1350'
]
export const rates = ['24000/1001', '24', '25', '30000/1001', '30', '50', '60000/1001', '60', '120']
export const ratio = (r: string) => {
  const [a, b = '1'] = r.split('/')
  const n = Number(a) / Number(b)
  return n > 0 && Number.isFinite(n) ? n : 0
}
const index = z.int().min(-1).max(4096).default(-1)
const dimension = z.int().min(2).max(8192).multipleOf(2)
export const outputName = z
  .string()
  .trim()
  .min(1)
  .max(150)
  .refine(
    (s) =>
      !/[<>:"/\\|?*%]/.test(s) &&
      ![...s].some((c) => c.charCodeAt(0) < 32) &&
      !/[. ]$/.test(s) &&
      !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s)
  )
export const options = z.strictObject({
  format: z.enum([...videoFormats, ...audioFormats, ...imageFormats]).default('mp4'),
  video: z.enum(videoEncoders).default('libx264'),
  audio: z.enum(audioEncoders).default('aac'),
  device: z.enum(hw).default('cpu'),
  v: index,
  a: index,
  width: dimension.default(1920),
  height: dimension.default(1080),
  fit: z.enum(['fit', 'fill', 'stretch', 'original']).default('fit'),
  fps: z
    .string()
    .max(20)
    .refine(
      (r) =>
        ['original', 'vfr'].includes(r) ||
        (/^\d{1,6}(?:[./]\d{1,6})?$/.test(r) && ratio(r) >= 1 && ratio(r) <= 240)
    )
    .default('30'),
  quality: z.enum(['auto', 'cq', 'bitrate', 'twoPass', 'lossless']).default('auto'),
  crf: z.int().min(0).max(51).default(21),
  kb: z.int().min(64).max(500000).default(8000),
  max: z.int().min(0).max(500000).default(0),
  buffer: z.int().min(0).max(1000000).default(0),
  gop: z.int().min(0).max(10000).default(0),
  speed: z.enum(['ultrafast', 'veryfast', 'fast', 'medium', 'slow']).default('veryfast'),
  pixel: z.enum(['yuv420p', 'yuv420p10le', 'yuv422p10le', 'yuv444p', 'yuva444p10le']).default('yuv420p'),
  sample: z.literal([8000, 16000, 22050, 32000, 44100, 48000, 96000]).default(48000),
  channels: z.literal([0, 1, 2, 6, 8]).default(2),
  ab: z.int().min(64).max(320).default(192),
  start: z.number().min(0).max(864000).default(0),
  end: z.number().min(0).max(864000).default(0),
  interval: z.number().min(0).max(86400).default(1),
  count: z.int().min(1).max(10000).default(100),
  fast: z.boolean().default(false),
  fastStart: z.boolean().default(true),
  incompatible: z.enum(['stop', 'exclude', 'convert']).default('stop'),
  name: outputName.default('BARA'),
  collision: z.enum(['rename', 'stop', 'replace']).default('rename')
})
export type Options = z.infer<typeof options>
export const presets = {
  full: {},
  uhd: { width: 3840, height: 2160 },
  shorts: { width: 1080, height: 1920 },
  web: { crf: 24, quality: 'cq' },
  webm: { format: 'webm', video: 'libvpx-vp9', audio: 'libopus' },
  master: { format: 'mov', video: 'prores_ks', audio: 'pcm_s24le', pixel: 'yuv422p10le', fps: 'original' },
  small: { width: 1280, height: 720, crf: 29, quality: 'cq' },
  compatible: { fps: 'original', fit: 'original' },
  original: { fit: 'original', fps: 'original' },
  custom: {}
} satisfies Record<string, Partial<Options>>
import { profiles } from './performance/policy'
export const prefs = z.strictObject({
  total: z.int().min(1).max(6).default(4),
  probes: z.int().min(1).max(4).default(3),
  thumbs: z.int().min(1).max(3).default(2),
  audio: z.int().min(1).max(3).default(2),
  device: z.enum(hw).default('cpu'),
  decodeCheck: z.boolean().default(true),
  gpuColor: z.boolean().default(false),
  gpuLayers: z.boolean().default(false),
  cpuFallback: z.boolean().default(true),
  previewMB: z.int().min(32).max(1024).default(192),
  stillMB: z.int().min(8).max(512).default(64),
  decodeMode: z.enum(['cpu', 'auto', 'cuda', 'd3d11va', 'qsv']).default('cpu'),
  profile51: z.enum(profiles).default('custom')
})
export type Prefs = z.infer<typeof prefs>
const id = z.string().min(1).max(256)
export const enqueue = z.strictObject({
  op: z.literal('add'),
  kind: z.enum(operations),
  asset: id,
  project: id,
  session: id,
  settings: options,
  start: z.boolean(),
  ko: z.boolean(),
  token: z.uuid().optional()
})
export const engineRequest = z.union([
  enqueue,
  z.strictObject({ op: z.literal('recentFolder'), index: z.int().min(0).max(6) }),
  z.strictObject({
    op: z.enum([
      'state',
      'detect',
      'hardware',
      'monitor',
      'monitorGpu',
      'refreshHardware',
      'savePerformance',
      'folder',
      'reset',
      'clear',
      'pause',
      'resume',
      'stop',
      'clean',
      'logs',
      'temp'
    ]),
    ko: z.boolean().optional()
  }),
  z.strictObject({ op: z.literal('config'), value: prefs }),
  z.strictObject({ op: z.literal('binary'), tool: z.enum(['ffmpeg', 'ffprobe']), ko: z.boolean() }),
  z.strictObject({
    op: z.enum([
      'cancel',
      'retry',
      'raise',
      'reveal',
      'frames60',
      'stopFrames60',
      'import',
      'use',
      'original',
      'json',
      'play',
      'drop'
    ]),
    id,
    ko: z.boolean().optional()
  })
])
export type EngineRequest = z.infer<typeof engineRequest> | import('./proxy/model').SmartRequest
export type Add = z.infer<typeof enqueue>
export type Tool = { path: string; version: string; hash: string; source: string }
export type Capabilities = {
  status: 'checking' | 'ready' | 'partial' | 'missing' | 'invalid' | 'error' | 'unsupported'
  ffmpeg?: Tool
  ffprobe?: Tool
  encoders: string[]
  decoders: string[]
  formats: string[]
  filters: string[]
  accels: string[]
  runtime: Record<string, string>
  tests?: Record<string, import('./performance/policy').TestRecord>
  build?: string
  license?: string
}
export type Stream = {
  index: number
  type: string
  codec: string
  cover: boolean
  default: boolean
  forced: boolean
  width: number | null
  height: number | null
  duration: number | null
  start: number | null
  rate: string
  average: string
  timeBase: string
  frames: number | null
  sample: number | null
  channels: number | null
  rotation: number
  language: string
  title: string
  details: Record<string, string | number | null>
}
export type Probe = {
  audioTags?: Record<string, string>
  name: string
  bytes: number
  format: string
  duration: number | null
  start: number | null
  bitrate: number | null
  chapters: number
  programs: number
  created: string
  streams: Stream[]
  mode: 'constant' | 'variable' | 'suspected' | 'unknown'
  samples?: number
}
export type Progress = {
  seconds?: number
  frame?: number
  fps?: number
  speed?: number
  bytes?: number
  percent?: number
  eta?: number
  bitrate?: string
  dup?: number
  drop?: number
}
export type Status =
  | 'pending'
  | 'queued'
  | 'preparing'
  | 'running'
  | 'validating'
  | 'completed'
  | 'failed'
  | 'cancelling'
  | 'cancelled'
export type Job = Progress & {
  proxyProfile?: import('./proxy/model').Profile
  proxyKey?: string
  projectName?: string
  frames?: number
  segments?: number
  segment?: number
  phase?: string
  report?: Record<string, unknown>
  id: string
  kind: Operation | 'render'
  asset: string
  session: string
  project: string
  revision: string
  name: string
  settings: Options
  status: Status
  created: number
  started?: number
  finished?: number
  retries: number
  priority: number
  error?: string
  detail?: string
  performance?: import('./performance/policy').RenderPerformance
  outputPeak?: number
  outputLoudness?: import('./audio/ipc').Loudness
  warnings: string[]
  encoder?: string
  decoder?: string
  output?: string
  images?: number
  duration?: number
  probe?: Probe
  result?: Probe
  token?: string
  active?: boolean
}
export type EngineState = {
  system?: { cores: number; memory: number; free: number }
  caps: Capabilities
  jobs: Job[]
  paused: boolean
  recentFolders?: string[]
  folder: string
  temp: string
  cache: Record<string, number>
  prefs: Prefs
}
export type EngineReply = {
  proxyLinks?: import('./proxy/model').Link[]
  proxyInfo?: import('./proxy/model').Dashboard
  proxySettings?: import('./proxy/model').CachePrefs
  sample?: import('./performance/profile').PerformanceSample
  saved?: boolean
  check?: import('./render').Check
  state?: EngineState
  issue?: string
  id?: string
  files?: MediaResponse
  detail?: string
}
export const idle: Capabilities = {
  status: 'checking',
  encoders: [],
  decoders: [],
  formats: [],
  filters: [],
  accels: [],
  runtime: {}
}
export const done = (s: Status) => ['completed', 'failed', 'cancelled'].includes(s)
export const family = (op: Job['kind']) =>
  ['thumbnail', 'frame', 'filmstrip'].includes(op)
    ? 'thumbs'
    : ['probe', 'deep', 'quick'].includes(op)
      ? 'probes'
      : op === 'audio'
        ? 'audio'
        : 'video'
export const defaultsFor = (kind: Operation) =>
  options.parse(
    (
      {
        audio: { format: 'wav', audio: 'pcm_s16le' },
        frame: { format: 'png', fit: 'original' },
        sequence: { format: 'png', fit: 'original' },
        thumbnail: { format: 'jpg', width: 320, height: 180 },
        filmstrip: { format: 'jpg', width: 160, height: 90 },
        preview: presets.compatible,
        proxy: { width: 1280, height: 720, fps: 'original' }
      } as Partial<Record<Operation, Partial<Options>>>
    )[kind] ?? {}
  )
