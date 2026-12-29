import { stat, open } from 'node:fs/promises'
import { join } from 'node:path'
import { run, restricted } from '../engine/runner'
import { probe, selectStream } from '../engine/probe'
import { waveInfo } from '../audio/wav'
import { BufferPool, mixBlock, type Channel } from '../audio/mix'
import { MixerEngine } from '../../shared/mixer/engine'
import { wavHeader } from '../time/audio'
import { isSound } from '../../shared/audio/model'
import type { Payload } from '../../shared/speech/ipc'
export type Resolve = (id: string) => Promise<{ path: string; revision: string }>
export const direct = (q: Payload) => ['media', 'recording', 'voice'].includes(q.source.kind)
export async function extract(
  q: Payload,
  resolve: Resolve,
  dir: string,
  ff: string,
  fp: string,
  signal: AbortSignal,
  progress: (done: number) => void
) {
  const { source: s, settings } = q,
    hz = settings.sampleRate,
    duration = s.to - s.from,
    path = join(dir, 'input.wav')
  const input = join(dir, 'mix.wav'),
    files = new Map<string, Promise<Awaited<ReturnType<typeof inspect>>>>()
  async function inspect(id: string) {
    const { path, revision } = await resolve(id)
    const file = await stat(path)
    const data = (await waveInfo(path)) ?? (await probe(fp, path, signal))
    return { path, revision: JSON.stringify([revision, file.size, file.mtimeMs]), data }
  }
  let args: string[]
  if (direct(q)) {
    const { path: src, data } = await inspect(s.id)
    const stream = selectStream(data, 'audio', -1)
    if (!stream) throw Error('audio')
    args = ['-ss', String(s.from), '-i', src, '-map', '0:' + stream.index, '-t', String(duration)]
  } else {
    const channels: Channel[] = []
    for (const { clip, track } of q.items) {
      signal.throwIfAborted()
      if (
        !isSound(clip) ||
        track.id !== clip.trackId ||
        clip.audio.muted ||
        !clip.enabled ||
        track.enabled === false ||
        (!q.board && track.muted) ||
        clip.holdSeconds !== undefined ||
        clip.remap?.audio === 'mute'
      )
        continue
      if (!files.has(clip.assetId)) files.set(clip.assetId, inspect(clip.assetId))
      const { path, revision, data } = await files.get(clip.assetId)!
      const stream = selectStream(data, 'audio', clip.streams?.a ?? -1)
      if (!stream) throw Error('audio')
      channels.push({
        clip,
        track,
        source: {
          path,
          revision,
          stream: stream.index,
          mono: stream.channels === 1,
          duration: stream.duration ?? data.duration ?? undefined
        }
      })
    }
    if (!channels.length) throw Error('audio')
    const first = Math.round(s.from * hz),
      end = Math.round(s.to * hz)
    if (end - first > 530000000 || end <= first) throw Error('range')
    const mixer = q.board ? new MixerEngine(q.board, hz, {}) : undefined
    const req = { ff, signal, hz, clock: settings, pool: new BufferPool(), mixer }
    const file = await open(input, 'wx')
    try {
      await file.writeFile(wavHeader(end - first, hz))
      for (let n = mixer?.warmStart(first) ?? first; n < first; n += hz)
        await mixBlock(req, channels, n, Math.min(first - n, hz))
      for (let n = first; n < end; n += hz) {
        signal.throwIfAborted()
        const block = await mixBlock(req, channels, n, Math.min(end - n, hz))
        await file.writeFile(Buffer.from(block.buffer, block.byteOffset, block.byteLength))
        progress((n - first) / hz)
      }
    } finally {
      await file.close()
    }
    args = ['-i', input, '-map', '0:a:0']
  }
  await run(
    ff,
    [
      '-nostdin',
      '-v',
      'error',
      '-n',
      ...restricted,
      ...args,
      '-vn',
      '-ar',
      '16000',
      '-ac',
      '1',
      '-c:a',
      'pcm_s16le',
      path
    ],
    { timeout: 1800000, signal }
  )
  if ((await stat(path)).size < 82) throw Error('audio')
  return path
}
