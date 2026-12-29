import { join } from 'node:path'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { inspectMedia } from '../media/analysis'
import { probe, selectStream } from '../engine/probe'
import { run, flags, restricted } from '../engine/runner'
import type { Capabilities } from '../../shared/engine'

// Only generated, fixed-size fixtures enter this test. No user media is opened.
export async function checkFile(c: Capabilities, render: boolean, signal: AbortSignal) {
  if (!c.ffmpeg || !c.ffprobe) return 'setup'
  const dir = await mkdtemp(join(tmpdir(), 'bara-check-'))
  try {
    const file = join(dir, render ? 'test.mp4' : 'test.wav')
    const src = ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']
    if (render)
      src.push(
        '-f',
        'lavfi',
        '-i',
        'testsrc2=size=320x180:rate=30',
        '-c:v',
        'libx264',
        '-threads',
        '2',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac'
      )
    await run(c.ffmpeg.path, [...flags, ...src, '-t', '1', file], { timeout: 30000, signal })
    const m = await inspectMedia(file),
      metadata = await probe(c.ffprobe.path, file, signal)
    if (
      m.type !== (render ? 'video' : 'audio') ||
      selectStream(metadata, 'audio')?.sample !== 48000 ||
      !metadata.duration ||
      Math.abs(metadata.duration - 1) > 0.05
    )
      return 'error'
    if (render && selectStream(metadata, 'video')?.width !== 320) return 'error'
    await run(c.ffmpeg.path, [...flags, '-xerror', ...restricted, '-i', file, '-f', 'null', '-'], {
      timeout: 30000,
      signal
    })
    return 'ready'
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 })
  }
}
