import { it, expect, beforeAll, describe } from 'vitest'
import { readFile, mkdir, writeFile, readdir, stat, appendFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { existsSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { detect, engineRoot } from '../../src/main/engine/binary'
import { processFile, type Context } from '../../src/main/engine/process'
import { parseProbe, selectStream, intervals } from '../../src/main/engine/probe'
import { destination, part, workspace, commit } from '../../src/main/engine/output'
import {
  options,
  defaultsFor,
  type Operation,
  type Job,
  type Options,
  engineRequest,
  ratio
} from '../../src/shared/engine'
import { progress } from '../../src/main/engine/runner'
import { encoder, videoArgs, streamCopy } from '../../src/main/engine/codec'
import { idle } from '../../src/shared/engine'
const data = {
  format: { duration: 'N/A', start_time: '-0.25', bit_rate: '8000', nb_programs: 1 },
  streams: [
    { index: 0, codec_type: 'video', disposition: { attached_pic: 1 } },
    { index: 1, codec_type: 'audio', sample_rate: '48000' },
    { index: 2, codec_type: 'audio', disposition: { default: 1 } },
    { index: 5, codec_type: 'subtitle', tags: { language: 'kor' }, disposition: { forced: 1 } }
  ]
}
const sample = parseProbe(JSON.stringify(data))
it('cover and subtitle', () => {
  expect(selectStream(sample, 'video')).toBeUndefined()
  expect(sample.streams[3]).toMatchObject({ index: 5, forced: true, language: 'kor' })
})
it('absolute stream index', () => {
  expect(selectStream(sample, 'audio')?.index).toBe(2)
  expect(selectStream(sample, 'audio', 1)?.sample).toBe(48000)
})
it('N/A and negative start', () =>
  expect(sample).toMatchObject({ start: -0.25, duration: null, bitrate: 8000 }))
it.each(['24000/1001', '30000/1001', '60000/1001', '60/1'])('exact %s', (rate) => {
  const p = parseProbe(
    JSON.stringify({
      ...data,
      streams: [
        {
          index: 0,
          codec_type: 'video',
          r_frame_rate: rate,
          avg_frame_rate: rate,
          side_data_list: [{ rotation: 90 }],
          display_aspect_ratio: '16:9'
        }
      ]
    })
  )
  expect(p.streams[0]).toMatchObject({ rate, rotation: 90, details: { display_aspect_ratio: '16:9' } })
})
it.each(['0/0', 'bad', '1/0', 'N/A'])('invalid %s', (s) => expect(ratio(s)).toBe(0))
it('timestamp precision', () => {
  const stats = intervals(0.001)
  for (const n of [0, 0.033, 0.067, 0.1, 0.133]) stats.push(n)
  expect(stats.result().mode).toBe('constant')
  stats.push(0.2)
  expect(stats.result().mode).toBe('variable')
})
it('fragmented progress', () => {
  const received: unknown[] = []
  const f = progress(4, (p) => received.push(p))
  for (const c of 'frame=23\nout_time_us=2000000\r\nspeed=2x\nprogress=continue\nout_time_us=5000000\nprogress=end\n')
    f(c)
  expect(received).toEqual([
    { seconds: 2, frame: 23, speed: 2, percent: 50, eta: 1 },
    { seconds: 5, frame: 23, speed: 2, percent: 99, eta: 0 }
  ])
})
it.each([
  { name: '../test' },
  { format: 'exe' },
  { fps: '30;exit' },
  { width: 721 },
  { options: '-i' },
  { video: 'script' },
  { fps: '25/0' },
  { name: 'CON' }
])('reject %j', (s) => expect(options.safeParse(s).success).toBe(false))
it('reject arbitrary IPC and invalid mux', () => {
  expect(engineRequest.safeParse({ op: 'state', path: 'x' }).success).toBe(false)
  expect(() => streamCopy(options.parse({}), sample)).toThrow()
})
it('CPU fallback and explicit device', () => {
  const c = { ...idle, encoders: ['libx264'], runtime: { h264_qsv: 'failed' } }
  expect(encoder(options.parse({ device: 'auto' }), c)).toBe('libx264')
  expect(() => encoder(options.parse({ device: 'qsv' }), c)).toThrow()
  expect(videoArgs(options.parse({ quality: 'bitrate' }), 'libx264')).toContain('8000k')
})
const root = resolve('verification/engine/outputs', randomUUID()),
  base = resolve('.tools/media09')
const A = '기술직의 미래.mp4',
  B = '용접 작업 영상.mov',
  C = '전기기사 (01).mp4',
  D = 'silent.mp4',
  E = '한국어 English.mkv',
  G = '배경 음악.wav'
const ctx: Context = {
  caps: idle,
  folder: root,
  root,
  journal: join(root, 'journal'),
  check: true,
  protect: [],
  confirm: async () => false,
  beforeCommit: async () => {}
}
async function execute(
  kind: Operation,
  file: string,
  settings: Partial<Options>,
  name: string,
  controller = new AbortController()
) {
  const path = join(base, file)
  const j: Job = {
    kind,
    id: randomUUID(),
    revision: String((await stat(path)).mtimeMs),
    asset: 'test',
    project: 'test',
    session: 'test',
    name,
    status: 'running',
    priority: 1,
    created: Date.now(),
    retries: 0,
    warnings: [],
    settings: options.parse({ ...defaultsFor(kind), name, ...settings })
  }
  try {
    await processFile(path, j, ctx, controller.signal, (s) => {
      Object.assign(j, s)
    })
  } catch (e) {
    console.log(name, String(e), (e as { detail: string }).detail)
    throw e
  }
  await appendFile(
    join(root, 'benchmark.jsonl'),
    JSON.stringify([
      name,
      Date.now() - j.created,
      j.encoder,
      j.bytes,
      j.result?.duration,
      j.images,
      j.warnings
    ]) + '\n'
  )
  console.log(
    'MEASURE',
    JSON.stringify([
      name,
      Date.now() - j.created,
      j.encoder,
      j.bytes,
      j.result?.duration,
      j.images,
      j.warnings
    ])
  )
  return j
}
const cases: [string, Operation, string, Partial<Options>][] = [
  ['probe', 'probe', A, {}],
  ['vfr', 'deep', B, {}],
  ['quick', 'quick', C, {}],
  ['integrity', 'verify', A, {}],
  ['mp4 720', 'conversion', A, { width: 1280, height: 720, quality: 'cq' }],
  ['60 to 30', 'conversion', B, { width: 1280, height: 720 }],
  [
    'webm',
    'conversion',
    A,
    { width: 640, height: 360, format: 'webm', video: 'libvpx-vp9', audio: 'libopus' }
  ],
  ['portrait', 'conversion', A, { end: 1, width: 1080, height: 1920, fit: 'fill' }],
  ['landscape', 'conversion', C, { end: 1 }],
  [
    'mov',
    'conversion',
    D,
    { end: 1, format: 'mov', video: 'prores_ks', pixel: 'yuv422p10le', fps: 'original' }
  ],
  ['hevc', 'conversion', A, { end: 1, format: 'mkv', video: 'libx265', width: 640, height: 360 }],
  ['two pass', 'conversion', A, { end: 1, width: 640, height: 360, quality: 'twoPass', kb: 750 }],
  ['wav', 'audio', A, {}],
  ['mp3', 'audio', G, { format: 'mp3', audio: 'libmp3lame' }],
  ['voice', 'audio', E, { sample: 16000, a: 2, channels: 1, start: 2, end: 5 }],
  ['png', 'frame', A, { start: 2 }],
  ['jpg', 'frame', C, { format: 'jpg', start: 1 }],
  ['sequence', 'sequence', A, { interval: 1, end: 10 }],
  ['thumbnail', 'thumbnail', C, {}],
  ['filmstrip', 'filmstrip', A, { start: 4 }],
  ['proxy', 'proxy', A, {}],
  ['preview', 'preview', B, {}],
  ['remux', 'remux', B, {}],
  ['1440p', 'frame', '1440.mp4', { start: 0.5 }],
  ['4K', 'frame', '2160.mp4', { start: 0.5 }],
  ['한글', 'probe', '유튜브 썸네일.png', {}],
  ['noise', 'probe', '환경음 테스트 01.wav', {}],
  [
    'avi',
    'conversion',
    A,
    { width: 640, height: 360, end: 1, format: 'avi', video: 'mpeg4', audio: 'libmp3lame' }
  ],
  ...(['aac', 'flac', 'm4a', 'ogg', 'opus'] as const).map(
    (format): [string, Operation, string, Partial<Options>] => [
      format,
      'audio',
      G,
      {
        format,
        audio:
          format === 'ogg' ? 'libvorbis' : format === 'opus' ? 'libopus' : format === 'm4a' ? 'aac' : format,
        end: 2
      }
    ]
  ),
  ['WebP', 'frame', A, { format: 'webp' }],
  ['BMP', 'frame', A, { format: 'bmp' }],
  ['source copy', 'audio', A, { format: 'm4a', audio: 'copy' }],
  ['AV1', 'conversion', A, { video: 'libaom-av1', width: 426, height: 240, end: 1 }],
  [
    'VP8',
    'conversion',
    A,
    { video: 'libvpx', width: 426, height: 240, end: 1, format: 'webm', audio: 'libopus' }
  ]
]
describe.skipIf(!existsSync(join(base, A)) || !existsSync(engineRoot(process.cwd(), false)))(
  'real Windows media',
  () => {
    beforeAll(async () => {
      await mkdir(root, { recursive: true })
      ctx.caps = await detect(engineRoot(process.cwd(), false))
    }, 30000)
    it.each(cases)(
      '%s',
      async (name, kind, f, settings) => {
        const j = await execute(kind, f, settings, name)
        expect(j.probe!.bytes).toBeGreaterThan(0)
        if (j.output) expect((await stat(j.output)).size).toBeGreaterThan(0)
        if (kind === 'sequence') expect(j.images).toBe(10)
        if (kind === 'deep') expect(j.probe!.mode).toBe('constant')
        if (kind === 'filmstrip') expect((await execute(kind, f, settings, name)).encoder).toBe('cache')
      },
      90000
    )
    for (const device of ['cpu', 'nvenc', 'amf', 'qsv'] as const)
      it(
        '1080p ' + device,
        async ({ skip }) => {
          if (device !== 'cpu') {
            if (!existsSync('verification/engine/capabilities.json')) return skip()
            const caps = JSON.parse(await readFile('verification/engine/capabilities.json', 'utf8'))
            if (caps.runtime['h264_' + device] !== 'supported') return skip()
            ctx.caps.runtime = caps.runtime
          }
          const j = await execute('conversion', A, { device, quality: 'bitrate', kb: 8000 }, '1080 ' + device)
          expect(j.result?.duration).toBeCloseTo(10, 1)
        },
        40000
      )
    it('no audio', async () => {
      await expect(execute('audio', D, {}, 'missing')).rejects.toThrow('noAudio')
    })
    it('cancel and retain old output', async () => {
      const before = await readFile(join(base, A)),
        ac = new AbortController()
      setTimeout(() => ac.abort(), 450)
      await expect(
        execute('conversion', A, { video: 'libx265', speed: 'slow' }, 'stop', ac)
      ).rejects.toThrow()
      expect((await readdir(root)).filter((f) => f.startsWith('.bara') || f === 'stop.mp4')).toEqual([])
      expect((await readFile(join(base, A))).equals(before)).toBe(true)
    }, 12000)
    it('protect original / collision / replace', async () => {
      const old = join(root, 'old.mp4')
      await writeFile(old, 'before')
      const o = options.parse({ name: 'old', collision: 'replace' })
      await expect(destination(root, o, [old], async () => true)).rejects.toThrow('original')
      await expect(destination(root, o, [], async () => false)).rejects.toThrow('collision')
      const target = await destination(root, o, [], async () => true)
      const ws = await workspace(root, ctx.journal)
      const f = part(ws.work, 'mp4')
      await writeFile(f, 'after')
      await commit(f, target)
      await ws.clean()
      expect(await readFile(old, 'utf8')).toBe('after')
    })
  }
)
