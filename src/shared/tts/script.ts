import { sentences, breakPoint } from '../korean/segment'
import { directions } from '../korean/analyze'
import { digest } from '../duck/model'
import { current, getSpeaker, type Draft, type Segment, type Input, settings } from './model'
export const presets = [
  'YouTube Standard',
  'YouTube Professional',
  'YouTube Documentary',
  'YouTube Educational',
  'YouTube Shorts',
  'Economic News',
  'Financial Report',
  'Industry Analysis',
  'Technology Review',
  'Ranking Content',
  'Educational Lecture',
  'Science Explanation',
  'History Documentary',
  'Technical Tutorial',
  'Online Course',
  'Calm Documentary',
  'Serious Documentary',
  'Nature Documentary',
  'Industrial Documentary',
  'Premium Documentary',
  'Friendly Storytelling',
  'Emotional Storytelling',
  'Suspense Narration',
  'Inspirational Speech',
  'Cinematic Narration',
  'Interview Host',
  'Podcast Host',
  'Corporate Presentation',
  'Product Introduction',
  'BARA Custom Narrator'
]
export function preset(i: number) {
  const doc = /Documentary/.test(presets[i]),
    education = [3, 10, 11, 13, 14].includes(i),
    news = i === 5,
    rank = i === 9,
    short = i === 4
  const rate = [
    1, 1.01, 0.95, 0.95, 1.12, 1.02, 0.98, 1, 1.04, 1.05, 0.95, 0.95, 0.95, 0.95, 0.95, 0.95, 0.95, 0.95,
    0.95, 0.95, 1.03, 0.94, 0.9, 0.99, 0.92, 1.05, 1.02, 0.99, 1.05, 1
  ][i]
  return {
    style: presets[i],
    rate,
    pitch: doc || [22, 24].includes(i) ? -1 : 0,
    gain: 0,
    profile: doc
      ? ('Documentary' as const)
      : news
        ? ('Broadcast' as const)
        : i === 26
          ? ('Podcast' as const)
          : i < 5
            ? ('YouTube' as const)
            : ('Natural' as const),
    pause: doc ? 450 : news || rank ? 300 : short ? 180 : education ? 400 : 350,
    paragraph: doc ? 900 : news ? 650 : short ? 350 : education ? 850 : 700,
    chapter: rank ? 1000 : 1200
  }
}
export function integer(n: string) {
  const x = n.replaceAll(',', '').replace(/^0+(?=\d)/, '')
  const digits = '영일이삼사오육칠팔구'
  if (x.length > 20 || !/^\d+$/.test(x)) return [...x].map((c) => digits[+c] ?? c).join('')
  let out = ''
  for (let i = x.length; i > 0; i -= 4) {
    const chunk = x.slice(Math.max(0, i - 4), i)
    const val = [...chunk]
      .map((c, j) => {
        const power = chunk.length - j - 1
        return c === '0' ? '' : (c === '1' && power ? '' : digits[+c]) + ' 십백천'[power].trim()
      })
      .join('')
    if (val) out = val + ['', '만', '억', '조', '경'][(x.length - i) / 4] + out
  }
  return out || '영'
}
export function normalize(text: string, locale: string) {
  if (!locale.startsWith('ko')) return text
  return text.replace(
    /BARA STUDIO|CPU|GPU|AI|TOP|Robotics|\[\[\d+ms\]\]|(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:%|년|월|일|원|시|분|초|위|km|kg)?/gi,
    (x, off: number) => {
      if (x.startsWith('[[')) return x
      const dict: Record<string, string> = {
        'BARA STUDIO': '바라 스튜디오',
        CPU: '씨피유',
        GPU: '지피유',
        AI: '에이아이',
        TOP: '탑',
        ROBOTICS: '로보틱스'
      }
      if (dict[x.toUpperCase()])
        return /[a-z]/i.test((text[off - 1] ?? '') + (text[off + x.length] ?? '')) ? x : dict[x.toUpperCase()]
      const [, n, f, u] = x.match(/^([\d,]+)(?:\.(\d+))?(.*)$/)!
      return (
        integer(n) +
        (f ? ' 점 ' + [...f].map(integer).join('') : '') +
        (u ? ' ' + ({ '%': '퍼센트', kg: '킬로그램', km: '킬로미터' }[u] ?? u) : '')
      )
    }
  )
}
export function splitScript(text: string, limit = 500) {
  let chapter = 0
  const out: { text: string; paragraph: number; chapter: number }[] = []
  const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' })
  for (const [paragraph, p] of text.replace(/\r\n?/g, '\n').split('\n').entries()) {
    if (!p.trim()) {
      if (out.length) chapter = out.at(-1)!.chapter + 1
      continue
    }
    for (let rest of sentences(p.trim())) {
      rest = rest.trim()
      while (rest) {
        const n = rest.length > limit ? breakPoint(rest, limit, segmenter) : rest.length
        out.push({ text: rest.slice(0, n).trim(), paragraph, chapter })
        rest = rest.slice(n).trim()
      }
    }
  }
  if (
    out
      .map((x) => x.text)
      .join('')
      .replace(/\s/g, '') !== text.replace(/\s/g, '') ||
    out.length > 5000
  )
    throw Error('limit')
  return out
}
export function segment(d: Draft, text: string): Draft {
  const lines = splitScript(text),
    segments: Segment[] = lines.map((l, i) => {
      const old = d.segments[i]
      if (old?.locked && old.text !== l.text) throw Error('locked')
      return old
        ? {
            ...old,
            ...l,
            ...(old.text !== l.text
              ? { spoken: undefined, reading: undefined, reviewed: false, failed: false }
              : {})
          }
        : {
            ...l,
            id: crypto.randomUUID(),
            speaker: d.speakers[0].id,
            takes: [],
            locked: false,
            reviewed: false,
            before: 0
          }
    })
  if (d.segments.slice(lines.length).some((s) => s.locked)) throw Error('locked')
  return { ...d, segments, original: text, pendingSplit: undefined }
}
export function request(d: Draft, s: Segment): Input {
  const cfg = settings.parse(getSpeaker(d, s).settings)
  const r = s.reading
  if (d.korean && r && r.original === s.text && !s.spoken && cfg.locale.startsWith('ko')) {
    const spoken = directions(r, d.korean.options, cfg.provider !== 'piper')
    return {
      text: s.text,
      spoken,
      settings: cfg,
      cacheSalt: digest([
        r.revision,
        r.dictionaryVersion,
        spoken,
        r.phonetic,
        r.tokens.filter((x) => x.locked).map((x) => x.start)
      ])
    }
  }
  return { text: s.text, spoken: s.spoken ?? normalize(s.text, cfg.locale), settings: cfg }
}
export function changed(d: Draft, s: Segment) {
  const t = current(s),
    r = request(d, s)
  return (
    !t ||
    r.spoken !== t.spoken ||
    r.cacheSalt !== t.cacheSalt ||
    JSON.stringify(r.settings) !== JSON.stringify(t.settings)
  )
}
export function estimateNarrationCost(inputs: Input[], perMillion?: number) {
  const chars = inputs.reduce((a, x) => a + [...x.spoken].length, 0)
  const paid = inputs.reduce((a, x) => a + (x.settings.provider === 'azure' ? [...x.spoken].length : 0), 0)
  return {
    chars,
    paid,
    words: inputs.reduce((a, x) => a + x.text.trim().split(/\s+/).length, 0),
    seconds: inputs.reduce(
      (a, x) =>
        a +
        x.spoken.length / (x.settings.locale.startsWith('ko') ? 6 : 14) / x.settings.rate +
        x.settings.pause / 1000,
      0
    ),
    cost: !paid ? 0 : perMillion === undefined ? null : (perMillion * paid) / 1e6
  }
}
export function timing(d: Draft, raw = false) {
  let at = 0,
    prev = 0
  return d.segments.map((s, i) => {
    const t = current(s)
    if (!t) throw Error('missing')
    const q = raw ? t.rawQuality : t.quality,
      cfg = getSpeaker(d, s).settings,
      next = d.segments[i + 1]
    const pause =
      s.after ??
      (!next
        ? 0
        : next.chapter !== s.chapter
          ? cfg.chapter
          : next.paragraph !== s.paragraph
            ? cfg.paragraph
            : cfg.pause)
    const gap = Math.max(
      0,
      (prev + s.before) * 48 -
        q.leading -
        (i
          ? (raw ? current(d.segments[i - 1])!.rawQuality : current(d.segments[i - 1])!.quality).trailing
          : 0)
    )
    const start = at + gap
    at = start + q.samples
    prev = pause
    return { id: s.id, speaker: s.speaker, take: t.id, start, end: at, gap }
  })
}
