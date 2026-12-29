import { sino } from '../korean/numbers'
import { timing } from '../graphics/director'
import { dataset, type Study, type Grid } from '../research/model'
import type { Context } from './compiler'
import { makeData, numberValue, dateValue } from './values'
import type { Kind, VisualizationDataset as D, ChartDocument as C } from './model'
import { needed } from './validation'
export function researchData(s: Study, key: string, i: number, g: Grid) {
  const table = dataset(s, key, i, g),
    src = s.sources.find((x) => x.asset.key === key && !x.merged)
  if (!src || !table.approved || !table.rows.length) throw Error('source')
  const d = makeData(
    s.projectId,
    table.rows[0],
    table.rows.slice(1),
    table.meta.title || src.title || src.asset.name,
    'Research'
  )
  d.id = s.id + '/' + key + '/' + i
  const m = table.meta
  Object.assign(d.sources[0], {
    id: src.id,
    publisher: src.publisher,
    url: src.url,
    publication: src.published,
    period: m.period,
    unit: m.unit,
    method: m.method,
    notes: m.footnotes,
    status: 'User'
  })
  return d
}
export function extract(text: string) {
  return [
    ...text.matchAll(
      /[-+]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*(?:조|억|만|천)?\s*(?:%p|%|원|명|개|년|위|달러)?/g
    )
  ].map((m) => {
    const raw = m[0].trim(),
      value =
        Number(raw.match(/^[+\-\d,.]+/)![0].replaceAll(',', '')) *
        (raw.includes('조')
          ? 1e12
          : raw.includes('억')
            ? 1e8
            : raw.includes('만')
              ? 1e4
              : raw.includes('천')
                ? 1000
                : 1)
    return {
      raw,
      value,
      offset: m.index,
      spoken: Number.isInteger(value) && value >= 0 ? sino(String(value)) : ''
    }
  })
}
export function recommend(d: D, script = '') {
  const names = d.columns.map((x) => x.name).join(' '),
    n = d.rows.length
  const numeric = d.rows.map((r) => numberValue(r[1])),
    parts = numeric.every((x) => x !== undefined && x >= 0)
  let kinds: Kind[] = ['Horizontal', 'Lollipop', 'Bar'],
    reason = 'compare'
  if (/open|시가/i.test(names) && /high|고가/i.test(names)) {
    kinds = ['Candle', 'OHLC', 'Line']
    reason = 'price'
  } else if (
    /순위|ranking|rank/i.test(script) ||
    (d.columns.length >= 3 &&
      new Set(d.rows.map((r) => r[0])).size < n &&
      d.rows.some((r) => r[1] && numberValue(r[1]) === undefined))
  ) {
    kinds = ['Race', 'Horizontal']
    reason = 'rank'
  } else if (n === 1) {
    kinds = ['Counter', 'Gauge', 'Pictogram']
    reason = 'single'
  } else if (/국가|도시|지역|country|region/i.test(names)) {
    kinds = ['Map', 'Horizontal']
    reason = 'region'
  } else if (/연봉|salary/i.test(script)) {
    kinds = ['Horizontal', 'Range', 'Counter']
    reason = 'compare'
  } else if (
    /연도|날짜|date|year/i.test(names) ||
    d.rows.every((r) => dateValue(r[0]) !== undefined) ||
    /년부터/.test(script)
  ) {
    kinds = ['Line', 'Area', 'Timeline']
    reason = 'time'
  } else if (/비중|비율|점유|share|%/i.test(names + script) && parts && n <= 10) {
    kinds = ['Donut', 'Pie', 'Percent']
    reason = 'part'
  } else if (n > 30) {
    kinds = ['Histogram', 'Box', 'Scatter']
    reason = 'dist'
  } else if (d.rows.every((r) => numberValue(r[0]) !== undefined)) {
    kinds = ['Scatter', 'Bubble']
    reason = 'pair'
  }
  return {
    kinds,
    reason,
    seconds: Math.min(45, Math.max(4, Math.ceil(n * 0.85))),
    missing:
      needed(kinds[0]) + 1 > d.columns.length ||
      !n ||
      (numeric.every((x) => x === undefined) && !['rank', 'region'].includes(reason)),
    crowded: n > 12 && reason === 'compare'
  }
}
export function review(
  a: Context,
  d: D,
  rows = a.rows,
  values = new Set(d.rows.flatMap((r) => r.map(numberValue))),
  cache = new Map<string, ReturnType<typeof recommend>>()
) {
  return rows.flatMap((r) => {
    const script =
      r.script.trim() ||
      a.x.rows.find((x) => x.script.trim() && x.media.some((m) => m.c.id === r.c.id))?.script ||
      a.p.scriptScenes[r.index]?.script?.trim() ||
      a.x.rows
        .flatMap((x) => x.cues)
        .filter(
          (x) => x.c.startFrame >= r.c.startFrame && x.c.startFrame < r.c.startFrame + r.c.durationFrames
        )
        .map((x) => x.c.text)
        .join(' ')
    const numbers = extract(script)
    if (!numbers.length && !/순위|비교|ranking/i.test(script)) return []
    const matched = numbers.length > 0 && numbers.every((q) => values.has(q.value))
    const key = /순위|ranking|rank/i.test(script)
      ? 'rank'
      : /연봉|salary/i.test(script)
        ? 'salary'
        : /년부터/.test(script)
          ? 'time'
          : /비중|비율|점유|share|%/i.test(script)
            ? 'part'
            : 'other'
    const rec = cache.get(key) ?? recommend(d, script)
    cache.set(key, rec)
    return [
      { id: r.c.id, script, numbers, matched, rec, confidence: matched && !rec.missing ? 0.85 : 0.25, r }
    ]
  })
}
export type Proposal = ReturnType<typeof review>[number]
export async function analyzeCharts(
  a: Context,
  d: D,
  signal: AbortSignal,
  cache: Map<string, Proposal | null>,
  onStep: (n: number) => void,
  only?: string
) {
  const values = new Set(d.rows.flatMap((r) => r.map(numberValue)))
  const rows = only ? a.rows.filter((r) => r.c.id === only) : a.rows
  const recommendations = new Map<string, ReturnType<typeof recommend>>()
  for (const [i, r] of rows.entries()) {
    if (i % 8 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0))
    if (signal.aborted) return
    if (!cache.has(r.c.id) || only) {
      const q = review(a, d, [r], values, recommendations)[0]
      cache.set(r.c.id, q ?? null)
    }
    onStep(i + 1)
  }
}
export function sync(a: Context, start: number, end: number, mode: string, word: string, c: C) {
  const r = a.rows.find((r) => r.c.startFrame <= start && r.c.startFrame + r.c.durationFrames > start)
  const cue = a.x.rows
    .flatMap((r) => r.cues.map((q) => q.c))
    .find((q) => q.startFrame < end && q.endFrame > start && q.text.includes(word))
  const w = cue?.wordTimings?.find((q) => q.text.includes(word))
  const manual = mode === 'Manual'
  if (mode === 'Number' && word.trim()) {
    const value = extract(word)[0],
      spoken = value?.spoken
    const match = a.x.rows
      .flatMap((x) => x.cues.flatMap((q) => q.c.wordTimings ?? []))
      .find(
        (x) =>
          x.startTime * a.fps >= start &&
          x.startTime * a.fps < end &&
          (x.text === word || (!!spoken && x.text.replaceAll(' ', '').includes(spoken.replaceAll(' ', ''))))
      )
    if (match)
      return {
        delay: Math.max(0, Math.round(match.startTime * a.fps) - start),
        estimated: match.timingSource === 'Estimated',
        sync: mode + ' ' + word
      }
  }
  const when = manual
    ? { frame: start + c.delay, estimated: false }
    : w && mode.startsWith('Word')
      ? {
          frame: Math.round((mode === 'Word End' ? w.endTime : w.startTime) * a.fps),
          estimated: w.timingSource === 'Estimated'
        }
      : r
        ? timing(a, r, mode === 'Number' ? 'Word Start' : mode, word)
        : { frame: cue?.startFrame ?? start, estimated: true }
  return {
    delay: Math.min(end - start - 1, Math.max(0, when.frame - start)),
    estimated: when.estimated || when.frame < start || when.frame >= end,
    sync: mode + ' ' + word
  }
}
export function diff(a: D, b: D) {
  let cells = 0,
    changed = 0
  for (let i = 0; i < Math.min(a.rows.length, b.rows.length); i++) {
    const n = b.rows[i].filter((v, j) => v !== a.rows[i][j]).length
    cells += n
    if (n) changed++
  }
  return {
    rows: b.rows.length - a.rows.length,
    cells,
    changed,
    columns:
      b.columns.filter((c, i) => c.name !== a.columns[i]?.name || c.unit !== a.columns[i]?.unit).length +
      Math.max(0, a.columns.length - b.columns.length)
  }
}
