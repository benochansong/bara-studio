import { type Options, type Probe, ratio } from '../../shared/engine'
import { fresh } from './output'
import { probe, selectStream } from './probe'
import { run, Fault, restricted } from './runner'
import { dimensions, videoCodec, audioCodec } from './codec'
export type Expectation = {
  duration: number
  video: boolean
  audio: boolean
  channels?: number
  still?: boolean
  keep?: { type: string; codec: string }[]
  source?: Probe
  frames?: number
  proxy?: boolean
}
export function verify(o: Options, result: Probe, x: Expectation) {
  const v = selectStream(result, 'video'),
    a = selectStream(result, 'audio'),
    src = x.source && selectStream(x.source, 'video', o.v)
  const check = (ok: unknown, desc: string) => {
    if (!ok) throw new Fault('validation', desc)
  }
  const format =
    (
      {
        mkv: 'matroska',
        opus: 'ogg',
        jpg: 'jpeg_pipe',
        bmp: 'bmp_pipe',
        webp: 'webp_pipe',
        png: 'png_pipe'
      } as Record<string, string>
    )[o.format] ?? o.format
  check(
    result.bytes > 0 &&
      (result.format.split(',').includes(format) || (x.still && result.format === 'image2')),
    'container ' + result.format
  )
  if (x.keep) {
    check(
      result.streams.length === x.keep.length &&
        x.keep.every((s, i) => result.streams[i]?.codec === s.codec && result.streams[i]?.type === s.type),
      'remux'
    )
  } else {
    check(Boolean(v) === x.video && Boolean(a) === x.audio, 'streams')
    if (v) {
      const [w, h] = o.fit === 'original' && src ? dimensions(src) : [o.width, o.height]
      const codec = x.still ? (o.format === 'jpg' ? 'mjpeg' : o.format) : videoCodec[o.video]
      check(v.codec === codec, 'video ' + v.codec)
      check(
        x.proxy ? v.width! <= w && v.height! <= h : v.width === w && v.height === h,
        'size ' + v.width + 'x' + v.height + ' expected ' + w + 'x' + h
      )
      if (!x.still && ratio(o.fps)) {
        const fps = ratio(o.fps)
        check(Math.abs(ratio(v.average || v.rate) - fps) < 0.02, 'fps ' + v.average)
        if (v.frames !== null)
          check(
            Math.abs(v.frames - (x.frames ?? x.duration * fps)) <= (x.frames ? 0 : 2),
            'frames ' + v.frames
          )
      }
    }
    if (a) {
      const codec =
        o.audio === 'copy' && x.source ? selectStream(x.source, 'audio', o.a)?.codec : audioCodec[o.audio]
      check(a.codec === codec, 'audio ' + a.codec)
      if (o.audio !== 'copy') {
        check(a.sample === (o.audio === 'libopus' ? 48000 : o.sample), 'sample rate')
        if (o.channels || x.channels) check(a.channels === (o.channels || x.channels), 'channels')
      }
    }
  }
  if (!x.still && x.duration > 0) {
    const tolerance = Math.max(o.format === 'aac' ? 0.5 : 0.12, 2 / (ratio(v?.average ?? '') || 30))
    check(
      result.duration !== null && Math.abs(result.duration - x.duration) <= tolerance,
      'duration ' + result.duration + ' expected ' + x.duration
    )
    if (v?.duration && a?.duration && Math.abs(v.duration - a.duration) > tolerance) return ['avDuration']
  }
  return []
}
export async function validate(
  ff: string,
  fp: string,
  file: string,
  o: Options,
  x: Expectation,
  signal: AbortSignal,
  decode = true
) {
  await fresh(file)
  const result = await probe(fp, file, signal)
  // Raw ADTS has no duration field. FFprobe's bitrate estimate can drift even
  // for a two-second VBR file. Rebuild the clock from decoded samples.
  if (o.format === 'aac' && result.format === 'aac' && x.audio && !x.video) {
    const a = selectStream(result, 'audio')
    if (a?.sample) {
      const { out } = await run(
        ff,
        [
          '-nostdin',
          '-v',
          'error',
          '-xerror',
          ...restricted,
          '-i',
          file,
          '-map',
          '0:a:0',
          '-af',
          'asetpts=N/SR/TB',
          '-progress',
          'pipe:1',
          '-f',
          'null',
          '-'
        ],
        { signal }
      )
      const us = Number([...out.matchAll(/^out_time_us=(\d+)/gm)].at(-1)?.[1])
      if (!out.includes('progress=end') || !(us > 0)) throw new Fault('validation', 'AAC decoded length')
      result.duration = a.duration = us / 1e6
      if (!x.keep && o.audio === 'aac' && Math.abs(result.duration - x.duration) > 2048 / a.sample + 1e-5)
        throw new Fault('validation', 'AAC samples ' + result.duration + ' expected ' + x.duration)
    }
  }
  const warnings = verify(o, result, x)
  if (decode || x.still) {
    const v = selectStream(result, 'video'),
      d = result.duration ?? 0
    const points =
      v && !x.still && d > 0.4
        ? [0, d / 2, Math.max(0, d - Math.max(0.25, 2 / (ratio(v.average) || 25)))]
        : [0]
    for (const t of points) {
      const { out } = await run(
        ff,
        [
          '-v',
          'error',
          '-xerror',
          '-abort_on',
          'empty_output',
          ...restricted,
          ...(t ? ['-ss', String(t)] : []),
          '-threads',
          '3',
          '-i',
          file,
          ...(v ? ['-map', '0:' + v.index, '-frames:v', '1'] : ['-map', '0:a:0', '-t', '0.2']),
          '-progress',
          'pipe:1',
          '-f',
          'null',
          '-'
        ],
        { signal, timeout: 45000 }
      )
      if (!out.includes('progress=end')) throw new Fault('validation', 'decode')
    }
  }
  return { result, warnings }
}
