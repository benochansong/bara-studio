import { z } from 'zod'
import { basename, join, extname } from 'node:path'
import fs, { link, unlink, rename, readFile, lstat, copyFile, constants } from 'node:fs/promises'
import { book, uid, type Book } from '../../shared/thumbnail/model'
import { bounded, safeDirectory, localPath } from '../services/files'
import { validate } from './frames'
import { decode, type Media } from './render'
const archive = z.strictObject({
  schemaVersion: z.literal(1),
  book,
  rasterAssets: z.array(z.strictObject({ id: z.uuid(), bytes: z.string().max(70000000) })).max(300)
})
const max = 260 * 1024 * 1024
export async function readImage(file: string) {
  const info = await lstat(file)
  if (!info.isFile() || info.size > 50 * 1024 * 1024) throw Error('size')
  const bytes = await readFile(file)
  validate(bytes)
  return bytes
}
export function serialize(b: Book, media: Media) {
  const value = book.parse(b)
  for (const a of value.assets) if (a.permission !== 'local') delete a.preview
  const rasterAssets = value.assets.flatMap((a) => {
    const bytes = media.get(a.id)
    return a.permission === 'local' && bytes ? [{ id: a.id, bytes: bytes.toString('base64') }] : []
  })
  const text = JSON.stringify({ schemaVersion: 1, book: value, rasterAssets })
  if (Buffer.byteLength(text) > max) throw Error('size')
  return text
}
export async function reopen(file: string) {
  if (!localPath(file) || (await lstat(file)).isSymbolicLink()) throw Error('access')
  const value = archive.parse(JSON.parse(await bounded(file, max))),
    media: Media = new Map()
  for (const a of value.rasterAssets) {
    const bytes = Buffer.from(a.bytes, 'base64')
    validate(bytes)
    if (!value.book.assets.some((v) => v.id === a.id) || media.has(a.id)) throw Error('image')
    const img = await decode(bytes),
      asset = value.book.assets.find((v) => v.id === a.id)!
    if (asset.width !== img.width || asset.height !== img.height) throw Error('image')
    media.set(a.id, bytes)
  }
  return { value: value.book, media }
}
export function clean(name: string) {
  const stem = basename(name)
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, '_')
    .trim()
    .slice(0, 96)
    .replace(/[. ]+$/, '')
  return /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem) ? '_' + stem : stem || 'Thumbnail'
}
export async function put(dir: string, name: string, data: string | Buffer, checkpoint = false) {
  await safeDirectory(dir)
  const tmp = join(dir, '.' + uid() + '.tmp'),
    ext = extname(name),
    base = clean(basename(name, ext))
  try {
    await fs.writeFile(tmp, data, { flag: 'wx' })
    if (!(await readFile(tmp)).equals(Buffer.from(data))) throw Error('verify')
    for (let i = 1; i <= 10000; i++) {
      const file = join(dir, base + (i > 1 ? '_' + String(i).padStart(2, '0') : '') + ext)
      if (checkpoint) {
        await rename(tmp, file)
        return file
      }
      try {
        try {
          await link(tmp, file)
        } catch (e) {
          if (!['EPERM', 'ENOSYS', 'ENOTSUP', 'EINVAL'].includes((e as NodeJS.ErrnoException).code || ''))
            throw e
          await copyFile(tmp, file, constants.COPYFILE_EXCL)
        }
        return file
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
      }
    }
    throw Error('name')
  } finally {
    await unlink(tmp).catch(() => {})
  }
}
