import { execFileSync } from 'node:child_process'
import { writeFileSync, readFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { expect } from 'vitest'
import { decode, encode, rebase } from '../src/main/services/files'
import { type Project } from '../src/shared/project'
import { example } from './examplePipeline'
export const read59 = (path: string) =>
  decode(readFileSync(resolve('test-output', path + '.barastudio'), 'utf8'))
export function directory59(group: string) {
  const parent = resolve('qa-results/videos')
  mkdirSync(parent, { recursive: true })
  return mkdtempSync(join(parent, group + '-'))
}
export function run59(tool: string, args: string[]) {
  return execFileSync(resolve('resources/ffmpeg/win32-x64', tool + '.exe'), ['-v', 'error', ...args], {
    windowsHide: true,
    maxBuffer: 64000000
  })
}
export async function produce(
  parent: string,
  id: string,
  p: Project,
  frames: number,
  width = 1920,
  height = 1080
) {
  const dir = join(parent, id),
    file = join(dir, id + '.barastudio')
  mkdirSync(dir, { recursive: true })
  p.name = id
  const data = encode(rebase(p, file))
  writeFileSync(file, data, { flag: 'wx' })
  decode(readFileSync(file, 'utf8'))
  const began = Date.now()
  await example(
    id,
    () => {},
    [[id, { width, height, fps: '30', speed: 'veryfast', crf: 18 }, frames]],
    false,
    undefined,
    parent,
    { hardware: false }
  )
  const elapsedMs = Date.now() - began
  const out = join(dir, 'Exports', id + '.mp4')
  const { streams } = JSON.parse(
    run59('ffprobe', [
      '-count_frames',
      '-show_entries',
      'stream=codec_name,width,height,avg_frame_rate,nb_read_frames,sample_rate,channels,duration',
      '-of',
      'json',
      out
    ]).toString()
  )
  const summary = { id, elapsedMs, streams }
  console.log(JSON.stringify(summary))
  writeFileSync(join(dir, 'validation.json'), JSON.stringify(summary, null, 2))
  expect(streams[0]).toMatchObject({
    width,
    height,
    avg_frame_rate: '30/1',
    nb_read_frames: String(frames),
    codec_name: 'h264'
  })
  for (const n of [1, Math.floor(frames / 60), frames / 30 - 1])
    run59('ffmpeg', ['-ss', String(n), '-i', out, '-frames:v', '1', join(dir, 'Frame' + n + '.png')])
  return out
}
