import { dialog, app, type BrowserWindow } from 'electron'
import { basename, dirname, extname, join } from 'node:path'
import { open } from 'node:fs/promises'
import { imageSize } from 'image-size'
import { z } from 'zod'
import { validName } from '../../shared/project'
import { localPath, safeDirectory } from './files'

const request = z.object({
  format: z.enum(['png', 'jpg', 'webp']),
  frame: z.int().nonnegative(),
  bytes: z.instanceof(Uint8Array)
})
export async function snapshot(win: BrowserWindow, project: string, input: unknown) {
  const { format, frame, bytes } = request.parse(input)
  if (bytes.length > 128 * 1024 ** 2) throw Error('Size limit')
  const { width, height, type } = imageSize(bytes)
  if (type !== format || !width || !height || width * height > 64000000) throw Error('Invalid snapshot')
  let dir = app.getPath('pictures')
  if (project) {
    try {
      const exports = join(dirname(project), 'Exports')
      await safeDirectory(exports)
      await safeDirectory(join(exports, 'Snapshots'))
      dir = join(exports, 'Snapshots')
    } catch {
      /* Use Pictures when the project directory is read-only. */
    }
  }
  const name = 'BARA_Snapshot_' + String(frame).padStart(6, '0') + '.' + format
  const result = await dialog.showSaveDialog(win, {
    defaultPath: join(dir, name),
    filters: [{ name: format.toUpperCase(), extensions: [format] }]
  })
  if (result.canceled || !result.filePath) return 'cancelled' as const
  const target = result.filePath
  if (!localPath(target) || !validName(basename(target)) || extname(target).toLowerCase() !== '.' + format)
    throw Error('Invalid destination')
  await safeDirectory(dirname(target))
  const file = await open(target, 'wx')
  try {
    await file.writeFile(bytes)
    await file.sync()
  } finally {
    await file.close()
  }
  return 'saved' as const
}
