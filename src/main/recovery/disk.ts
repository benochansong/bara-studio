import { createHash, randomUUID } from 'node:crypto'
import { access, lstat, open, readdir, statfs, unlink, realpath, copyFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { atomic, bounded, safeDirectory, writeIndex, readIndex, localPath, keyOf } from '../services/files'
import { entry, type Entry, type Item, type Health } from '../../shared/recovery/model'

export const hash = (s: string) => createHash('sha256').update(s).digest('hex')
export const file = (root: string, id: string) => join(root, z.uuid().parse(id) + '.brp')
const flag = z.strictObject({ label: z.string().max(100), pinned: z.boolean(), ack: z.boolean() })
const side = (root: string, id: string) => join(root, z.uuid().parse(id) + '.note')
const pointer = z.strictObject({ dir: z.string().max(4096), token: z.uuid() })
export const mark = async (root: string, id: string, data: Partial<z.infer<typeof flag>>) => {
  await regular(file(root, id))
  const old = await notes(root, id)
  await writeIndex(side(root, id), flag.parse({ ...old, ...data }))
}
async function notes(root: string, id: string) {
  const path = side(root, id)
  try {
    await regular(path)
    return flag.parse(JSON.parse(await bounded(path, 4096)))
  } catch (error) {
    // An unreadable pin must never authorize pruning.
    return { label: '', pinned: (error as NodeJS.ErrnoException).code !== 'ENOENT', ack: false }
  }
}
export async function regular(path: string) {
  const s = await lstat(path)
  if (!s.isFile() || s.isSymbolicLink() || keyOf(await realpath(path)) !== keyOf(path)) throw Error('invalid')
  return s
}
export function pack(meta: Entry, payload: string) {
  const h = JSON.stringify(entry.parse(meta))
  if (Buffer.byteLength(h) > 126000) throw Error('invalid')
  return hash(h) + '\n' + h + '\n' + payload
}
export function header(data: string) {
  const p = data.indexOf('\n', 65)
  if (p < 66 || data[64] !== '\n' || p > 128000) throw Error('invalid')
  const h = data.slice(65, p)
  if (hash(h) !== data.slice(0, 64)) throw Error('invalid')
  return entry.parse(JSON.parse(h))
}
export function unpack(data: string) {
  const meta = header(data),
    body = data.slice(data.indexOf('\n', 65) + 1)
  if (hash(body) !== meta.checksum || Buffer.byteLength(body) !== meta.bytes) throw Error('invalid')
  return { meta, body: JSON.parse(body) }
}
export async function read(root: string, id: string) {
  const path = file(root, id)
  await regular(path)
  const data = unpack(await bounded(path))
  if (data.meta.id !== id) throw Error('invalid')
  return data
}
const pattern = /^[0-9a-f-]{36}\.brp$/
export async function scan(root: string, live: string[], unclean: string[]) {
  const items: Item[] = []
  let damaged = 0,
    temporary = 0,
    used = 0
  const files = await readdir(root)
  for (const name of files) {
    const p = join(root, name)
    if (/^\.bara-[a-f0-9-]{36}\.tmp$/.test(name)) {
      temporary++
      continue
    }
    if (!pattern.test(name)) continue
    try {
      const s = await regular(p)
      used += s.size
      const h = await open(p, 'r')
      let m: Entry
      try {
        const buf = Buffer.alloc(Math.min(128000, s.size))
        const { bytesRead } = await h.read(buf, 0, buf.length, 0)
        m = header(buf.toString('utf8', 0, bytesRead))
        if (m.id + '.brp' !== name || s.size !== buf.indexOf(10, 65) + 1 + m.bytes) throw Error('invalid')
      } finally {
        await h.close()
      }
      const { pinned, label, ack } = await notes(root, m.id)
      items.push({
        ...m,
        pinned,
        label,
        interrupted: !ack && unclean.includes(m.instance),
        live: live.includes(m.instance)
      })
    } catch {
      damaged++
    }
  }
  items.sort((a, b) => b.created - a.created || b.revision - a.revision || b.sequence - a.sequence)
  const present = new Set(items.map((x) => x.id))
  for (const i of items) if (i.base && !present.has(i.base)) i.broken = true
  const stats = await statfs(root)
  const health: Health = {
    root,
    free: stats.bavail * stats.bsize,
    used,
    temporary,
    damaged,
    writable: await access(root, constants.W_OK).then(
      () => true,
      () => false
    ),
    fallback: false,
    source: 'untitled'
  }
  return { items, health }
}
export async function location(home: string, localOnly = false) {
  const root = join(home, 'points')
  await safeDirectory(root)
  const custom = localOnly ? null : await readIndex(join(home, 'location.json'), pointer.nullable(), null)
  if (!custom) return { root, local: root, fallback: false }
  try {
    if (!localPath(custom.dir)) throw Error('invalid')
    const marker = join(custom.dir, 'identity')
    await regular(marker)
    if ((await bounded(marker, 256)) !== custom.token) throw Error('storage')
    return { root: custom.dir, local: root, fallback: false }
  } catch {
    return { root, local: root, fallback: true }
  }
}
export async function migrate(home: string, source: string, local: string, dest: string) {
  const token = randomUUID(),
    dir = join(dest, 'BARA-Recovery-' + token)
  await safeDirectory(dir)
  await atomic(join(dir, 'identity'), token, () => {}, false)
  for (const root of new Set([source, local])) {
    for (const name of await readdir(root)) {
      if (!pattern.test(name) && !/^[-a-f0-9]{36}\.note$/.test(name)) continue
      const src = join(root, name),
        dst = join(dir, name)
      await regular(src)
      const raw = await bounded(src)
      if (pattern.test(name)) unpack(raw)
      else flag.parse(JSON.parse(raw))
      try {
        await copyFile(src, dst, constants.COPYFILE_EXCL)
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
      }
      if ((await bounded(dst)) !== raw) throw Error('storage')
    }
  }
  await writeIndex(join(home, 'location.json'), { dir, token })
}
export async function drop(root: string, id: string) {
  await regular(file(root, id))
  await unlink(file(root, id))
  await unlink(side(root, id)).catch(() => {})
}
