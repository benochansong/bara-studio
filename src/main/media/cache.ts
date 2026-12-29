import { join } from 'node:path'
import { unlink, stat, writeFile, mkdir } from 'node:fs/promises'
import { z } from 'zod'
import { writeIndex, readIndex } from '../services/files'
import { imageSize } from 'image-size'

const entry = z.object({ key: z.string().regex(/^[a-f0-9]{64}$/), size: z.int().positive() })
const schema = z.object({ items: z.array(entry), mb: z.int().min(16).max(8192) })
export class Cache {
  private data: z.infer<typeof schema> = { items: [], mb: 1024 }
  private tail = Promise.resolve()
  readonly path: string
  constructor(root: string) {
    this.path = join(root, 'MediaCache', 'v1')
  }
  private file(key: string) {
    return join(this.path, key + '.png')
  }
  private get index() {
    return join(this.path, 'index.json')
  }
  get info() {
    return { path: this.path, size: this.data.items.reduce((n, i) => n + i.size, 0), mb: this.data.mb }
  }
  async load() {
    await mkdir(this.path, { recursive: true })
    this.data = await readIndex(this.index, schema, this.data)
  }
  async find(key: string | null) {
    if (!key || !this.data.items.some((i) => i.key === key)) return null
    const path = this.file(key)
    try {
      return (await stat(path)).isFile() ? path : null
    } catch {
      return null
    }
  }
  update(change: 'clear' | number | { key: string; image: string }) {
    const task = this.tail.then(async () => {
      if (typeof change === 'number') this.data.mb = z.int().min(16).max(8192).parse(change)
      if (typeof change === 'object') {
        const key = entry.shape.key.parse(change.key)
        if (
          typeof change.image !== 'string' ||
          change.image.length > 600000 ||
          !change.image.startsWith('data:image/png;base64,')
        )
          throw Error('Invalid thumbnail')
        const bytes = Buffer.from(change.image.split(',')[1], 'base64')
        const { type, width, height } = imageSize(bytes)
        if (type !== 'png' || width > 320 || height > 180) throw Error('Thumbnail size')
        const known = this.data.items.find((i) => i.key === key)
        if (known) {
          await unlink(this.file(key)).catch(() => {})
          this.data.items = this.data.items.filter((i) => i !== known)
        }
        await writeFile(this.file(key), bytes, { flag: 'wx' })
        this.data.items.push({ key, size: bytes.length })
      }
      let bytes = this.info.size
      const max = change === 'clear' ? 0 : this.data.mb * 1024 * 1024
      while (bytes > max && this.data.items.length) {
        const oldest = this.data.items[0]
        await unlink(this.file(oldest.key)).catch((e) => {
          if (e.code !== 'ENOENT') throw e
        })
        this.data.items.shift()
        bytes -= oldest.size
      }
      await writeIndex(this.index, this.data)
      return this.info
    })
    this.tail = task.then(
      () => {},
      () => {}
    )
    return task
  }
}
