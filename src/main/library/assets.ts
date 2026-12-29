import { parseFile } from 'music-metadata'
import { stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import { inspectMedia, localFile } from '../media/analysis'
import { selectStream, probe } from '../engine/probe'
import { decode } from '../time/audio'
import { analyzeSelection } from '../audio/waveform'
import { silenceDefaults } from '../../shared/audio/wave'
import { analyzeMusic } from '../../shared/library/analysis'
import { blank, note, seconds, type Item, type Options, type Fields } from '../../shared/library/model'
export type Tools = { ff: string; fp: string }
export async function fingerprint(path: string, signal: AbortSignal) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path, { signal })) hash.update(chunk)
  return hash.digest('hex')
}
export async function safe(a: Item) {
  const path = await localFile(a.asset.absolutePath),
    s = await stat(path)
  if (!s.isFile() || s.size !== a.asset.bytes || s.mtime.toISOString() !== a.asset.modifiedAt)
    throw Error('changedSource')
  return path
}
export async function tags(path: string): Promise<Fields> {
  try {
    const { common: c } = await parseFile(path, { skipCovers: true, duration: false })
    const s = (v: unknown) => String(v ?? '').slice(0, 512)
    return {
      ...blank,
      artist: s(c.artist),
      album: s(c.album),
      composer: s(c.composers?.join(', ')),
      title: s(c.title),
      genre: s(c.genres?.join(', ')),
      copyright: s(c.copyright),
      comments: s(c.comments?.map((x) => x.text).join(' '))
    }
  } catch {
    return { ...blank }
  }
}
export async function metadata(a: Item, fp: string, signal: AbortSignal) {
  const path = await safe(a)
  const data = await probe(fp, path, signal),
    s = selectStream(data, 'audio')
  if (
    !s?.channels ||
    !s.sample ||
    s.channels > 8 ||
    s.sample > 384000 ||
    !((s.duration || data.duration || seconds(a)) > 0)
  )
    throw Error('noAudio')
  const v = s.details
  const { comment, ...fields } = data.audioTags ?? {}
  a.meta = {
    ...a.meta,
    ...fields,
    comments: comment ?? a.meta.comments,
    layout: String(v.channel_layout ?? ''),
    artwork: data.streams.some((v) => v.cover)
  }
  a.asset = {
    ...a.asset,
    preview: 'supported',
    streams: { v: -1, a: s.index },
    metadata: {
      ...a.asset.metadata,
      codec: s.codec,
      hasAudio: true,
      duration: s.duration || data.duration || seconds(a),
      sampleRate: s.sample,
      channels: s.channels,
      bitDepth: Number(v.bits_per_raw_sample || v.bits_per_sample) || a.asset.metadata.bitDepth,
      bitrate: Number(v.bit_rate) || a.asset.metadata.bitrate
    }
  }
  return a
}
export async function inspect(
  path: string,
  options: Options,
  signal: AbortSignal,
  fp: string,
  folder?: string
) {
  const asset = await inspectMedia(path)
  if (asset.type !== 'audio') throw Error('noAudio')
  const hash = await fingerprint(path, signal)
  const row: Item = {
    asset,
    id: asset.id,
    provider: folder ? 'Folder' : 'Local',
    hash,
    folder,
    updated: new Date().toISOString(),
    uses: 0,
    meta: options.metadata ? await tags(path) : { ...blank },
    note: note(options.kind),
    offline: false
  }
  if (
    fp &&
    (!asset.metadata.duration ||
      (options.metadata &&
        (asset.extension !== '.wav' || /[\u0080-\u009f]/.test(Object.values(row.meta).join('')))))
  )
    await metadata(row, fp, signal)
  if (asset.extension === '.wav' && seconds(row)) row.asset.preview = 'supported'
  return row
}
export async function analyze(a: Item, tools: Tools, signal: AbortSignal, start = 0) {
  const path = await safe(a)
  if (!tools.ff || !tools.fp) throw Error('engine')
  await metadata(a, tools.fp, signal)
  const duration = Math.min(120, seconds(a) - start)
  if (duration <= 0) throw Error('range')
  const hz = 12000,
    stream = a.asset.streams!.a,
    frames = Math.round(duration * hz),
    pcm = new Float32Array(2 * frames)
  for (let i = 0; i < frames; i += hz * 60) {
    const x = await decode(
      { ff: tools.ff, path, stream, hz, signal },
      Math.round(start * hz) + i,
      Math.min(hz * 60, frames - i)
    )
    pcm.set(x, i * 2)
  }
  const info = analyzeMusic(pcm, hz)
  const { loud, peak } = await analyzeSelection(
    {
      path,
      key: a.hash,
      ff: tools.ff,
      stream,
      hz: a.asset.metadata.sampleRate!,
      mono: a.asset.metadata.channels === 1
    },
    signal,
    { start, end: start + duration, loud: true, settings: silenceDefaults }
  )
  info.lufs = loud.integrated ?? undefined
  info.truePeak = loud.truePeak ?? undefined
  info.peak = 20 * Math.log10(Math.max(1e-8, peak.peak))
  info.start = start
  info.peakTime += start
  for (const b of [...info.beats, ...info.onsets]) b.at += start
  for (const r of info.sections) {
    r.start += start
    r.end += start
  }
  for (const pair of info.silence) {
    pair[0] += start
    pair[1] += start
  }
  if (info.suggested) {
    info.suggested[0] += start
    info.suggested[1] += start
  }
  return info
}
export async function preview(a: Item, ff: string, start: number, length: number, signal: AbortSignal) {
  if (!ff) throw Error('engine')
  const path = await safe(a),
    hz = 48000
  if (start >= seconds(a)) throw Error('range')
  return decode(
    { ff, path, stream: a.asset.streams?.a ?? 0, hz, signal },
    Math.round(start * hz),
    Math.max(1, Math.round(Math.min(length, seconds(a) - start) * hz))
  )
}
