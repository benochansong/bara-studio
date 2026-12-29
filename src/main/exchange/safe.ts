import { createHash } from 'node:crypto'
import { open, lstat } from 'node:fs/promises'
import { localFile } from '../media/analysis'
import { inflateRawSync, crc32 } from 'node:zlib'
import { imageSize } from 'image-size'
import { parseFragment } from 'parse5'
export const digest = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex')
export const limit = 96 * 1024 * 1024
export const invalid = (issue = 'badSource'): never => {
  throw Error(issue)
}
export function checkSize(w: number, h: number) {
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 1 ||
    h < 1 ||
    w > 16384 ||
    h > 16384 ||
    w * h > 36_000_000
  )
    invalid('budget')
}
export async function stable(path: string, max = limit) {
  await localFile(path)
  const fd = await open(path, 'r')
  try {
    const before = await fd.stat()
    if (!before.isFile() || before.size > max || !before.size) invalid('budget')
    const data = Buffer.alloc(before.size)
    for (let offset = 0; offset < data.length;) {
      const { bytesRead } = await fd.read(data, offset, data.length - offset, offset)
      if (!bytesRead) invalid('writing')
      offset += bytesRead
    }
    const after = await lstat(path)
    if (after.size !== before.size || after.ino !== before.ino || after.mtimeMs !== before.mtimeMs)
      invalid('writing')
    return { data, modified: after.mtime.toISOString() }
  } finally {
    await fd.close()
  }
}
// Only contiguous, bounded ZIP32 entries. Never extract archive file names.
export function archive(b: Buffer) {
  const entries = new Map<string, Buffer>()
  const footer = b.length - 22
  if (footer < 0 || b.readUInt32LE(footer) !== 0x06054b50 || b.readUInt32LE(footer + 4) !== 0) invalid()
  const count = b.readUInt16LE(footer + 10)
  let cursor = b.readUInt32LE(footer + 16),
    offset = 0,
    total = 0
  const end = cursor
  if (count > 5200 || cursor + b.readUInt32LE(footer + 12) !== footer) invalid('budget')
  for (let i = 0; i < count; i++) {
    if (
      b.readUInt32LE(cursor) !== 0x02014b50 ||
      b.readUInt32LE(offset) !== 0x04034b50 ||
      b.readUInt32LE(cursor + 42) !== offset
    )
      invalid()
    const method = b.readUInt16LE(cursor + 10),
      packed = b.readUInt32LE(cursor + 20),
      size = b.readUInt32LE(cursor + 24)
    const n = b.readUInt16LE(cursor + 28)
    const key = b.toString('utf8', cursor + 46, cursor + 46 + n)
    if (
      !/^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(key) ||
      key.split('/').some((v) => /^\.+$/.test(v)) ||
      entries.has(key) ||
      n > 320 ||
      !n
    )
      invalid()
    if (
      b.readUInt16LE(cursor + 8) & ~2048 ||
      ![0, 8].includes(method) ||
      size > limit ||
      (total += size) > 160 * 1024 * 1024
    )
      invalid('budget')
    if (
      !b.subarray(cursor + 8, cursor + 30).equals(b.subarray(offset + 6, offset + 28)) ||
      b.toString('utf8', offset + 30, offset + 30 + n) !== key
    )
      invalid()
    const start = offset + 30 + n + b.readUInt16LE(offset + 28)
    if (start + packed > end) invalid()
    const stream = b.subarray(start, start + packed)
    const value = method === 8 ? inflateRawSync(stream, { maxOutputLength: size || 1 }) : stream
    if (value.length !== size || crc32(value) !== b.readUInt32LE(cursor + 16)) invalid('integrity')
    entries.set(key, value)
    offset = start + packed
    cursor += 46 + n + b.readUInt16LE(cursor + 30) + b.readUInt16LE(cursor + 32)
  }
  if (offset !== end || cursor !== footer) invalid()
  return entries
}
const allowed = new Set(
  'svg g defs path rect circle ellipse polygon polyline line linearGradient radialGradient stop clipPath title desc'.split(
    ' '
  )
)
export function safeSVG(data: Buffer) {
  if (data.length > 512 * 1024) invalid('budget')
  const s = data.toString()
  if (/<!|<\?|&|\\|@|(?:href|src|style)\s*=|\bon[a-z]+\s*=|url\s*\((?!#[a-z][\w-]*\))/i.test(s))
    invalid('unsafe')
  const root = parseFragment(s)
  let count = 0
  function visit(node: (typeof root.childNodes)[number], depth: number) {
    if (depth > 30 || ++count > 5000) invalid('budget')
    if (!('tagName' in node)) {
      if (node.nodeName !== '#text') invalid('unsafe')
      return
    }
    if (
      !allowed.has(node.tagName) ||
      node.attrs.some((a) => a.prefix || /^on|:|href|src|style/i.test(a.name))
    )
      invalid('unsafe')
    for (const child of node.childNodes) visit(child, depth + 1)
  }
  for (const child of root.childNodes) visit(child, 0)
  if (!/^\s*<svg[\s>]/i.test(s)) invalid()
}
export function picture(data: Buffer, svg = false) {
  const info = imageSize(data)
  if (!['png', 'jpg', 'bmp', 'webp', ...(svg ? ['svg'] : [])].includes(info.type ?? ''))
    invalid('unsupported')
  if (info.type === 'svg') safeSVG(data)
  checkSize(info.width, info.height)
  return info
}
