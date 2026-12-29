import { expect, test } from 'vitest'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { encode, rebase } from '../src/main/services/files'
import { example, type Spec } from './examplePipeline'
import { read59, run59, directory59 } from './validate59'
const parent = directory59('Formats')
const create = (id: string, source: string) => {
  const dir = join(parent, id)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, id + '.barastudio')
  writeFileSync(file, encode(rebase(read59(source), file)), { flag: 'wx' })
  return dir
}
const inspect = (path: string) =>
  JSON.parse(
    run59('ffprobe', [
      '-count_frames',
      '-show_entries',
      'stream=codec_name,width,height,avg_frame_rate,nb_read_frames,sample_rate,channels,duration,color_space,color_transfer,start_time',
      '-of',
      'json',
      path
    ]).toString()
  ).streams
test.each([
  ['Cinema', 1280, 720, '24', 'libx264', 'h264', 24],
  ['Fast', 2560, 1440, '60', 'libx264', 'h264', 60],
  ['NTSC', 1280, 720, '30000/1001', 'libx265', 'hevc', 30],
  ['AV1', 1280, 720, '24000/1001', 'libaom-av1', 'av1', 24]
] as const)(
  'one-second decoded output %s',
  async (id, width, height, fps, video, codec, frames) => {
    const dir = create(id, 'Studio57-FKKpUO/Kinetic')
    await example(
      id,
      () => {},
      [[id, { width, height, fps, video, speed: 'veryfast' }, 150, [], 120]],
      false,
      undefined,
      parent,
      { hardware: false }
    )
    const path = join(dir, 'Exports', id + '.mp4')
    const streams = inspect(path)
    writeFileSync(join(dir, 'checked.json'), JSON.stringify(streams, null, 2))
    expect(streams[0]).toMatchObject({
      width,
      height,
      codec_name: codec,
      nb_read_frames: String(frames),
      avg_frame_rate: fps.includes('/') ? fps : fps + '/1'
    })
    expect(streams[1]).toMatchObject({ codec_name: 'aac', sample_rate: '48000', channels: 2 })
  },
  450000
)
test('four post-pan PCM stems', async () => {
  const id = 'Stems'
  const dir = create(id, 'BARA_AUDIO_ROUTING_TEST/BARA_AUDIO_ROUTING_TEST')
  const tracks = ['A1', 'A2', 'A3', 'A4']
  const specs: Spec = tracks.map((x) => [
    x,
    { format: 'wav', audio: 'pcm_s24le', sample: 48000, channels: 2 },
    120,
    [],
    0,
    undefined,
    { mixerTap: { ids: [x], stage: 'postPan' } }
  ])
  await example(id, () => {}, specs, false, undefined, parent, { hardware: false })
  const results = tracks.map((track) => {
    const path = join(dir, 'Exports', track + '.wav')
    const [stream] = inspect(path)
    const bytes = run59('ffmpeg', ['-i', path, '-f', 'f32le', '-'])
    let peak = 0
    for (let n = 0; n < bytes.length; n += 4) peak = Math.max(peak, Math.abs(bytes.readFloatLE(n)))
    return { track, stream, peak, samples: bytes.length / 8 }
  })
  writeFileSync(join(dir, 'checked.json'), JSON.stringify(results, null, 2))
  for (const result of results) {
    expect(result.stream).toMatchObject({ codec_name: 'pcm_s24le', sample_rate: '48000', channels: 2 })
    expect(result.samples).toBe(192000)
    expect(result.peak).toBeGreaterThan(0)
    expect(result.peak).toBeLessThanOrEqual(1)
  }
}, 450000)
