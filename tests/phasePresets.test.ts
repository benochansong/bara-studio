import { test, expect } from 'vitest'
import { mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { decode } from '../src/main/services/files'
import { renderPresets } from '../src/shared/renderPresets'
import { example, type Spec } from './examplePipeline'
import { probe } from '../src/main/engine/probe'
test('Render actual preset values and verify output dimensions, rate and codec', async () => {
  const p = decode(
    readFileSync(resolve('test-output/Production_Demo_03M/Production_Demo_03M.barastudio'), 'utf8')
  )
  const rows = renderPresets(p.settings)
  const id = 'Phase3_Presets',
    root = resolve('test-output', id)
  mkdirSync(join(root, 'Media'), { recursive: true })
  const names = [
    'YouTube Full HD',
    'YouTube Full HD 60',
    'YouTube 4K',
    'YouTube Shorts',
    'Preview Draft',
    'Audio Master'
  ]
  const spec: Spec = names.map((k) => [k, rows.get(k)!, 90])
  await example(
    id,
    () => {},
    spec,
    false,
    () => p
  )
  for (const [name, opt] of spec) {
    const streams = (
      await probe(
        resolve('resources/ffmpeg/win32-x64/ffprobe.exe'),
        join(root, 'Exports', name + '.' + opt.format)
      )
    ).streams
    const a = streams.find((x) => x.type === 'audio')!
    expect([a.sample, a.channels, a.codec]).toEqual([48000, 2, opt.format === 'wav' ? 'pcm_s24le' : 'aac'])
    if (opt.format === 'wav') continue
    const v = streams.find((x) => x.type === 'video')!
    expect([v.width, v.height, v.codec, v.average, v.frames]).toEqual([
      opt.width,
      opt.height,
      'h264',
      opt.fps + '/1',
      3 * Number(opt.fps)
    ])
  }
}, 1800000)
