import { dialog, type BrowserWindow } from 'electron'
import { open, writeFile } from 'node:fs/promises'
import { basename, dirname, extname } from 'node:path'
import { safeDirectory, localPath } from './files'
import { xlsx } from './sheet'
import { query, csv, type DataReply } from '../../shared/visualization/files'
let active = false
export async function dataFile(win: BrowserWindow, raw: unknown): Promise<DataReply> {
  if (active) return 'failed'
  active = true
  try {
    const q = query.parse(raw)
    if (q.op === 'open') {
      const extensions = ['csv', 'tsv', 'xlsx', 'json', 'geojson']
      const r = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'BARA Data', extensions }]
      })
      if (r.canceled) return 'cancelled'
      const path = r.filePaths[0]
      if (!localPath(path) || !extensions.includes(extname(path).toLowerCase().slice(1))) throw Error()
      await safeDirectory(dirname(path))
      const f = await open(path, 'r')
      try {
        const s = await f.stat()
        if (!s.isFile() || s.size > 12 * 1024 * 1024) return 'limit'
        const bytes = new Uint8Array(s.size)
        let offset = 0
        while (offset < s.size) {
          const { bytesRead } = await f.read(bytes, offset, s.size - offset, offset)
          if (!bytesRead) throw Error()
          offset += bytesRead
        }
        return { bytes, name: basename(path) }
      } finally {
        await f.close()
      }
    }
    const r = await dialog.showSaveDialog(win, {
      defaultPath: 'BARA_Data.' + q.format,
      filters: [{ name: 'BARA Data', extensions: [q.format] }]
    })
    if (r.canceled) return 'cancelled'
    const path = r.filePath!
    if (!localPath(path) || extname(path).toLowerCase() !== '.' + q.format) throw Error()
    await safeDirectory(dirname(path))
    const d = q.data
    if (q.format === 'xlsx' && (d.rows.length > 49999 || d.columns.length > 26)) return 'limit'
    await writeFile(
      path,
      q.format === 'csv'
        ? csv(d)
        : q.format === 'xlsx'
          ? xlsx(JSON.stringify([d.columns.map((c) => c.name), ...d.rows]), 'Data')
          : JSON.stringify(d),
      { flag: 'wx' }
    )
    return 'saved'
  } catch {
    return 'failed'
  } finally {
    active = false
  }
}
