import { dialog, type BrowserWindow } from 'electron'
import { lstat, readFile, writeFile } from 'node:fs/promises'
import { extname, dirname, join } from 'node:path'
import { loadImage } from '@napi-rs/canvas'
import { localPath, safeDirectory } from './files'
import { request, type Reply } from '../../shared/graphics/files'
import { profile, documentSchema } from '../../shared/graphics/model'
import { exportGraphic } from '../render/graphics'
import { extractPaths } from './graphicSvg'
import type { MediaAsset } from '../../shared/project'
let busy = false
export async function graphicFile(
  win: BrowserWindow,
  raw: unknown,
  lookup: (id: string) => Promise<{ asset: MediaAsset; path: string }>,
  ff?: string
): Promise<Reply> {
  if (busy) return 'failed'
  busy = true
  try {
    const q = request.parse(raw)
    if (q.op === 'open') {
      const ext = q.format === 'svg' ? 'svg' : 'json'
      const result = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'BARA', extensions: [ext] }]
      })
      if (result.canceled) return 'cancelled'
      const path = result.filePaths[0]
      if (!localPath(path) || extname(path).toLowerCase() !== '.' + ext) throw Error()
      const info = await lstat(path)
      if (!info.isFile() || info.size > 2000000) throw Error()
      const text = await readFile(path, 'utf8')
      if (ext === 'svg') return { paths: extractPaths(text) }
      return q.format === 'brand'
        ? { brand: profile.parse(JSON.parse(text)) }
        : { doc: documentSchema.parse(JSON.parse(text)) }
    }
    const ext = q.op === 'render' ? q.format : 'json'
    let file: string
    if (ext === 'sequence') {
      const response = await dialog.showOpenDialog(win, { properties: ['openDirectory'] })
      if (response.canceled) return 'cancelled'
      file = join(response.filePaths[0], 'BARA_' + Date.now())
    } else {
      const res = await dialog.showSaveDialog(win, {
        defaultPath: 'Graphics_Transparent.' + ext,
        filters: [{ name: 'BARA', extensions: [ext] }]
      })
      if (res.canceled) return 'cancelled'
      file = res.filePath!
      if (extname(file).toLowerCase() !== '.' + ext) throw Error()
    }
    if (!localPath(file)) throw Error()
    await safeDirectory(dirname(file))
    if (q.op !== 'render') {
      await writeFile(file, JSON.stringify(q.op === 'brand' ? q.brand : q.doc), { flag: 'wx' })
      return 'saved'
    }
    const assets = new Map<string, CanvasImageSource>()
    let pixels = 0
    for (const l of q.doc.layers)
      if (l.visible && l.asset && l.type === 'image' && !assets.has(l.asset)) {
        const { asset, path } = await lookup(l.asset)
        pixels += (asset.metadata.width ?? 0) * (asset.metadata.height ?? 0)
        if (
          asset.type !== 'image' ||
          asset.bytes > 32000000 ||
          pixels > 33554432 ||
          !/^\.(png|jpe?g|webp|bmp)$/i.test(extname(path))
        )
          throw Error('unsupported')
        assets.set(l.asset, (await loadImage(await readFile(path))) as unknown as CanvasImageSource)
      }
    await exportGraphic(q.doc, file, q.format, q.n, assets, ff)
    return 'saved'
  } catch (e) {
    return e instanceof Error && e.message === 'unsupported'
      ? 'unsupported'
      : (e as NodeJS.ErrnoException)?.code === 'EEXIST'
        ? 'exists'
        : 'failed'
  } finally {
    busy = false
  }
}
