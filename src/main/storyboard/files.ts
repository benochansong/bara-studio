import { archive } from '../visualPrompt/archive'
import { dialog, type BrowserWindow } from 'electron'
import { extname } from 'node:path'
import { readFile, stat } from 'node:fs/promises'
import { z } from 'zod'
import { xlsx } from '../services/sheet'
export { xlsx }
import type { storyboardFile } from '../../shared/storyboard/files'
import type { MediaSession } from '../media/session'
import { docx, pdf, writeBinary } from '../ai/scriptDocuments'
import { bounded } from '../services/files'
import { guard } from '../ai/security'
export async function files(win: BrowserWindow, q: z.infer<typeof storyboardFile>, media?: MediaSession) {
  if (!q.format) {
    const allowed = ['json', 'md', 'txt', 'srt', 'vtt']
    const f = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Storyboard', extensions: allowed }]
    })
    if (f.canceled) return {}
    const file = f.filePaths[0],
      id = extname(file).slice(1).toLowerCase()
    if (!allowed.includes(id)) throw Error('invalid')
    const text = await bounded(file, 15000000)
    guard(text, 15000000)
    return { file: { id, text } }
  }
  const ext = q.format === 'Markdown' ? 'md' : q.format.toLowerCase(),
    t = q.text
  if (!t?.trim()) throw Error('invalid')
  guard(t, 15000000)
  if (['pdf', 'docx'].includes(ext) && t.length > 1500000) throw Error('size')
  const file = await dialog.showSaveDialog(win, {
    defaultPath: (q.visual ? 'BARA_Visual_Prompts.' : 'Storyboard.') + ext,
    filters: [{ name: q.format, extensions: [ext] }]
  })
  if (file.canceled || !file.filePath) return {}
  if (extname(file.filePath).toLowerCase() !== '.' + ext) throw Error('invalid')
  const images = new Map<number, string>()
  let sum = 0
  if (ext === 'pdf' && media)
    for (const [i, id] of q.thumbs ?? []) {
      const source = await media.source(id),
        path = await media.cache.find(source.revision)
      if (!path) continue
      sum += (await stat(path)).size
      if (sum > 10000000) break
      const data = await readFile(path)
      if (data.toString('ascii', 1, 4) === 'PNG') images.set(i, data.toString('base64'))
    }
  if (q.visual && q.images?.length && ext === 'zip') {
    const decision = await dialog.showMessageBox(win, {
      type: 'warning',
      message: 'Include original reference images in ZIP? / 참조 이미지 원본을 ZIP에 넣을까요?',
      buttons: ['Cancel / 취소', 'Include / 포함'],
      cancelId: 0,
      defaultId: 0
    })
    if (decision.response !== 1) return {}
  }
  const data =
    ext === 'zip'
      ? await archive(t, media, q.visual ? q.images : [])
      : ext === 'pdf'
        ? await pdf(t, images)
        : ext === 'docx'
          ? docx(t)
          : ext === 'xlsx'
            ? xlsx(t)
            : Buffer.from(t)
  await writeBinary(file.filePath, data)
  return { saved: true }
}
