import type { FileHandle } from 'node:fs/promises'
import type { Metadata } from '../../shared/project'

// Read only ISO BMFF track headers and time-to-sample tables. Never buffer mdat.
export async function probeMp4(file: FileHandle, bytes: number): Promise<Partial<Metadata>> {
  let budget = 2048
  async function read(offset: number, count: number) {
    if (--budget < 0 || offset < 0 || offset + count > bytes) throw Error('Invalid table')
    const buffer = Buffer.alloc(count)
    if ((await file.read(buffer, 0, count, offset)).bytesRead !== count) throw Error('Short read')
    return buffer
  }
  type Box = { start: number; end: number; name: string }
  async function children(parent: Box) {
    const result: Box[] = []
    for (let p = parent.start; p + 8 <= parent.end;) {
      const head = await read(p, 8)
      const name = head.toString('latin1', 4),
        size = head.readUInt32BE()
      const length = size === 1 ? Number((await read(p + 8, 8)).readBigUInt64BE()) : size || parent.end - p
      const start = p + (size === 1 ? 16 : 8),
        end = p + length
      if (!Number.isSafeInteger(end) || end < start || end > parent.end) throw Error('Invalid box')
      result.push({ name, start, end })
      p = end
    }
    return result
  }
  async function child(b: Box, name: string) {
    const item = (await children(b)).find((v) => v.name === name)
    if (!item) throw Error('Missing box')
    return item
  }
  const moov = await child({ name: 'root', start: 0, end: bytes }, 'moov')
  const tracks = (await children(moov)).filter((b) => b.name === 'trak')
  let video: Box | undefined
  const result: Partial<Metadata> = { hasAudio: false }
  for (const t of tracks) {
    const mdia = await child(t, 'mdia')
    const handler = (await read((await child(mdia, 'hdlr')).start + 8, 4)).toString('ascii')
    if (handler === 'soun') result.hasAudio = true
    if (handler === 'vide') video ??= mdia
  }
  if (!video) return {}
  const mdhd = await child(video, 'mdhd')
  const scale = (await read(mdhd.start + ((await read(mdhd.start, 1))[0] ? 20 : 12), 4)).readUInt32BE()
  const table = await child(await child(video, 'minf'), 'stbl')
  const stts = await child(table, 'stts')
  const n = (await read(stts.start + 4, 4)).readUInt32BE()
  if (n === 0 || n > 65536 || stts.start + 8 + 8 * n > stts.end) return result
  const entries = await read(stts.start + 8, 8 * n)
  let count = 0,
    ticks = 0,
    low = Infinity,
    high = 0
  for (let i = 0; i < n; i++) {
    const samples = entries.readUInt32BE(8 * i),
      delta = entries.readUInt32BE(8 * i + 4)
    count += samples
    ticks += samples * delta
    low = Math.min(low, delta)
    high = Math.max(high, delta)
  }
  const rate = (count * scale) / ticks
  if (rate >= 1 && rate <= 240 && Number.isSafeInteger(ticks)) {
    result.frameRate = rate
    result.variableFrameRate = high - low > 1
  }
  return result
}
