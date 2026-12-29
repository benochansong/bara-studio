import { ObservationsByMedia } from '../../src/renderer/src/performance/telemetry'
import { mediaSchema } from '../../src/shared/project'
import { parseCounters } from '../../src/main/performance/windows'
import { test, expect } from 'vitest'
import { createCanvas } from '@napi-rs/canvas'
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { options, idle, prefs } from '../../src/shared/engine'
import { encoder, videoArgs } from '../../src/main/engine/codec'
import { plainPng, StillPool } from '../../src/main/performance/stills'
import { pickEncoder, pressure, concurrency } from '../../src/shared/performance/policy'
import { indexOfCues, makeCue } from '../../src/shared/subtitles/model'
import { QualityController, resolution } from '../../src/renderer/src/preview/render'
const c = {
  ...idle,
  encoders: ['libx264', 'h264_amf'],
  runtime: { h264_amf: 'supported', h264_qsv: 'failed', h264_nvenc: 'driver' }
}
test('GPU selection requires runtime verification and compatible pixels', () => {
  const o = options.parse({ device: 'auto' })
  expect(encoder(o, c)).toBe('h264_amf')
  expect(encoder({ ...o, device: 'cpu' }, c)).toBe('libx264')
  expect(encoder({ ...o, quality: 'lossless' }, c)).toBe('libx264')
  expect(encoder({ ...o, pixel: 'yuv422p10le' }, c)).toBe('libx264')
  expect(() => encoder({ ...o, device: 'qsv' }, c)).toThrow('hardware')
  expect(pickEncoder(o, { ...c, runtime: {} }, 'h264').hardware).toBe(false)
  expect(
    encoder(o, {
      ...c,
      tests: {
        h264_amf: {
          testedAt: 0,
          width: 1920,
          height: 1080,
          fps: 30,
          elapsedMs: 1,
          frames: 4,
          verified: false
        }
      }
    })
  ).toBe('libx264')
  expect(videoArgs(o, 'h264_amf')).toEqual(expect.arrayContaining(['-quality', 'balanced', '-rc', 'cqp']))
  expect(videoArgs(o, 'h264_nvenc')).toContain('-cq')
  expect(videoArgs(o, 'h264_qsv')).toContain('-global_quality')
  expect(() => videoArgs({ ...o, quality: 'bitrate', max: 1 }, 'h264_amf')).toThrow()
})
test('legacy profiles keep CPU, fallback policy and bounded budgets', () => {
  expect(prefs.parse({}).device).toBe('cpu')
  expect(prefs.parse({ cpuFallback: false }).cpuFallback).toBe(false)
  expect(prefs.safeParse({ stillMB: 2048 }).success).toBe(false)
  expect(prefs.safeParse({ decodeMode: 'other' }).success).toBe(false)
  expect([10, 1024, 2048, 8000].map((n) => pressure(n, 16384))).toEqual([
    'critical',
    'high',
    'elevated',
    'normal'
  ])
  expect([10, 1024, 2048, 8000].map((n) => concurrency(4, n, 16384))).toEqual([1, 1, 2, 4])
})
test('adaptive quality hysteresis and three quarters', () => {
  const q = new QualityController()
  expect(q.sample(0.3, 5000)).toBe(2)
  expect(q.sample(0.2, 5100)).toBe(2)
  for (const t of [6000, 7000, 8000, 9000]) q.sample(1, t)
  expect(q.divisor).toBe(1)
  expect(resolution(3840, 2160, 4 / 3)).toEqual([2880, 1620])
})
test('bounded SDR RGB still reuse checks the whole PNG; alpha keeps FFmpeg', async () => {
  const d = mkdtempSync(join(tmpdir(), 'bara-stills-')),
    path = join(d, 'sample.png')
  const s = createCanvas(16, 16),
    ctx = s.getContext('2d')
  const pool = new StillPool(1024)
  writeFileSync(path, s.toBuffer('image/png'))
  expect(await pool.load('alpha', path, 16, 16)).toBeUndefined()
  ctx.fillStyle = '#1244a0'
  ctx.fillRect(0, 0, 16, 16)
  const b = s.toBuffer('image/png')
  writeFileSync(path, b)
  expect(plainPng(b, 16, 16)).toBe(true)
  expect(plainPng(b, 12, 16)).toBe(false)
  b[49] ^= 1
  expect(plainPng(b, 16, 16)).toBe(false)
  const pixels = await pool.load('1', path, 16, 16)
  expect(Array.from(pixels!.slice(0, 4))).toEqual([18, 68, 160, 255])
  expect(await pool.load('1', path, 16, 16)).toBe(pixels)
  await pool.load('2', path, 16, 16)
  expect(pool.bytes).toBe(1024)
  expect(pool.hits).toBe(1)
  pool.clear()
  expect(pool.bytes).toBe(0)
})
const ff = resolve('resources/ffmpeg/win32-x64/ffmpeg.exe')
test.skipIf(!existsSync(ff))(
  'compare native PNG to raw FFmpeg bytes before reusing',
  async () => {
    const root = 'test-output/Phase50'
    const files = ['TechData/TechData', 'BARA_CAREER_TOP10_QA/BARA_CAREER_TOP10_QA']
    const pool = new StillPool(16 * 1024 ** 2)
    for (const f of files) {
      const path = join(root, f + '.barastudio')
      if (!existsSync(path)) continue
      const { project: p } = JSON.parse(readFileSync(path, 'utf8'))
      const image = p.mediaAssets.find((a: { type: string }) => a.type === 'image')
      const result = await pool.load(f, image.absolutePath, image.metadata.width, image.metadata.height)
      expect(result).toBeDefined()
      const ref = execFileSync(
        ff,
        [
          '-v',
          'error',
          '-i',
          image.absolutePath,
          '-frames:v',
          '1',
          '-f',
          'rawvideo',
          '-pix_fmt',
          'rgba',
          '-'
        ],
        { windowsHide: true, maxBuffer: 33554432 }
      )
      expect(ref.equals(Buffer.from(result!))).toBe(true)
    }
  },
  90000
)
test.each([100, 500, 1000, 5000])('Korean caption indexed seeks %i', (n) => {
  const cues = Array.from({ length: n }, (_, i) => makeCue('track', '장면 ' + i, i * 30, i * 30 + 30))
  const index = indexOfCues(cues),
    start = performance.now()
  for (let i = 0; i < 10000; i++) {
    const k = (i * 347) % n
    if (index.at(k * 30 + 29)[0] !== cues[k]) throw Error('cue')
  }
  expect(index.at(n * 30)).toHaveLength(0)
  console.log('CAPTION51', n, performance.now() - start)
})

