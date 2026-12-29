import {
  type Capabilities,
  type Options,
  type Operation,
  type Probe,
  type Stream,
  audioFormats,
  imageFormats,
  videoFormats,
  ratio
} from '../../shared/engine'
import { pickEncoder } from '../../shared/performance/policy'
import { selectStream } from './probe'
import { Fault, restricted, flags } from './runner'
export const videoCodec = {
  libx264: 'h264',
  libx265: 'hevc',
  libvpx: 'vp8',
  'libvpx-vp9': 'vp9',
  'libaom-av1': 'av1',
  libsvtav1: 'av1',
  prores_ks: 'prores',
  mpeg4: 'mpeg4',
  dnxhd: 'dnxhd',
  dnxhr: 'dnxhd'
}
export const audioCodec = {
  libopus: 'opus',
  libmp3lame: 'mp3',
  libvorbis: 'vorbis',
  pcm_s16le: 'pcm_s16le',
  pcm_s24le: 'pcm_s24le',
  pcm_f32le: 'pcm_f32le',
  aac: 'aac',
  flac: 'flac',
  none: '',
  copy: ''
}
export const allowed: Record<string, string[]> = {
  mp4: ['h264', 'hevc', 'av1', 'mpeg4', 'aac', 'mp3', 'mov_text'],
  mov: [
    'h264',
    'hevc',
    'mpeg4',
    'prores',
    'dnxhd',
    'aac',
    'mp3',
    'pcm_s16le',
    'pcm_s24le',
    'pcm_f32le',
    'mov_text'
  ],
  mkv: [
    'h264',
    'hevc',
    'av1',
    'vp8',
    'vp9',
    'mpeg4',
    'prores',
    'dnxhd',
    'aac',
    'mp3',
    'flac',
    'opus',
    'vorbis',
    'pcm_s16le',
    'pcm_s24le',
    'pcm_f32le',
    'subrip',
    'ass',
    'webvtt'
  ],
  webm: ['vp8', 'vp9', 'av1', 'opus', 'vorbis', 'webvtt'],
  avi: ['mpeg4', 'h264', 'mp3', 'pcm_s16le'],
  wav: ['pcm_s16le', 'pcm_s24le', 'pcm_f32le'],
  mp3: ['mp3'],
  ogg: ['vorbis', 'opus'],
  aac: ['aac'],
  m4a: ['aac'],
  flac: ['flac'],
  opus: ['opus']
}
export function encoder(o: Options, c: Capabilities) {
  const codec = videoCodec[o.video]
  const soft = o.video === 'dnxhr' ? 'dnxhd' : o.video
  const choice = pickEncoder(o, c, codec)
  if (choice.hardware) return choice.selected
  if (!['cpu', 'auto'].includes(o.device)) throw new Fault('hardware')
  if (!c.encoders.includes(soft) || ['failed', 'driver'].includes(c.runtime[soft])) throw new Fault('codec')
  return soft
}
export const isHardware = (enc: string) => /_(nvenc|qsv|amf)$/.test(enc)
export function videoArgs(o: Options, enc: string, pass = 0) {
  const quality = o.quality,
    rate = quality === 'bitrate' || quality === 'twoPass'
  const args = ['-c:v', enc, '-threads:v', '6', '-pix_fmt', o.pixel]
  if (enc === 'prores_ks') return [...args, '-profile:v', o.pixel === 'yuva444p10le' ? '4' : '3']
  if (enc === 'dnxhd')
    return [...args, ...(o.video === 'dnxhr' ? ['-profile:v', 'dnxhr_hqx'] : ['-b:v', '220M'])]
  if (quality === 'twoPass' && (!['libx264', 'libvpx-vp9', 'libvpx'].includes(enc) || !pass))
    throw new Fault('quality')
  if (quality === 'lossless' && !['libx264', 'libx265', 'libvpx-vp9', 'libaom-av1'].includes(enc))
    throw new Fault('quality')
  if (pass) args.push('-pass', String(pass), '-passlogfile', 'stats')
  if (o.gop) args.push('-g', String(o.gop))
  if (isHardware(enc)) {
    const fast = ['superfast', 'ultrafast'].includes(o.speed),
      quality = ['slow', 'slower', 'veryslow'].includes(o.speed)
    if (enc.endsWith('_amf')) args.push('-quality', fast ? 'speed' : quality ? 'quality' : 'balanced')
    if (enc.endsWith('_nvenc')) args.push('-preset', fast ? 'p2' : quality ? 'p6' : 'p4')
    if (enc.endsWith('_qsv')) args.push('-preset', fast ? 'veryfast' : quality ? 'slow' : 'medium')
  }
  if (enc.startsWith('libx')) args.push('-preset', o.speed)
  if (enc.startsWith('libvpx') || enc === 'libaom-av1') args.push('-cpu-used', '6')
  if (enc === 'libsvtav1') args.push('-preset', '9')
  if (rate) {
    args.push('-b:v', o.kb + 'k')
    if (o.max) {
      if (o.max < o.kb) throw new Fault('quality')
      args.push('-maxrate', o.max + 'k', '-bufsize', (o.buffer || o.max * 2) + 'k')
    }
  } else if (quality === 'lossless') {
    if (enc === 'libx265') args.push('-x265-params', 'lossless=1')
    else if (enc === 'libvpx-vp9') args.push('-lossless', '1')
    else args.push('-crf', '0')
  } else {
    const q = String(quality === 'auto' ? (/av1|vpx/.test(enc) ? 31 : 22) : o.crf)
    if (enc.endsWith('_nvenc')) args.push('-rc', 'vbr', '-cq', q, '-b:v', '0')
    else if (enc.endsWith('_amf')) args.push('-rc', 'cqp', '-qp_i', q, '-qp_p', q)
    else if (enc.endsWith('_qsv')) args.push('-global_quality', q)
    else if (enc === 'mpeg4') args.push('-q:v', String(Math.max(2, Math.round(Number(q) / 2))))
    else {
      args.push('-crf', q)
      if (/vpx|libaom/.test(enc)) args.push('-b:v', '0')
    }
  }
  return args
}
export function audioArgs(o: Options) {
  if (o.audio === 'none') return ['-an']
  if (o.audio === 'copy') return ['-c:a', 'copy']
  if (
    (o.audio === 'libopus' && ![8000, 16000, 48000].includes(o.sample)) ||
    (o.audio === 'libmp3lame' && (o.sample > 48000 || o.channels > 2))
  )
    throw new Fault('codec')
  const args = ['-c:a', o.audio, '-ar', String(o.sample)]
  if (o.channels) args.push('-ac', String(o.channels))
  if (!o.audio.startsWith('pcm') && o.audio !== 'flac') args.push('-b:a', o.ab + 'k')
  return args
}
export function scale(o: Options, alpha = false) {
  const dims = o.width + ':' + o.height
  const bg = alpha ? 'black@0' : 'black'
  return o.fit === 'original'
    ? 'null'
    : o.fit === 'stretch'
      ? 'scale=' + dims + ',setsar=1'
      : 'scale=' +
        dims +
        ':force_original_aspect_ratio=' +
        (o.fit === 'fill' ? 'increase' : 'decrease') +
        ':force_divisible_by=2:reset_sar=1,' +
        (o.fit === 'fill' ? 'crop=' + dims : 'pad=' + dims + ':(ow-iw)/2:(oh-ih)/2:' + bg)
}
export const mux = (o: Options) =>
  o.fastStart && ['mp4', 'mov', 'm4a'].includes(o.format) ? ['-movflags', '+faststart'] : []
