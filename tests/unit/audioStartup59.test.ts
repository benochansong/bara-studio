import { test, expect, vi } from 'vitest'
import { resolve } from 'node:path'
import type { BrowserWindow } from 'electron'
import type { Engine } from '../../src/main/engine/service'
import { AudioService } from '../../src/main/audio/service'
vi.mock('electron', () => ({ dialog: {} }))
function setup() {
  let finish = () => {}
  const pending = new Promise<void>((done) => {
    finish = done
  })
  const engine = { caps: {}, ready: Promise.resolve(), initialDetection: pending }
  const inspect = vi.fn(async () => ({ path: resolve('tests/fixtures/tone.wav'), revision: '1' }))
  const service = new AudioService(resolve('qa-results/audio'), inspect)
  const handle = (q: unknown) => service.handle(q, engine as unknown as Engine, {} as BrowserWindow)
  const request = () => handle({ op: 'inspect', id: 'tone', token: 'test' })
  return { finish, engine, inspect, service, handle, request }
}
test('first playback request waits for a verified tool pair', async () => {
  const { finish, engine, inspect, request } = setup()
  const result = request()
  await Promise.resolve()
  expect(inspect).not.toHaveBeenCalled()
  engine.caps = {
    ffmpeg: { path: resolve('resources/ffmpeg/win32-x64/ffmpeg.exe') },
    ffprobe: { path: resolve('resources/ffmpeg/win32-x64/ffprobe.exe') }
  }
  finish()
  const reply = await result
  expect(reply.streams?.[0].channels).toBeGreaterThan(0)
  expect(inspect).toHaveBeenCalledTimes(1)
})
test.each(['cancel', 'reset'])(
  'can %s while detection is pending',
  async (op) => {
    const { request, handle, finish, inspect } = setup()
    const result = request()
    await handle(op === 'cancel' ? { op, token: 'test' } : { op })
    try {
      expect(await result).toMatchObject({ cancelled: true })
    } finally {
      finish()
    }
    expect(inspect).not.toHaveBeenCalled()
  },
  5000
)
test('a missing engine still reports a real error', async () => {
  const { request, finish, inspect } = setup()
  const result = request()
  finish()
  expect(await result).toMatchObject({ error: 'engine' })
  expect(inspect).not.toHaveBeenCalled()
})