import { freshGrade } from '../../src/shared/color/model'
import { finish } from '../../src/shared/color/spatial'
import { mapPixels, conversion, processPixels } from '../../src/shared/color/pipeline'
import { correction } from '../../src/shared/color/correction'
test.each([0, 0.023, 0.2, 1])('rectangular pointwise grade preserves feather and alpha %f', (feather) => {
  const g = freshGrade('test')
  g.mask = {
    kind: 'rectangle',
    x: 0.33,
    y: 0.62,
    w: 0.42,
    h: 0.51,
    feather,
    opacity: feather === 0 ? 1 : 0.78,
    reviewed: true,
    invert: false
  }
  g.basic.exposure = 0.42
  const raw = Uint8ClampedArray.from({ length: 143 * 97 * 4 }, (_, i) => (i * 17 + Math.floor(i / 4)) % 256)
  const expected = mapPixels(raw, correction(g, []), conversion(g, {}))
  finish(raw, expected, 143, 97, g, 0)
  expect(Buffer.from(processPixels(raw, 143, 97, [g], [], 0)).equals(Buffer.from(expected))).toBe(true)
})

test('GPU telemetry distinguishes unreported values from zero and converts system memory', () => {
  expect(
    parseCounters('{"gpu":101,"encode":null,"decode":0,"compute":-1,"dedicated":1048576}')
  ).toMatchObject({ gpu: 100, videoEncode: null, videoDecode: 0, compute: null, vramMiB: 1, sharedMiB: null })
})

test('measured seek latency and throughput never transfer across media revisions', () => {
  const a = mediaSchema.parse({
    id: 'clip',
    name: 'sample',
    type: 'video',
    originalName: 'a',
    absolutePath: 'clip.mp4',
    relativePath: '',
    folderId: null,
    bytes: 13,
    modifiedAt: new Date().toISOString()
  })
  const obs = new ObservationsByMedia()
  obs.seek(a, 32)
  obs.seek(a, 68)
  obs.seek(a, Number.NaN)
  obs.playback(a, 30, 29, 4.3, 2)
  expect(obs.get(a)).toMatchObject({
    seeks: 2,
    averageSeekLatency: 50,
    previewPerformance: 30,
    decodePerformance: 29
  })
  expect(obs.get({ ...a, bytes: 14 }).averageSeekLatency).toBeNull()
  expect(obs.get({ ...a, streams: { a: 0, v: 1 } }).previewPerformance).toBeNull()
})