export function streamCopy(o: Options, p: Probe) {
  const args = ['-c', 'copy'],
    keep: { type: string; codec: string }[] = [],
    warnings: string[] = []
  for (const s of p.streams) {
    let codec = s.codec
    if (!allowed[o.format]?.includes(codec) || s.cover) {
      if (o.incompatible === 'stop') throw new Fault('incompatible', '#' + s.index + ' ' + codec)
      if (o.incompatible === 'exclude') {
        warnings.push('Excluded #' + s.index + ' ' + codec)
        continue
      }
      const convert =
        s.type === 'audio'
          ? o.audio
          : s.type === 'video' && !s.cover
            ? o.video
            : s.type === 'subtitle'
              ? o.format === 'webm'
                ? 'webvtt'
                : 'mov_text'
              : ''
      codec = convert === o.audio ? audioCodec[o.audio] : convert === o.video ? videoCodec[o.video] : convert
      if (!allowed[o.format]?.includes(codec)) throw new Fault('incompatible')
      args.push('-c:' + keep.length, convert)
      warnings.push('Converted #' + s.index + ' ' + codec)
    }
    args.push('-map', '0:' + s.index)
    keep.push({ type: s.type, codec })
  }
  if (!keep.length) throw new Fault('incompatible')
  return { args, keep, warnings }
}
export const has = (list: readonly string[], s: string) => list.includes(s)
export function dimensions(v: Stream) {
  return Math.abs(v.rotation) % 180 === 90 ? [v.height ?? 0, v.width ?? 0] : [v.width ?? 0, v.height ?? 0]
}
export function build(
  kind: Operation,
  p: Probe,
  input: string,
  target: string,
  o: Options,
  c: Capabilities,
  pass = 0
) {
  const v = selectStream(p, 'video', o.v),
    a = selectStream(p, 'audio', o.a)
  const still = has(['sequence', 'thumbnail', 'frame', 'filmstrip'], kind),
    sound = kind === 'audio',
    remux = kind === 'remux'
  if (o.a >= 0 && !a) throw new Fault('noAudio')
  if (o.v >= 0 && !v) throw new Fault('noVideo')
  const duration = (o.end || p.duration || v?.duration || a?.duration || 0) - o.start
  if ((o.end && o.end <= o.start) || (p.duration && (o.start >= p.duration || o.end > p.duration + 0.05)))
    throw new Fault('range')
  const seek = o.start ? ['-ss', String(o.start)] : []
  const args = [
    ...flags,
    ...restricted,
    ...(o.fast ? ['-noaccurate_seek', ...seek] : []),
    '-threads',
    '4',
    '-i',
    input,
    ...(o.fast ? [] : seek)
  ]
  if (o.end) args.push('-t', String(duration))
  if (kind === 'verify')
    return {
      args: [...args, '-map', '0:v?', '-map', '0:a?', '-xerror', '-f', 'null', '-'],
      duration,
      enc: 'decode'
    }
  if (!has(still ? imageFormats : sound ? audioFormats : videoFormats, o.format)) throw new Fault('codec')
  if (remux) {
    const { args: copy, keep, warnings } = streamCopy(o, p)
    return {
      args: [...args, ...copy, ...mux(o), target],
      keep,
      warnings,
      enc: warnings.some((x) => x.startsWith('Converted')) ? 'mixed' : 'copy',
      duration
    }
  }
  if (!sound && !v) throw new Fault('noVideo')
  if (sound && (!a || o.audio === 'none')) throw new Fault('noAudio')
  if (v && !sound) {
    args.push('-map', '0:' + v.index)
    const [w, h] = dimensions(v)
    if (kind === 'proxy') {
      const k = Math.min(1, o.width / w, o.height / h)
      o = {
        ...o,
        width: Math.max(2, Math.floor((w * k) / 2) * 2),
        height: Math.max(2, Math.floor((h * k) / 2) * 2),
        fit: 'fit'
      }
    }
    const vf = [scale(o, still && o.format === 'png')]
    if (still) {
      if (kind === 'sequence') {
        if (!o.end) throw new Fault('range')
        if (o.interval) vf.push('fps=1/' + o.interval + ':round=up')
      } else if (kind === 'thumbnail' && !o.start && !o.fast) vf.push('thumbnail=30')
      args.push(
        '-vf',
        vf.join(','),
        '-frames:v',
        String(kind === 'sequence' ? o.count : 1),
        '-fps_mode',
        'passthrough'
      )
      if (o.format === 'jpg') args.push('-q:v', String(Math.max(2, Math.round(o.crf / 2))))
      if (o.format === 'webp') args.push('-c:v', 'libwebp', '-quality', String(100 - o.crf))
      if (kind !== 'sequence') args.push('-update', '1')
      return { args: [...args, target], duration: kind === 'sequence' ? duration : 0, enc: o.format }
    }
    if (!allowed[o.format].includes(videoCodec[o.video])) throw new Fault('incompatible')
    if (o.fit === 'original' && (w % 2 || h % 2)) throw new Fault('dimensions')
    if (ratio(o.fps)) vf.push('fps=' + o.fps)
    args.push(
      '-vf',
      vf.join(','),
      '-fps_mode',
      o.fps === 'vfr' ? 'vfr' : o.fps === 'original' ? 'passthrough' : 'cfr',
      ...videoArgs(o, encoder(o, c), pass)
    )
    if (pass === 1) return { args: [...args, '-an', '-f', 'null', '-'], duration, enc: encoder(o, c) }
  }
  if (a && o.audio !== 'none') {
    if (
      !allowed[o.format].includes(o.audio === 'copy' ? a.codec : audioCodec[o.audio]) ||
      (o.audio !== 'copy' && !c.encoders.includes(o.audio))
    )
      throw new Fault('incompatible')
    args.push('-map', '0:' + a.index, ...audioArgs(o))
  }
  return { args: [...args, ...mux(o), target], duration, enc: sound ? o.audio : encoder(o, c) }
}
