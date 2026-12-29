import { mkdir, open, readFile, stat, writeFile } from 'node:fs/promises'
import { createHash, randomUUID } from 'node:crypto'
import { basename, extname, join } from 'node:path'
import { type Asset, asset, formats } from '../../shared/research/model'
import { z } from 'zod'
export const hash = (v: Buffer) => createHash('sha256').update(v).digest('hex')
export async function boundedFile(file: string) {
  const h = await open(file, 'r')
  try {
    const s = await h.stat()
    if (!s.isFile() || !s.size || s.size > 16000000) throw Error('size')
    const data = Buffer.alloc(s.size)
    for (let n = 0; n < s.size;) {
      const r = await h.read(data, n, s.size - n, n)
      if (!r.bytesRead) throw Error('invalid')
      n += r.bytesRead
    }
    return data
  } finally {
    await h.close()
  }
}
export function detect(data: Buffer, ext: string) {
  const type = z.enum(formats).parse(ext === 'jpeg' ? 'jpg' : ext === 'htm' ? 'html' : ext)
  const signature = data.subarray(0, 8).toString('hex')
  const other = signature.startsWith('255044462d')
    ? 'pdf'
    : signature.startsWith('89504e470d0a1a0a')
      ? 'png'
      : signature.startsWith('ffd8ff')
        ? 'jpg'
        : signature.startsWith('504b0304')
          ? 'zip'
          : 'text'
  if (
    other !==
    (['xlsx', 'hwpx', 'docx'].includes(type) ? 'zip' : ['png', 'jpg', 'pdf'].includes(type) ? type : 'text')
  )
    throw Error('invalid')
  if (other === 'text' && (data.includes(0) || signature.startsWith('4d5a90'))) throw Error('invalid')
  return type
}
export class Archive {
  constructor(readonly root: string) {}
  async store(name: string, ext: string, data: Buffer) {
    const a = asset.parse({
      key: randomUUID(),
      hash: hash(data),
      format: detect(data, ext),
      name: basename(name).slice(0, 500),
      at: Date.now()
    })
    await this.save(a, data)
    return a
  }
  async import(path: string) {
    return this.store(basename(path), extname(path).slice(1).toLowerCase(), await boundedFile(path))
  }
  async save(a: Asset, b: Buffer) {
    if (hash(b) !== a.hash) throw Error('invalid')
    await mkdir(this.root, { recursive: true })
    const file = join(this.root, a.key + '.bin')
    try {
      await writeFile(file, b, { flag: 'wx' })
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
      await this.read(a)
    }
  }
  async read(a: Asset) {
    const b = await boundedFile(join(this.root, a.key + '.bin')).catch(() => {
      throw Error('missing')
    })
    if (hash(b) !== a.hash || detect(b, a.format) !== a.format) throw Error('stale')
    return b
  }
  async backup(folder: string, assets: Asset[]) {
    const dest = new Archive(join(folder, 'BARA-Research-' + randomUUID()))
    for (const a of assets) await dest.save(a, await this.read(a))
    await writeFile(join(dest.root, 'library.json'), JSON.stringify(assets), { flag: 'wx' })
  }
  async restore(file: string) {
    if ((await stat(file)).size > 3000000) throw Error('size')
    const assets = z
      .array(asset)
      .max(1500)
      .parse(JSON.parse(await readFile(file, 'utf8')))
    const other = new Archive(join(file, '..'))
    for (const a of assets) await this.save(a, await other.read(a))
    return assets.length
  }
}
