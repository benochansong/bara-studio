import { test, expect } from 'vitest'
import { resolve, join } from 'node:path'
import { stat, readFile, mkdtemp } from 'node:fs/promises'
import { ff } from './ttsRun'
import { run } from '../src/main/engine/runner'
import { extract } from '../src/main/speech/extract'
import { worker } from '../src/main/speech/runtime'
import { Models } from '../src/main/speech/models'
import { balanced } from '../src/shared/speech/model'
import { newProject } from '../src/shared/project'
test('Real FFmpeg files, no audio, VAD, worker cancellation and cache invalidation', async () => {
  const dir = await mkdtemp(resolve('.tools/speech/formats-')),
    fp = ff.replace('ffmpeg.exe', 'ffprobe.exe')
  const m = new Models(resolve('.'), dir),
    signal = new AbortController().signal
  const source = resolve('test-output/BARA_SPEECH_RECOGNITION_DEMO/Exports/BARA_SPEECH_RECOGNITION_DEMO.mp4')
  const { settings } = newProject()
  const data = {
    settings,
    projectId: 'demo',
    revision: '1',
    source: { kind: 'media' as const, id: 'source', from: 0, to: 3, offset: 0 },
    items: [],
    options: balanced,
    force: false
  }
  async function wav(path: string) {
    const dest = await mkdtemp(join(dir, 'out-'))
    return extract(
      data,
      async () => ({ path, revision: '1' }),
      dest,
      ff,
      fp,
      signal,
      () => {}
    )
  }
  const formats = [
    ['mp4', 'aac', 'mpeg4'],
    ['mov', 'aac', 'mpeg4'],
    ['mkv', 'aac', 'mpeg4'],
    ['avi', 'mp3', 'mpeg4'],
    ['webm', 'libopus', 'libvpx-vp9'],
    ['mp3', 'libmp3lame'],
    ['wav', 'pcm_s16le'],
    ['aac', 'aac'],
    ['flac', 'flac'],
    ['m4a', 'aac'],
    ['ogg', 'libopus']
  ]
  for (const [ext, codec, v] of formats) {
    const path = join(dir, 'clip.' + ext)
    await run(ff, [
      '-v',
      'error',
      '-nostdin',
      '-i',
      source,
      '-t',
      '3',
      ...(v ? ['-vf', 'scale=160:90', '-c:v', v] : ['-vn']),
      '-c:a',
      codec,
      path
    ])
    const b = await readFile(await wav(path))
    expect([b.readUInt16LE(22), b.readUInt32LE(24), b.readUInt16LE(34)]).toEqual([1, 16000, 16])
    expect(b.length).toBeGreaterThan(92000)
  }
  const mute = join(dir, 'mute.mp4')
  await run(ff, ['-v', 'error', '-nostdin', '-i', source, '-t', '1', '-an', '-c:v', 'copy', mute])
  await expect(wav(mute)).rejects.toThrow('audio')
  const model = await m.lookup('small')
  expect((await m.lookup('medium')).info.installed).toBe(false)
  expect(model.info.installed).toBe(true)
  const silent = join(dir, 'silent.wav')
  await run(ff, [
    '-v',
    'error',
    '-nostdin',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=16000:cl=mono',
    '-t',
    '2',
    silent
  ])
  const q = {
    op: 'run',
    root: model.info.root,
    identity: model.identity,
    input: silent,
    options: balanced,
    mapping: '1',
    cache: dir
  }
  const request = (v: object) => worker(resolve('.'), v, signal).then((r) => r.result)
  expect(await request(q)).toMatchObject({ parts: [], spans: [], metrics: { hits: 0 } })
  expect(await request(q)).toMatchObject({ parts: [], metrics: { hits: 1 } })
  expect(await request({ ...q, mapping: '2' })).toMatchObject({ parts: [], metrics: { hits: 0 } })
  const c = new AbortController(),
    pending = worker(resolve('.'), q, c.signal)
  c.abort()
  await expect(pending).rejects.toThrow('cancel')
  expect((await stat(source)).size).toBeGreaterThan(0)
}, 480000)
