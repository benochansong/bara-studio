import { dialog, type BrowserWindow } from 'electron'
import { basename, dirname, extname } from 'node:path'
import { open } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { localPath, safeDirectory } from '../services/files'
import { readDocument } from '../ai/scriptDocuments'
import { loadData } from '../../shared/visualization/import'
import { type Reply } from '../../shared/oneclick/ipc'
export function slides(data: Uint8Array) {
  let size = 0,
    count = 0
  const entries = unzipSync(data, {
    filter: (f) => {
      if (!/^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/.test(f.name)) return false
      size += f.originalSize
      if (++count > 600 || size > 6000000) throw Error('limit')
      return true
    }
  })
  const pages = Object.keys(entries)
    .filter((p) => p.startsWith('ppt/slides/'))
    .sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]))
  if (!pages.length) throw Error('invalid')
  const xml = (name: string) => {
    const bytes = entries[name]
    if (!bytes) return ''
    const v = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    if (/<!DOCTYPE|<!ENTITY/i.test(v) || v.length > 6000000) throw Error('invalid')
    return v
  }
  return JSON.stringify(pages.map((p) => [xml(p), xml(p.replace('slides/slide', 'notesSlides/notesSlide'))]))
}
export async function documentFile(win: BrowserWindow, data: boolean, ko: boolean): Promise<Reply> {
  const extensions = data ? ['csv', 'tsv', 'xlsx', 'json'] : ['txt', 'md', 'pdf', 'docx', 'pptx']
  const result = await dialog.showOpenDialog(win, {
    properties: ['openFile'],
    filters: [{ name: ko ? '제작 자료' : 'Production sources', extensions }]
  })
  if (result.canceled) return {}
  const path = result.filePaths[0],
    type = extname(path).slice(1).toLowerCase(),
    name = basename(path)
  if (!extensions.includes(type) || !localPath(path)) throw Error('access')
  await safeDirectory(dirname(path))
  if (type === 'docx' || type === 'pdf') return { file: { name, type, body: await readDocument(path, type) } }
  const f = await open(path, 'r')
  try {
    const s = await f.stat()
    if (!s.isFile() || s.size > 12582912) throw Error('limit')
    const bytes = Buffer.alloc(s.size)
    if ((await f.read(bytes)).bytesRead !== s.size) throw Error('invalid')
    if (data) {
      const t = loadData({ name, bytes, encoding: '', delimiter: '', path: '', property: '' })
      const rows = t.sheets[0]?.rows ?? (t.data && [t.data.columns.map((c) => c.name), ...t.data.rows])
      if (!rows || t.sheets[0]?.uncached) throw Error('data')
      const body = rows.map((row) => row.map((v) => '"' + v.replaceAll('"', '""') + '"').join(',')).join('\n')
      if (body.length > 1000000) throw Error('limit')
      return { file: { name, type, body } }
    }
    const body = type === 'pptx' ? slides(bytes) : new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return { file: { name, type, body } }
  } finally {
    await f.close()
  }
}
