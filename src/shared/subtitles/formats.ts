import { z } from 'zod'
import type { FrameRate } from '../project'
import type { RunStyle } from '../titles/model'
import { styleRange } from '../titles/rich'
import { byTime, cue, makeCue, uuid, track, type Cue, type Track, type Word, type Source } from './model'
import { readTime, time, fromMS, sourceMS, toMS, validWords } from './timing'
export const formats = ['srt', 'vtt', 'txt', 'csv', 'json', 'ass', 'ssa'] as const
export type Format = (typeof formats)[number]
export function parseCSV(s: string) {
  const rows: string[][] = []
  let quoted = false,
    field = '',
    row: string[] = []
  for (let i = 0; i <= s.length; i++) {
    const ch = s[i] ?? '\n'
    if (ch === '"') {
      if (quoted && s[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && (ch === ',' || ch === '\n')) {
      row.push(field)
      field = ''
      if (ch === '\n') {
        if (row.some(Boolean)) rows.push(row)
        row = []
      }
    } else field += ch
  }
  if (quoted || !rows.length) throw Error('csv')
  const keys = rows.shift()!.map((v) => v.trim())
  return rows.map((values) => Object.fromEntries(keys.map((k, i) => [k, values[i]])))
}
const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const unesc = (s: string) =>
  s.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&')
function markup(s: string) {
  let text = '',
    voice = '',
    runs: NonNullable<Cue['textRuns']> = []
  const open = new Map<string, { start: number; style: RunStyle }>()
  const clean = s.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
  for (const raw of clean.split(/(<[^>\n]{1,512}>)/)) {
    if (!raw.startsWith('<') || !raw.endsWith('>')) {
      text += unesc(raw)
      continue
    }
    const name = raw.match(/^<\/?(\w+)/)?.[1]?.toLowerCase()
    if (!name) continue
    if (raw.startsWith('</')) {
      const v = open.get(name)
      if (v) runs = styleRange(runs, v.start, text.length, v.style)
      open.delete(name)
    } else if (name === 'br') text += '\n'
    else if (name === 'v') voice = unesc(raw.slice(2, -1).trim()).slice(0, 200)
    else if (['b', 'u', 'i', 's', 'font'].includes(name)) {
      const color = raw.match(/#[\da-f]{6}/i)?.[0]
      const style: RunStyle =
        name === 'b'
          ? { weight: 700 }
          : name === 'u'
            ? { underline: true }
            : name === 'i'
              ? { italic: true }
              : name === 's'
                ? { strike: true }
                : color
                  ? { color }
                  : {}
      open.set(name, { start: text.length, style })
    }
  }
  for (const a of open.values()) runs = styleRange(runs, a.start, text.length, a.style)
  return { text, voice: voice || undefined, runs }
}
function decodeSetting(c: Cue, s: string) {
  const align = s.match(/\balign:(start|left|middle|center|end|right)/)?.[1]
  if (align)
    c.alignment =
      align === 'start' || align === 'left'
        ? 'left'
        : align === 'end' || align === 'right'
          ? 'right'
          : 'center'
  const value = (name: string) => {
    const m = s.match(new RegExp('\\b' + name + ':([0-9.]+)%'))
    return m ? Math.min(1, Number(m[1]) / 100) : undefined
  }
  const x = value('position'),
    y = value('line'),
    size = value('size')
  if (x !== undefined || y !== undefined) c.position = { x: x ?? 0.5, y: y ?? 0.85 }
  c.metadata = { ...c.metadata, settings: s, size }
}
function parseSeconds(v: unknown) {
  if (typeof v !== 'string') return v ?? NaN
  if (!v.trim()) return NaN
  return v.includes(':') ? readTime(v) / 1000 : Number(v)
}
export const transcript = z.object({
  text: z.string().min(1).max(10000),
  start: z.preprocess(parseSeconds, z.number().nonnegative()),
  end: z.preprocess(parseSeconds, z.number().positive()),
  speaker: z.string().max(200).optional(),
  confidence: z.number().min(0).max(1).optional(),
  words: z
    .array(
      z.object({
        word: z.string().optional(),
        text: z.string().optional(),
        start: z.number().nonnegative(),
        end: z.number().positive(),
        confidence: z.number().optional(),
        probability: z.number().optional()
      })
    )
    .optional()
})
function timed(t: Track, r: FrameRate, raw: string, a: number, b: number, src: Source, format: string) {
  if (!raw.trim() || a < 0 || b <= a) throw Error('timestamp')
  const start = fromMS(a, r),
    end = Math.max(start + 1, fromMS(b, r))
  const c = makeCue(t.id, raw, start, end, src)
  c.sourceType = format
  c.original = { startMs: a, endMs: b, source: src }
  return c
}
export function parseFile(
  input: string,
  format: Format,
  base: Track,
  r: FrameRate,
  src: Source = 'Imported'
) {
  if (input.length > 16000000) throw Error('large')
  const data = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const t: Track = { ...base, cues: [], metadata: {} },
    errors: number[] = []
  const add = (c: Cue) => {
    t.cues.push(cue.parse(c))
  }
  if (format === 'srt' || format === 'vtt') {
    const blocks = data.trim().split(/\n[ \t]*\n+/g)
    for (const [i, block] of blocks.entries()) {
      const lines = block.split('\n')
      if (format === 'vtt' && i === 0 && /^WEBVTT(\s|$)/.test(block)) {
        t.metadata.header = block
        continue
      }
      if (format === 'vtt' && /^(NOTE|STYLE|REGION)(\s|$)/.test(block)) {
        ;(t.metadata.blocks ??= []).push(block)
        continue
      }
      try {
        let identifier: string | undefined
        if (!lines[0].includes('-->')) identifier = lines.shift()
        const m = /^\s*(\S+)\s*-->\s*(\S+)(.*)$/.exec(lines.shift() ?? '')
        if (!m) throw Error('time')
        const x = markup(lines.join('\n'))
        const c = timed(t, r, x.text, readTime(m[1]), readTime(m[2]), 'Imported', format)
        c.metadata = { identifier: identifier || undefined, voice: x.voice }
        decodeSetting(c, m[3].trim())
        c.textRuns = x.runs
        add(c)
      } catch {
        errors.push(i + 1)
      }
    }
  } else if (format === 'ass' || format === 'ssa') {
    let fields = ['Layer', 'Start', 'End', 'Style', 'Name', 'MarginL', 'MarginR', 'MarginV', 'Effect', 'Text']
    let events = false
    for (const [i, line] of data.split('\n').entries()) {
      if (line.startsWith('[')) events = line.toLowerCase() === '[events]'
      if (!events) continue
      if (/^Format:/i.test(line))
        fields = line
          .slice(7)
          .split(',')
          .map((v) => v.trim())
      if (!/^Dialogue:/i.test(line)) continue
      try {
        const a = line.slice(9).trim().split(',')
        const text = a
          .slice(fields.length - 1)
          .join(',')
          .replace(/\{[^}]*\}/g, '')
          .replace(/\\[nN]/g, '\n')
        const c = timed(
          t,
          r,
          text,
          readTime(a[fields.indexOf('Start')]),
          readTime(a[fields.indexOf('End')]),
          'Imported',
          format
        )
        c.metadata = { voice: a[fields.indexOf('Name')] || undefined }
        add(c)
      } catch {
        errors.push(i + 1)
      }
    }
  } else if (format === 'txt') {
    for (const v of data.split('\n').filter((v) => v.trim())) {
      const i = t.cues.length
      add(timed(t, r, v, i * 3000, (i + 1) * 3000, 'Estimated', 'txt'))
    }
  } else {
    const raw = format === 'csv' ? parseCSV(data) : JSON.parse(data)
    if (raw?.schemaVersion === 1 && raw?.cues) {
      const imported = track.parse(raw)
      const cues = imported.cues.map((v) => ({
        ...v,
        id: uuid(),
        trackId: t.id,
        linkedCueIds: undefined,
        audioId: undefined
      }))
      return { track: { ...imported, id: t.id, sequenceId: t.sequenceId, cues }, errors }
    }
    const rows = Array.isArray(raw)
      ? raw
      : (raw?.segments ??
        (raw?.words?.length && raw.start == null
          ? [
              {
                ...raw,
                start: raw.words[0].start,
                end: raw.words.at(-1).end,
                text:
                  raw.text ??
                  raw.words.map((v: { text?: string; word?: string }) => v.text ?? v.word).join(' ')
              }
            ]
          : [raw]))
    for (const [i, value] of rows.entries()) {
      try {
        const item = transcript.parse(value)
        const c = timed(
          t,
          r,
          item.text,
          Math.round(item.start * 1000),
          Math.round(item.end * 1000),
          src,
          format
        )
        c.confidence = item.confidence
        c.metadata = { voice: item.speaker || undefined }
        if (item.words?.length) {
          let cursor = 0
          const words: Word[] = item.words.map((w) => {
            const text = (w.word ?? w.text ?? '').trim(),
              start = item.text.indexOf(text, cursor)
            if (!text || start < 0) throw Error('word')
            cursor = start + text.length
            return {
              id: uuid(),
              text,
              characterStart: start,
              characterEnd: cursor,
              startTime: w.start,
              endTime: w.end,
              confidence: w.confidence ?? w.probability,
              timingSource: src
            }
          })
          c.wordTimings = words
          c.original!.words = words
          if (!validWords(c, r)) throw Error('word')
        }
        add(c)
      } catch {
        errors.push(i + 1)
      }
    }
  }
  t.cues.sort(byTime)
  return { track: track.parse(t), errors }
}
function tagged(c: Cue, vtt: boolean) {
  let s = '',
    n = 0
  for (const run of c.textRuns ?? []) {
    const o = run.style,
      a = [
        o.weight && o.weight >= 700 ? 'b' : '',
        o.italic ? 'i' : '',
        o.underline ? 'u' : '',
        !vtt && o.strike ? 's' : '',
        !vtt && o.color ? 'font color="' + o.color + '"' : ''
      ].filter(Boolean)
    s +=
      esc(c.text.slice(n, run.start)) +
      a.map((v) => '<' + v + '>').join('') +
      esc(c.text.slice(run.start, run.end)) +
      a
        .reverse()
        .map((v) => '</' + v.split(' ')[0] + '>')
        .join('')
    n = run.end
  }
  s += esc(c.text.slice(n))
  if (vtt && c.metadata?.voice) s = '<v ' + esc(c.metadata.voice.replace(/[\r\n]/g, ' ')) + '>' + s + '</v>'
  return s.replace(/\n\n+/g, '\n')
}
export function serialize(
  t: Track,
  format: Format,
  r: FrameRate,
  range?: { start: number; end: number },
  crlf = false,
  bom = false
) {
  if (format === 'json') return (bom ? '\uFEFF' : '') + JSON.stringify(t)
  const offset = range ? toMS(range.start, r) : 0,
    limit = range ? toMS(range.end, r) - offset : Infinity
  const records = [...t.cues]
    .filter(
      (c) =>
        !c.disabled && c.text.trim() && (!range || (c.startFrame < range.end && c.endFrame > range.start))
    )
    .sort(byTime)
  const vtt = format === 'vtt',
    ass = format === 'ass' || format === 'ssa'
  const head = vtt
    ? [
        t.metadata.header?.startsWith('WEBVTT') ? t.metadata.header : 'WEBVTT',
        ...(t.metadata.blocks ?? []),
        ''
      ].join('\n\n')
    : format === 'csv'
      ? 'start,end,text,speaker\n'
      : ass
        ? '[Script Info]\nScriptType: ' +
          (format === 'ass' ? 'v4.00+' : 'v4.00') +
          '\n[Events]\nFormat: ' +
          (format === 'ass' ? 'Layer' : 'Marked') +
          ', Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'
        : ''
  const rows = records.map((c, i) => {
    const a = Math.max(0, sourceMS(c, r) - offset),
      b = Math.min(limit, Math.max(a + 1, sourceMS(c, r, true) - offset))
    if (format === 'txt') return c.text
    if (format === 'csv')
      return [
        a / 1000,
        b / 1000,
        ...[c.text, c.metadata?.voice ?? ''].map((v) => '"' + v.replaceAll('"', '""') + '"')
      ].join(',')
    if (ass) {
      const ts = (v: number) => time(v).slice(0, -1)
      return (
        'Dialogue: ' +
        (format === 'ass' ? '0' : 'Marked=0') +
        ',' +
        ts(a) +
        ',' +
        ts(b) +
        ',Default,' +
        (c.metadata?.voice ?? '').replace(/[,\r\n]/g, ' ') +
        ',0,0,0,,' +
        c.text.replace(/[{}]/g, '').replaceAll('\n', '\\N')
      )
    }
    const id = vtt ? (c.metadata?.identifier?.replace(/[\r\n]/g, ' ') ?? String(i + 1)) : String(i + 1)
    const attr = vtt
      ? (c.metadata?.settings ??
        [
          c.alignment ? 'align:' + c.alignment : '',
          c.position
            ? 'position:' + Math.round(c.position.x * 100) + '% line:' + Math.round(c.position.y * 100) + '%'
            : ''
        ]
          .filter(Boolean)
          .join(' '))
      : ''
    return (
      id +
      '\n' +
      time(a, vtt ? '.' : ',') +
      ' --> ' +
      time(b, vtt ? '.' : ',') +
      (attr ? ' ' + attr.replace(/[\r\n]/g, ' ') : '') +
      '\n' +
      tagged(c, vtt)
    )
  })
  const text = head + rows.join(vtt || format === 'srt' ? '\n\n' : '\n') + '\n'
  return (bom ? '\uFEFF' : '') + (crlf ? text.replaceAll('\n', '\r\n') : text)
}
