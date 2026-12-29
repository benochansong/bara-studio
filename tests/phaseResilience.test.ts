import { test, expect } from 'vitest'
import { join, resolve } from 'node:path'
import { mkdtemp, readFile, readdir, rename, writeFile, mkdir } from 'node:fs/promises'
import { worker } from '../src/main/speech/runtime'
import { run } from '../src/main/engine/runner'
import { balanced, workerResult } from '../src/shared/speech/model'
import { setup, ff } from './ttsRun'
import { empty, current } from '../src/shared/tts/model'
import { segment } from '../src/shared/tts/script'
import { atomic, bounded, decode, encode } from '../src/main/services/files'
import { measureOutput } from '../src/main/mixer/measure'
import { active } from '../src/shared/project'
const dest = resolve('test-output/Phase3_Recovery')
test('Terminate real worker after one completed chunk and reuse verified chunks on restart', async () => {
  const home = resolve('.'),
    root = resolve('.tools/speech/models/small')
  const cache = await mkdtemp(resolve('.tools/speech/recover-')),
    input = join(cache, 'input.wav')
  await run(ff, [
    '-nostdin',
    '-v',
    'error',
    '-i',
    resolve('test-output/Production_Demo_03M/Exports/Narration.wav'),
    '-t',
    '75',
    '-ar',
    '16000',
    '-ac',
    '1',
    '-c:a',
    'pcm_s16le',
    input
  ])
  const signal = new AbortController().signal
  const { identity } = await worker(home, { op: 'verify', root }, signal)
  const c = new AbortController()
  const q = {
    op: 'run',
    root,
    identity,
    input,
    cache,
    options: { ...balanced, chunk: 60, language: 'ko' },
    mapping: 'isolated'
  }
  await expect(
    worker(home, q, c.signal, (p) => {
      if (p.stage === 'words' && p.index === 1) c.abort()
    })
  ).rejects.toThrow('cancel')
  const job = async () => workerResult.parse((await worker(home, q, signal)).result)
  const resumed = await job()
  expect(resumed.metrics).toMatchObject({ total: 2, hits: 1 })
  expect(resumed.parts.length).toBeGreaterThan(3)
  const repeat = await job()
  expect(repeat.metrics.hits).toBe(2)
  expect(repeat.parts).toEqual(resumed.parts)
  await mkdir(dest, { recursive: true })
  await writeFile(join(dest, 'Resume.json'), JSON.stringify([resumed.metrics, repeat.metrics], null, 2))
}, 480000)
test('Close a local TTS engine mid-request, reopen and keep the first take', async () => {
  const x = setup('Phase3_Recovery')
  const y = setup('Phase3_Recovery')
  try {
    const { ko } = await x.init()
    const d = segment(
      empty(ko),
      '진행 상황을 저장했습니다. 이 문장은 음성 합성이 끝나기 전에 작업을 중단합니다.'
    )
    await x.generate(d, 0, 1)
    const file = x.assets[1].absolutePath,
      first = await readFile(file)
    const pending = x.generate(d, 1, 2, true)
    const timer = setTimeout(() => x.engine.close(), 120)
    try {
      await expect(pending).rejects.toThrow()
    } finally {
      clearTimeout(timer)
    }
    expect(current(d.segments[1])).toBeFalsy()
    expect(await readFile(file)).toEqual(first)
    await y.init()
    await y.generate(d, 0, 1)
    expect(current(d.segments[0])?.cache).toBe(true)
    expect((await readdir(x.engine.cache)).filter((n) => n.startsWith('job-'))).toEqual([])
  } finally {
    x.engine.close()
    y.engine.close()
  }
}, 180000)
test('Save failure, disconnected volume, corrupt audio and invalid project leave approved edits intact', async () => {
  const dir = await mkdtemp(resolve('.tools/phase3-')),
    volume = join(dir, '외부 저장소'),
    file = join(volume, '편집본.barastudio')
  await mkdir(volume)
  const original = await bounded(resolve('test-output/Production_Demo_03M/Production_Demo_03M.barastudio'))
  const p = decode(original)
  active(p).transcript!.segments[0].status = 'approved'
  const saved = encode(p)
  await atomic(file, saved, decode, false)
  await expect(
    atomic(file, original, decode, true, async () => {
      throw Object.assign(Error('ENOSPC'), { code: 'ENOSPC' })
    })
  ).rejects.toThrow('ENOSPC')
  await expect(atomic(file, saved.slice(0, -15), decode, true)).rejects.toThrow()
  expect(await readdir(volume)).toEqual(['편집본.barastudio'])
  const detached = join(dir, 'detached')
  await rename(volume, detached)
  await expect(atomic(file, original, decode, true)).rejects.toThrow()
  await rename(detached, volume)
  expect(decode(await bounded(file))).toEqual(p)
  const damaged = join(dir, '손상된 오디오.wav')
  await writeFile(damaged, 'RIFF')
  await expect(measureOutput(ff, damaged, 48000, 2, 3, new AbortController().signal)).rejects.toThrow()
  expect(await bounded(file)).toEqual(saved)
}, 120000)
