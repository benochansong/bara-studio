import { dialog, type BrowserWindow } from 'electron'
import { join, extname } from 'node:path'
import { mkdir } from 'node:fs/promises'
import { bounded, readIndex, writeIndex, localPath, atomic } from '../services/files'
import { dictionary } from '../../shared/korean/model'
import { parseDictionary, serializeDictionary } from '../../shared/korean/dictionary'
import { digest } from '../../shared/duck/model'
import type { Reply, Query } from '../../shared/tts/ipc'
export async function dictionaryFile(
  win: BrowserWindow,
  root: string,
  q: Extract<Query, { op: 'getDictionary' | 'importDictionary' | 'saveDictionary' | 'exportDictionary' }>
): Promise<Reply> {
  const file = join(root, 'Pronunciation.json')
  if (q.op === 'getDictionary' || q.op === 'saveDictionary') {
    const entries = await readIndex(file, dictionary, [])
    if (q.op === 'getDictionary') return { entries }
    if (q.base !== digest(entries) || q.entries.some((x) => x.scope !== 'global')) throw Error('stale')
    await mkdir(root, { recursive: true })
    await writeIndex(file, q.entries)
    return { entries: q.entries }
  }
  if (q.op === 'exportDictionary') {
    const r = await dialog.showSaveDialog(win, {
      defaultPath: 'Pronunciation_Dictionary.' + q.format,
      filters: [{ name: 'Dictionary', extensions: [q.format] }]
    })
    if (r.canceled) return {}
    if (!r.filePath || !localPath(r.filePath) || extname(r.filePath).toLowerCase() !== '.' + q.format)
      throw Error('path')
    await atomic(
      r.filePath,
      serializeDictionary(q.entries, q.format),
      (v) => parseDictionary(v, q.format),
      false
    )
    return { path: r.filePath }
  }
  const r = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'Dictionary', extensions: ['json', 'csv', 'txt'] }]
  })
  if (r.canceled) return {}
  const path = r.filePaths[0],
    ext = extname(path).slice(1).toLowerCase()
  if (!localPath(path) || !['json', 'csv', 'txt'].includes(ext)) throw Error('path')
  return { entries: parseDictionary(await bounded(path, 8e6), ext) }
}
