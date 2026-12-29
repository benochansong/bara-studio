import { describe } from '../../shared/color/space'
import { probeMp4 } from './mp4'
import { open, realpath, lstat, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { imageSize } from 'image-size'
import { parseFile } from 'music-metadata'
import type { MediaAsset } from '../../shared/project'
import type { Cue } from '../../shared/media'
import { reference, ProjectError, keyOf, localPath } from '../services/files'

export const mime: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.avi': 'video/x-msvideo',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.opus': 'audio/ogg',
  '.ogg': 'audio/ogg',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.aiff': 'audio/aiff',
  '.aif': 'audio/aiff',
  '.wma': 'audio/x-ms-wma',
  '.srt': 'application/x-subrip',
  '.vtt': 'text/vtt'
}
export function cacheKey(asset: MediaAsset) {
  return createHash('sha256')
    .update(
      JSON.stringify([asset.id, keyOf(asset.absolutePath), asset.modifiedAt, asset.bytes, '320x180-v1'])
    )
    .digest('hex')
}
export async function localFile(path: string) {
  if (!localPath(path)) throw new ProjectError('access')
  const resolved = await realpath(path)
  if (!localPath(resolved) || keyOf(path) !== keyOf(resolved) || (await lstat(resolved)).isSymbolicLink())
    throw new ProjectError('access')
  return resolved
}
export async function subtitles(file: string, encoding = 'auto') {
  if ((await lstat(file)).size > 4 * 1024 * 1024) throw new ProjectError('tooLarge')
  const bytes = await readFile(file)
  let text = ''
  if (encoding === 'auto') {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      encoding = 'utf-8'
    } catch {
      encoding = 'euc-kr'
    }
  }
  if (!text) text = new TextDecoder(encoding, { fatal: true }).decode(bytes)
  const cues: Cue[] = []
  const seconds = (s: string) =>
    s
      .replace(',', '.')
      .split(':')
      .reduce((n, v) => n * 60 + Number(v), 0)
  for (const block of text.replaceAll('\r', '').split(/\n[ \t]*\n/)) {
    const lines = block.split('\n')
    const i = lines.findIndex((line) => line.includes('-->'))
    const match = lines[i]?.match(/((?:\d+:)?\d+:\d+[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d+[.,]\d+)/)
    if (!match) continue
    const start = seconds(match[1]),
      end = seconds(match[2])
    if (end >= start && Number.isFinite(end)) cues.push({ start, end, text: lines.slice(i + 1).join('\n') })
  }
  if (!cues.length) throw new ProjectError('invalid')
  return { cues, encoding }
}
export async function inspectMedia(path: string, old?: MediaAsset) {
  const asset = await reference(await localFile(path), old)
  const { type, extension: ext, metadata: m } = asset
  asset.mimeType = mime[ext]
  m.format = ext.slice(1).toUpperCase()
  const handle = await open(path, 'r')
  const head = Buffer.alloc(Math.min(asset.bytes, type === 'image' ? 1024 * 1024 : 256))
  try {
    await handle.read(head, 0, head.length, 0)
    if (type === 'video' && ['.mp4', '.m4v', '.mov'].includes(ext)) {
      Object.assign(
        m,
        { frameRate: null, variableFrameRate: null, hasAudio: null },
        await probeMp4(handle, asset.bytes).catch(() => ({}))
      )
    }
  } finally {
    await handle.close()
  }
  const sig = head.toString('latin1', 0, 32)
  if (type === 'image') {
    if (asset.bytes > 128 * 1024 * 1024) throw new ProjectError('tooLarge')
    if (ext === '.svg') {
      if (asset.bytes > head.length || !/<svg\b/i.test(head.toString())) throw new ProjectError('invalid')
      if (
        /<\s*(?:script|foreignObject|iframe|object|embed|image|use|animate|set)\b|<!DOCTYPE|<!ENTITY|\bon\w+\s*=|href\s*=|url\s*\(|@import/i.test(
          head.toString()
        )
      ) {
        asset.preview = 'unsupported'
        return asset
      }
    }
    let size
    try {
      size = imageSize(head)
    } catch {
      throw new ProjectError('invalid')
    }
    if (!size.width || !size.height || size.type !== (ext === '.jpeg' ? 'jpg' : ext.slice(1)))
      throw new ProjectError('invalid')
    if (size.width * size.height > 64000000 || Math.max(size.width, size.height) > 32768)
      throw new ProjectError('tooLarge')
    const icc = head.includes('ICC_PROFILE') || head.includes('iCCP') || head.includes('ICCP')
    m.colorInfo = describe(
      {
        pix_fmt: ext === '.png' && head[24] === 16 ? 'rgba64le' : 'rgba',
        icc: icc ? (head.includes('Display P3') ? 'Display P3' : 'embedded') : 'none'
      },
      false
    )
    m.width = size.width
    m.height = size.height
    m.aspectRatio = size.width / size.height
    if (ext === '.png') m.hasAlpha = [4, 6].includes(head[25]) || head.includes('tRNS')
  } else if (type === 'subtitle') {
    const { cues, encoding } = await subtitles(path)
    m.cueCount = cues.length
    m.encoding = encoding
    m.start = cues[0].start
    m.end = cues.at(-1)!.end
    m.duration = m.end - m.start
    asset.preview = 'supported'
  } else {
    const valid: Record<string, boolean> = {
      '.mp4': /ftyp|moov|mdat/.test(sig),
      '.m4v': /ftyp|moov|mdat/.test(sig),
      '.mov': /ftyp|wide|moov|mdat/.test(sig),
      '.webm': head.length >= 4 && head.readUInt32BE() === 0x1a45dfa3,
      '.mkv': head.length >= 4 && head.readUInt32BE() === 0x1a45dfa3,
      '.avi': sig.startsWith('RIFF') && sig.includes('AVI '),
      '.wav': /^(RIFF|RF64)/.test(sig) && sig.includes('WAVE'),
      '.mp3': sig.startsWith('ID3') || (head[0] === 255 && (head[1] & 224) === 224),
      '.aac': (head[0] === 255 && (head[1] & 240) === 240) || sig.startsWith('ID3'),
      '.m4a': sig.includes('ftyp'),
      '.aiff': sig.startsWith('FORM') && /AIF[FC]/.test(sig),
      '.aif': sig.startsWith('FORM') && /AIF[FC]/.test(sig),
      '.wma': head.subarray(0, 8).toString('hex') === '3026b2758e66cf11',
      '.flac': sig.startsWith('fLaC'),
      '.opus': sig.startsWith('OggS'),
      '.ogg': sig.startsWith('OggS')
    }
    if (!valid[ext] || asset.bytes < 32) throw new ProjectError('invalid')
    if (type === 'audio') {
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        const { format: f } = await Promise.race([
          parseFile(path, { skipCovers: true, duration: false }),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(Error('metadata timeout')), 7000)
          })
        ])
        m.duration = f.duration ?? null
        m.bitrate = f.bitrate ?? null
        m.codec = f.codec ?? null
        m.channels = f.numberOfChannels ?? null
        m.sampleRate = f.sampleRate ?? null
        m.bitDepth = f.bitsPerSample
      } catch {
        /* Browser may still recognize this codec. */
      } finally {
        clearTimeout(timer)
      }
    }
  }
  asset.thumbnailKey = cacheKey(asset)
  return asset
}
