import { mkdtemp, readdir, rename, statfs } from 'node:fs/promises'
import { join } from 'node:path'
import { safeDirectory } from '../services/files'
import { run, Fault, restricted } from './runner'
export async function framesToPng(
  exe: string,
  movie: string,
  folder: string,
  expected: number,
  width: number,
  height: number,
  signal: AbortSignal
) {
  if (!Number.isSafeInteger(expected) || expected < 1 || width <= 0 || height <= 0) throw new Fault('invalid')
  await safeDirectory(folder)
  const disk = await statfs(folder)
  if (disk.bavail * disk.bsize < width * height * 4 * expected + 32 * 1024 * 1024) throw new Fault('diskFull')
  // Make FFmpeg interpret only the filename as a pattern. The destination can contain a percent sign.
  const partial = await mkdtemp(join(folder, 'BARA-Frames-'))
  await run(
    exe,
    [
      '-nostdin',
      '-n',
      '-v',
      'error',
      '-xerror',
      ...restricted,
      '-i',
      movie,
      '-map',
      '0:v:0',
      '-fps_mode',
      'passthrough',
      '-start_number',
      '1',
      '-c:v',
      'png',
      'Frame-%08d.png'
    ],
    { signal, cwd: partial }
  )
  const files = await readdir(partial)
  if (
    files.length !== expected ||
    files.sort().some((v, i) => v !== 'Frame-' + String(i + 1).padStart(8, '0') + '.png')
  )
    throw new Fault('verify')
  signal.throwIfAborted()
  const output = partial + '-PNG'
  await rename(partial, output)
  return output
}
