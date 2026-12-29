import { dialog, type BrowserWindow, nativeImage } from 'electron'
import { open, writeFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { probe, selectStream } from '../engine/probe'
import type { Lookup } from '../render/engine'
import { cameraStyle, request, type Reply } from '../../shared/color/files'
import { custom } from '../../shared/color/model'
import { parseCube } from '../../shared/color/lut'
import { describe } from '../../shared/color/space'
export async function colorFile(
  win: BrowserWindow,
  raw: unknown,
  lookup: Lookup,
  fp?: string
): Promise<Reply> {
  try {
    const q = request.parse(raw)
    if (q.op === 'openCamera') {
      const result = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'BARA Camera', extensions: ['json'] }]
      })
      if (result.canceled) return null
      const path = result.filePaths[0]
      if (extname(path).toLowerCase() !== '.json') throw Error()
      const file = await open(path, 'r')
      try {
        const s = await file.stat()
        if (!s.isFile() || s.size > 64000) throw Error('large')
        return { style: cameraStyle.parse(JSON.parse(await file.readFile('utf8'))) }
      } finally {
        await file.close()
      }
    }
    if (q.op === 'saveDepth' || q.op === 'saveCamera') {
      const ext = q.op === 'saveDepth' ? 'png' : 'json',
        result = await dialog.showSaveDialog(win, {
          defaultPath: 'BARA Camera.' + ext,
          filters: [{ name: 'BARA Camera', extensions: [ext] }]
        })
      if (result.canceled || !result.filePath) return null
      if (extname(result.filePath).toLowerCase() !== '.' + ext) throw Error()
      if (q.op === 'saveDepth') {
        const pixels = Buffer.from(q.grid, 'hex'),
          buf = Buffer.alloc(64 * 36 * 4)
        pixels.forEach((v, i) => {
          buf.fill(v, i * 4, i * 4 + 3)
          buf[i * 4 + 3] = 255
        })
        await writeFile(
          result.filePath,
          nativeImage.createFromBitmap(buf, { width: 64, height: 36 }).toPNG(),
          { flag: 'wx' }
        )
      } else await writeFile(result.filePath, JSON.stringify(q.style), { flag: 'wx' })
      return { saved: true }
    }
    if (q.op === 'info') {
      if (!fp) throw Error()
      const src = await lookup(q.id)
      const v = selectStream(await probe(fp, src.path), 'video')
      return { info: describe(v?.details ?? {}, true) }
    }
    if (q.op === 'open') {
      const extensions = q.kind === 'image' ? ['jpg', 'png', 'jpeg'] : [q.kind]
      const result = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'BARA Color', extensions }]
      })
      if (result.canceled) return null
      const path = result.filePaths[0],
        name = basename(path)
      if (!extensions.includes(extname(path).slice(1).toLowerCase())) throw Error()
      const file = await open(path, 'r')
      try {
        const s = await file.stat()
        if (!s.isFile() || s.size > 16e6 || !s.size) throw Error('large')
        const buf = Buffer.alloc(s.size)
        await file.read(buf)
        if (q.kind === 'image') {
          const im = nativeImage.createFromBuffer(buf)
          if (im.isEmpty()) throw Error()
          const { width, height } = im.getSize()
          return { name, image: im.resize(width >= height ? { width: 384 } : { height: 384 }).toDataURL() }
        }
        if (q.kind === 'cube') return { lut: parseCube(buf.toString(), name) }
        return { look: custom.parse(JSON.parse(buf.toString())) }
      } finally {
        await file.close()
      }
    }
    const cube = q.op === 'saveCube',
      ext = cube ? 'cube' : 'json'
    if (cube) parseCube(q.data)
    const result = await dialog.showSaveDialog(win, {
      defaultPath: 'BARA.' + ext,
      filters: [{ name: 'BARA Color', extensions: [ext] }]
    })
    if (result.canceled || !result.filePath) return null
    if (extname(result.filePath).toLowerCase() !== '.' + ext) throw Error()
    await writeFile(result.filePath, cube ? q.data : JSON.stringify(q.look), { flag: 'wx' })
    return { saved: true }
  } catch (e) {
    return { error: e instanceof Error && /^(large|cube\w+)$/.test(e.message) ? e.message : 'file' }
  }
}
