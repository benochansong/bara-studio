import { dialog, type BrowserWindow } from 'electron'
import { writeFile, lstat, readFile } from 'node:fs/promises'
import { libraryEntry } from '../../shared/animation/presets'
export async function motionPreset(win: BrowserWindow, input: unknown) {
  const filters = [{ name: 'BARA STUDIO', extensions: ['json'] }]
  try {
    if (input === null) {
      const { filePaths, canceled } = await dialog.showOpenDialog(win, { filters, properties: ['openFile'] })
      if (canceled) return 'cancelled'
      const f = filePaths[0],
        s = await lstat(f)
      if (!s.isFile() || s.size > 2000000 || !f.toLowerCase().endsWith('.json')) return 'failed'
      return libraryEntry.parse(JSON.parse(await readFile(f, 'utf8')))
    }
    const data = JSON.stringify(libraryEntry.parse(input))
    if (Buffer.byteLength(data) > 2000000) return 'failed'
    const { filePath, canceled } = await dialog.showSaveDialog(win, {
      filters,
      defaultPath: 'BARA-Motion.json'
    })
    if (!filePath || canceled) return 'cancelled'
    if (!filePath.toLowerCase().endsWith('.json')) return 'failed'
    await writeFile(filePath, data, { flag: 'wx' })
    return 'saved'
  } catch {
    return 'failed'
  }
}
