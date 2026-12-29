import { basename } from 'node:path'
import { z } from 'zod'
import { ratio, type Stream, type Probe } from '../../shared/engine'
import { run, Fault, restricted, lines } from './runner'
const obj = z.record(z.string(), z.unknown())
const raw = z.object({
  streams: z.array(obj).max(1024),
  format: obj,
  chapters: z.array(z.unknown()).optional()
})
const str = (a: unknown) => (typeof a === 'string' && a !== 'N/A' ? a.slice(0, 1024) : '')
const num = (a: unknown) =>
  (typeof a === 'number' || (typeof a === 'string' && a.trim())) && Number.isFinite(Number(a))
    ? Number(a)
    : null
const fraction = (a: unknown) => (/^\d+\/\d+$/.test(str(a)) && ratio(str(a)) ? str(a) : '')
function stream(s: Record<string, unknown>): Stream {
  const tags = obj.catch({}).parse(s.tags),
    disp = obj.catch({}).parse(s.disposition),
    side = z.array(obj).catch([]).parse(s.side_data_list)
  const index = z.int().nonnegative().max(4096).parse(s.index)
  const details: Stream['details'] = {}
  for (const key of [
    'codec_long_name',
    'profile',
    'pix_fmt',
    'display_aspect_ratio',
    'sample_aspect_ratio',
    'color_space',
    'color_range',
    'color_primaries',
    'color_transfer',
    'field_order',
    'channel_layout',
    'sample_fmt'
  ])
    details[key] = str(s[key]) || null
  for (const key of [
    'level',
    'coded_width',
    'coded_height',
    'bit_rate',
    'bits_per_sample',
    'bits_per_raw_sample',
    'duration_ts',
    'start_pts',
    'initial_padding',
    'trailing_padding'
  ])
    details[key] = num(s[key])
  details.icc = side.some((x) => /icc profile/i.test(str(x.side_data_type))) ? 'embedded' : null
  details.HDR =
    side
      .map((x) => str(x.side_data_type))
      .filter((t) => /mastering|light level|HDR|DOVI/i.test(t))
      .join(', ') || null
  return {
    index,
    type: str(s.codec_type) || 'unknown',
    codec: str(s.codec_name),
    cover: disp.attached_pic === 1,
    default: disp.default === 1,
    forced: disp.forced === 1,
    width: num(s.width),
    height: num(s.height),
    duration: num(s.duration),
    start: num(s.start_time),
    rate: fraction(s.r_frame_rate),
    average: fraction(s.avg_frame_rate),
    timeBase: fraction(s.time_base),
    frames: num(s.nb_frames),
    sample: num(s.sample_rate),
    channels: num(s.channels),
    rotation: num(side.find((x) => x.rotation !== undefined)?.rotation) ?? num(tags.rotate) ?? 0,
    language: str(tags.language),
    title: str(tags.title),
    details
  }
}
export function selectStream(p: Probe, type: string, i = -1) {
  const list = p.streams.filter((s) => s.type === type && !s.cover)
  return i < 0 ? (list.find((s) => s.default) ?? list[0]) : list.find((s) => s.index === i)
}
export function parseProbe(input: string): Probe {
  try {
    const { streams, format: f, chapters } = raw.parse(JSON.parse(input))
    if (!streams.length) throw Error()
    const result: Probe = {
      name: basename(str(f.filename)),
      bytes: num(f.size) ?? 0,
      format: str(f.format_name),
      duration: num(f.duration),
      start: num(f.start_time),
      bitrate: num(f.bit_rate),
      chapters: chapters?.length ?? 0,
      programs: num(f.nb_programs) ?? 0,
      created: str(obj.catch({}).parse(f.tags).creation_time),
      streams: streams.map(stream),
      mode: 'unknown'
    }
    const tags = obj.catch({}).parse(f.tags)
    const entries = Object.entries(tags).filter(([k]) =>
      ['artist', 'title', 'composer', 'album', 'genre', 'copyright', 'comment'].includes(k.toLowerCase())
    )
    if (entries.length)
      result.audioTags = Object.fromEntries(
        entries.map(([key, value]) => [key.toLowerCase(), str(value).slice(0, 512)])
      )
    const v = selectStream(result, 'video')
    if (v && v.rate && v.average && Math.abs(ratio(v.rate) - ratio(v.average)) > 0.005)
      result.mode = 'suspected'
    return result
  } catch {
    throw new Fault('probeFailed')
  }
}
export async function probe(exe: string, file: string, signal?: AbortSignal) {
  const { out } = await run(
    exe,
    [
      '-v',
      'error',
      ...restricted,
      '-of',
      'json',
      '-show_format',
      '-show_streams',
      '-show_chapters',
      '-i',
      file
    ],
    { signal, timeout: 45000 }
  )
  return parseProbe(out)
}
export function intervals(tick: number) {
  let prev: number | undefined,
    n = 0,
    min = Infinity,
    max = 0,
    bad = 0
  return {
    push: (value: number) => {
      if (!Number.isFinite(value)) return
      if (prev !== undefined) {
        const dt = value - prev
        if (dt <= 0) bad++
        else {
          n++
          min = Math.min(min, dt)
          max = Math.max(max, dt)
        }
      }
      prev = value
    },
    result: () => ({
      n,
      bad,
      mode:
        n < 3
          ? ('unknown' as const)
          : max - min > Math.max(tick * 1.05, 0.00001, min * 0.015)
            ? ('variable' as const)
            : ('constant' as const)
    })
  }
}
export async function deep(
  exe: string,
  file: string,
  p: Probe,
  i: number,
  signal: AbortSignal,
  update: (s: number) => void
) {
  const v = selectStream(p, 'video', i)
  if (!v) throw new Fault('noVideo')
  const data = intervals(ratio(v.timeBase))
  let last = 0
  await run(
    exe,
    [
      '-v',
      'error',
      ...restricted,
      '-select_streams',
      String(v.index),
      '-show_entries',
      'frame=best_effort_timestamp_time',
      '-of',
      'csv=p=0',
      '-i',
      file
    ],
    {
      signal,
      chunk: lines((row) => {
        const stamp = num(row.split(',')[0])
        if (stamp !== null) {
          data.push(stamp)
          if (Date.now() - last > 250) {
            last = Date.now()
            update(stamp - (v.start ?? 0))
          }
        }
      })
    }
  )
  const { n, bad, mode } = data.result()
  p.mode = mode
  p.samples = n + bad + 1
  return bad
}
