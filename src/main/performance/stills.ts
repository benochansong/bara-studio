import { crc32 } from 'node:zlib'
import { readFile } from 'node:fs/promises'
import { createCanvas, loadImage } from '@napi-rs/canvas'

// Keep FFmpeg as the reference for profiles, EXIF, animation, palette and high bit depth.
// Only permit simple, non-interlaced RGB(A) PNGs with an intact container.
export function plainPng(b: Buffer, w: number, h: number) {
  if (
    b.length < 57 ||
    b.readBigUInt64BE(0) !== 0x89504e470d0a1a0an ||
    b.readUInt32BE(8) !== 13 ||
    b.toString('latin1', 12, 16) !== 'IHDR' ||
    b.readUInt32BE(16) !== w ||
    b.readUInt32BE(20) !== h ||
    b[24] !== 8 ||
    ![2, 6].includes(b[25]) ||
    b[26] ||
    b[27] ||
    b[28]
  )
    return false
  let data = false
  for (let i = 8; i + 12 <= b.length;) {
    const n = b.readUInt32BE(i),
      end = i + 8 + n,
      kind = b.toString('latin1', i + 4, i + 8)
    if (end + 4 > b.length || crc32(b.subarray(i + 4, end)) !== b.readUInt32BE(end)) return false
    if (kind === 'IEND') return data && n === 0 && end + 4 === b.length
    if (kind === 'IDAT') data = true
    else if (i !== 8 && !(kind === 'sRGB' && n === 1 && b[i + 8] <= 3) && !['sBIT', 'pHYs'].includes(kind))
      return false
    i = end + 4
  }
  return false
}
export class StillPool {
  private entries = new Map<string, Uint8ClampedArray>()
  bytes = 0
  hits = 0
  decoded = 0
  constructor(readonly maxBytes: number) {}
  async load(key: string, path: string, w: number, h: number) {
    const old = this.entries.get(key)
    if (old) {
      this.entries.delete(key)
      this.entries.set(key, old)
      this.hits++
      return old
    }
    const b = await readFile(path)
    if (!plainPng(b, w, h)) return
    const img = await loadImage(b)
    if (img.width !== w || img.height !== h) return
    const ctx = createCanvas(w, h).getContext('2d')
    ctx.drawImage(img, 0, 0)
    const pixels = ctx.getImageData(0, 0, w, h).data
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 255) return
    this.decoded++
    if (pixels.byteLength <= this.maxBytes) {
      while (this.entries.size && this.bytes + pixels.byteLength > this.maxBytes) {
        const first = this.entries.keys().next().value!
        this.bytes -= this.entries.get(first)!.byteLength
        this.entries.delete(first)
      }
      this.entries.set(key, pixels)
      this.bytes += pixels.byteLength
    }
    return pixels
  }
  clear() {
    this.entries.clear()
    this.bytes = 0
  }
}
