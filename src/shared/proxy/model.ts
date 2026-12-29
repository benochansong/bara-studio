import { z } from 'zod'
export const sizes = [
  'automatic',
  '360',
  '480',
  '720',
  '1080',
  '1440',
  'half',
  'quarter',
  'eighth',
  'custom'
] as const
export const modes = ['auto', 'original', 'prefer', 'only', 'inspect'] as const
export const profiles = z.strictObject({
  size: z.enum(sizes).default('automatic'),
  width: z.int().min(16).max(4096).default(1280),
  height: z.int().min(16).max(4096).default(720),
  codec: z.enum(['h264', 'hevc', 'intra']).default('h264'),
  quality: z.int().min(10).max(38).default(23),
  kb: z.union([z.literal(0), z.int().min(64).max(80000)]).default(0),
  gop: z.int().min(1).max(120).default(12),
  audio: z.boolean().default(true),
  hardware: z.boolean().default(false)
})
export const cachePrefs = z.strictObject({
  mode: z.enum(modes).default('auto'),
  profile: profiles.prefault({}),
  auto: z.enum(['off', 'import', 'timeline']).default('off'),
  pausePlayback: z.boolean().default(true),
  originalPaused: z.boolean().default(false),
  autoRepair: z.boolean().default(false),
  budget: z.int().min(64).max(1048576).default(51200),
  reserve: z.int().min(64).max(1048576).default(2048),
  autoClean: z.boolean().default(false),
  retention: z.int().min(1).max(3650).default(30),
  offline: z.boolean().default(true)
})
export const keySchema = z.string().regex(/^[a-f0-9]{64}$/)
const name = z.string().min(1).max(256)
export const mapping = z.strictObject({
  count: z.int().positive(),
  maxErrorMs: z.number().min(0).max(1.1),
  rate: z.string(),
  proxyRate: z.string(),
  start: z.number(),
  proxyStart: z.number(),
  duration: z.number().nonnegative(),
  proxyDuration: z.number().nonnegative(),
  audioOffset: z.number().nullable(),
  audioSeconds: z.number().nullable(),
  variable: z.boolean()
})
export const recordSchema = z.strictObject({
  schema: z.literal(1),
  file: z.uuid(),
  key: keySchema,
  hash: keySchema,
  fingerprint: keySchema,
  profile: profiles,
  kind: z.enum(['video', 'image']),
  codec: z.enum(['h264', 'hevc', 'png']),
  sourceCodec: z.string().max(100),
  width: z.int().positive(),
  height: z.int().positive(),
  sourceWidth: z.int().positive(),
  sourceHeight: z.int().positive(),
  rotation: z.number(),
  sar: z.string().max(50),
  color: z.string().max(180),
  v: z.int().min(-1),
  a: z.int().min(-1),
  timing: mapping.nullable(),
  encoder: z.string().max(80),
  bytes: z.int().positive(),
  created: z.int(),
  last: z.int(),
  hits: z.int().nonnegative(),
  pinned: z.boolean(),
  bindings: z.array(z.strictObject({ asset: name, revision: keySchema, project: name })).max(10000)
})
export type Profile = z.infer<typeof profiles>
export type CachePrefs = z.infer<typeof cachePrefs>
export type Mode = CachePrefs['mode']
export type ProxyRecord = z.infer<typeof recordSchema>
export type Link = {
  id: string
  key: string
  width: number
  height: number
  codec: string
  bytes: number
  size: Profile['size']
  audio: boolean
  offline: boolean
  revision: string
  status: 'ready' | 'missing' | 'changed' | 'damaged'
}
export type Dashboard = {
  directory: string
  bytes: number
  available: number
  reserved: number
  hits: number
  misses: number
  evictions: number
  invalid: number
  settings: CachePrefs
  entries: {
    key: string
    size: number
    hits: number
    last: number
    created: number
    pinned: boolean
    active: boolean
    eligible: boolean
    offline: boolean
    kind: string
    source: string
    profile: string
  }[]
}
export const smartRequest = z.discriminatedUnion('op', [
  z.strictObject({
    op: z.literal('proxyCreate'),
    asset: name,
    project: name,
    session: name,
    profile: profiles,
    ko: z.boolean()
  }),
  z.strictObject({ op: z.literal('proxyScan'), asset: name.optional() }),
  z.strictObject({ op: z.literal('proxyConfig'), value: cachePrefs }),
  z.strictObject({ op: z.literal('proxyCache'), action: z.enum(['list', 'move', 'open', 'verify']) }),
  z.strictObject({ op: z.literal('proxyDelete'), keys: z.array(keySchema).min(1).max(10000) }),
  z.strictObject({ op: z.literal('proxyPin'), key: keySchema, value: z.boolean() }),
  z.strictObject({
    op: z.literal('proxyHold'),
    playing: z.boolean().optional(),
    keys: z.array(keySchema).max(4096).optional()
  })
])
export type SmartRequest = z.infer<typeof smartRequest>
export const scale = (w: number, h: number, p: Profile): [number, number] => {
  const box = (
    {
      360: [640, 360],
      480: [854, 480],
      720: [1280, 720],
      1080: [1920, 1080],
      1440: [2560, 1440],
      custom: [p.width, p.height],
      automatic: [1280, 720]
    } as Record<string, number[]>
  )[p.size]
  const f = box
    ? Math.min(1, box[w >= h ? 0 : 1] / w, box[w >= h ? 1 : 0] / h)
    : p.size === 'half'
      ? 0.5
      : p.size === 'quarter'
        ? 0.25
        : 0.125
  const even = (x: number) => Math.max(2, Math.min(Math.floor(x / 2) * 2, Math.round((x * f) / 2) * 2))
  return [even(w), even(h)]
}
export const streamKey = (a: { streams?: { v: number; a: number } }) =>
  [a.streams?.v ?? -1, a.streams?.a ?? -1] as const
export const sourceStamp = (a: {
  modifiedAt: string
  bytes: number
  absolutePath: string
  streams?: { v: number; a: number }
}) => JSON.stringify([a.absolutePath, a.bytes, a.modifiedAt, ...streamKey(a)])
export function resolvePreview(
  mode: Mode,
  offline: boolean,
  available: boolean,
  playing: boolean,
  settings: CachePrefs,
  precise = false
) {
  if (precise || mode === 'inspect' || mode === 'original') return offline ? 'missing' : 'original'
  if (offline) return available && settings.offline ? 'offline' : 'missing'
  if (mode === 'only') return available ? 'proxy' : 'missing'
  return available && (mode === 'prefer' || !settings.originalPaused || playing) ? 'proxy' : 'original'
}

export interface LargeProjectPerformanceContext {
  projectId: string
  sequenceCount: number
  trackCount: number
  clipCount: number
  mediaCount: number
  imageCount: number
  audioCount: number
  subtitleCount: number
  graphicCount: number
  keyframeCount: number
  projectDuration: number
  visibleTimelineRange: [number, number]
  memoryUsage: number | null
  gpuMemoryUsage: number | null
  cacheHitRate: number | null
  proxyCoverage: number | null
  pendingJobs: number
  averageSeekLatency: number | null
  averagePreviewFPS: number | null
  performanceWarnings: string[]
}
