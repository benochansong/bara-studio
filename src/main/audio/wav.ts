import { open, type FileHandle } from 'node:fs/promises'
import { parseProbe } from '../engine/probe'
// Small, seekable RIFF subset. Other layouts, codecs, resampling and RF64 stay on FFmpeg.
async function layout(file: FileHandle) {
  const header = Buffer.alloc(16384)
  const { bytesRead } = await file.read(header, 0, header.length, 0)
  if (header.toString('ascii', 0, 4) !== 'RIFF' || header.toString('ascii', 8, 12) !== 'WAVE') return
  let at = 12,
    hz = 0,
    channels = 0,
    block = 0,
    bytes = 0,
    float = false
  while (at + 8 <= bytesRead) {
    const id = header.toString('ascii', at, at + 4),
      size = header.readUInt32LE(at + 4)
    at += 8
    if (id === 'fmt ') {
      if (block || size < 16 || at + size > bytesRead) return
      let kind = header.readUInt16LE(at)
      hz = header.readUInt32LE(at + 4)
      channels = header.readUInt16LE(at + 2)
      block = header.readUInt16LE(at + 12)
      bytes = header.readUInt16LE(at + 14) / 8
      if (kind === 65534) {
        if (
          size < 40 ||
          header.readUInt16LE(at + 18) !== bytes * 8 ||
          header.toString('hex', at + 26, at + 40) !== '000000001000800000aa00389b71'
        )
          return
        kind = header.readUInt16LE(at + 24)
      }
      float = kind === 3
      if (
        (float ? bytes !== 4 : kind !== 1 || ![2, 3, 4].includes(bytes)) ||
        !hz ||
        hz > 384000 ||
        header.readUInt32LE(at + 8) !== hz * block ||
        channels < 1 ||
        channels > 2 ||
        channels * bytes !== block
      )
        return
    } else if (id === 'data') {
      const total = (await file.stat()).size
      if (!block || !size || size % block || at + size > total) return

      return {
        at,
        block,
        channels,
        bytes,
        size,
        float,
        hz,
        total,
        complete: header.readUInt32LE(4) + 8 === total && at + size + (size % 2) === total
      }
    }
    at += size + (size & 1)
  }
}
// The audio mixer only needs the stream description. Keep full metadata probing
// for media import, unusual chunks and files with additional data after PCM.
export async function waveInfo(path: string) {
  if (!path.toLowerCase().endsWith('.wav')) return
  const file = await open(path, 'r')
  try {
    const a = await layout(file)
    if (!a?.complete) return
    const { size, block, hz, channels, bytes, total, float } = a
    const duration = size / block / hz
    return parseProbe(
      JSON.stringify({
        format: { filename: path, format_name: 'wav', size: total, duration },
        streams: [
          {
            index: 0,
            codec_type: 'audio',
            codec_name: float ? 'pcm_f32le' : 'pcm_s' + bytes * 8 + 'le',
            duration,
            sample_rate: hz,
            channels,
            bits_per_sample: bytes * 8,
            channel_layout: channels === 1 ? 'mono' : 'stereo',
            time_base: '1/' + hz,
            duration_ts: size / block,
            bit_rate: hz * block * 8
          }
        ]
      })
    )
  } finally {
    await file.close()
  }
}
export async function readWave(path: string, start: number, count: number, hz: number, signal: AbortSignal) {
  if (!path.toLowerCase().endsWith('.wav') || count > hz * 10) return
  const file = await open(path, 'r')
  try {
    const meta = await layout(file)
    if (!meta || meta.hz !== hz) return
    const { at, size, block, channels, bytes, float } = meta
    const n = Math.max(0, Math.min(count, size / block - start))
    const buf = Buffer.allocUnsafe(n * block)
    const out = new Float32Array(2 * count)
    if (!n) return out
    const { bytesRead } = await file.read(buf, 0, buf.length, at + start * block)
    if (bytesRead !== buf.length) throw Error('short read')
    const scale = 1 / 2 ** (bytes * 8 - 1)
    for (let first = 0; first < n; first += 65536) {
      signal.throwIfAborted()
      for (let i = first; i < Math.min(n, first + 65536); i++) {
        const j = i * block
        const a = float ? buf.readFloatLE(j) : buf.readIntLE(j, bytes) * scale
        const b =
          channels === 1 ? a : float ? buf.readFloatLE(j + bytes) : buf.readIntLE(j + bytes, bytes) * scale
        if (!Number.isFinite(a + b)) throw Error('invalid PCM')
        out[2 * i] = channels === 1 ? a * Math.SQRT1_2 : a
        out[2 * i + 1] = channels === 1 ? b * Math.SQRT1_2 : b
      }
      if (first + 65536 < n) await new Promise<void>((r) => setImmediate(r))
    }
    return out
  } finally {
    await file.close()
  }
}
