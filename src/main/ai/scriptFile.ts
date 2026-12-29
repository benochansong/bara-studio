import { dialog, type BrowserWindow } from 'electron'
import { extname } from 'node:path'
import type { z } from 'zod'
import { docx, pdf, writeBinary, readDocument } from './scriptDocuments'
import { formats, type fileQuery } from '../../shared/script/files'
import { atomic, bounded } from '../services/files'
import { guard } from './security'

export async function scriptFile(win: BrowserWindow, q: z.infer<typeof fileQuery>) {
  if (q.format) {
    if (!q.text?.trim()) throw Error('invalid')
    guard(q.text, 6000000)
    const ext = q.format
    const file = await dialog.showSaveDialog(win, {
      defaultPath: 'Script.' + ext,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
    })
    if (file.canceled || !file.filePath) return {}
    if (extname(file.filePath).toLowerCase() !== '.' + ext) throw Error('invalid')
    if (ext === 'docx' || ext === 'pdf') {
      if (q.text.length > 500000) throw Error('size')
      const data = ext === 'docx' ? docx(q.text) : await pdf(q.text)
      await writeBinary(file.filePath, data)
      return { saved: true }
    }
    await atomic(file.filePath, q.text, (v) => (ext === 'json' ? JSON.parse(v) : v), true)
    return { saved: true }
  }
  const file = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: 'Script', extensions: [...formats.options] }]
  })
  if (file.canceled) return {}
  const path = file.filePaths[0],
    id = formats.parse(extname(path).slice(1).toLowerCase())
  if (id === 'pdf' || id === 'docx') return { file: { id, text: await readDocument(path, id) } }
  const text = await bounded(path, 6000000)
  guard(text, 6000000)
  return { file: { id, text } }
}
