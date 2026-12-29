import { writeFile, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { wavHeader } from '../../src/main/time/audio'
import { waveInfo, readWave } from '../../src/main/audio/wav'

test('PCM inspection and playback share exact stream layout', async () => {
  const file = join(tmpdir(), crypto.randomUUID() + '.wav')
  const b = Buffer.concat([wavHeader(2, 48000), Buffer.alloc(16)])
  b.writeFloatLE(-0.5, 44)
  b.writeFloatLE(0.25, 48)
  await writeFile(file, b, { flag: 'wx' })
  try {
    const info = await waveInfo(file)
    expect(info?.streams[0]).toMatchObject({
      index: 0,
      sample: 48000,
      channels: 2,
      duration: 2 / 48000,
      codec: 'pcm_f32le'
    })
    const signal = new AbortController().signal
    expect(await readWave(file, 0, 2, 48000, signal)).toEqual(Float32Array.from([-0.5, 0.25, 0, 0]))
    expect(await readWave(file, 0, 2, 44100, signal)).toBeUndefined()
  } finally {
    await unlink(file)
  }
})
test('truncated, inconsistent, compressed and multi-data wave files require the full probe', async () => {
  const file = join(tmpdir(), crypto.randomUUID() + '.wav')
  const b = Buffer.concat([wavHeader(1, 44100), Buffer.alloc(8)])
  await writeFile(file, b.subarray(0, -1), { flag: 'wx' })
  try {
    expect(await waveInfo(file)).toBeUndefined()
    for (const at of [20, 22, 28, 32, 34, 40]) {
      const invalid = Buffer.from(b)
      invalid.writeUInt16LE(7, at)
      await writeFile(file, invalid)
      expect(await waveInfo(file)).toBeUndefined()
    }
    const extra = Buffer.concat([b, b.subarray(36)])
    extra.writeUInt32LE(extra.length - 8, 4)
    await writeFile(file, extra)
    expect(await waveInfo(file)).toBeUndefined()
  } finally {
    await unlink(file)
  }
})
