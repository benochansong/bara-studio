import { compose } from '../graphics/catalog'
import { seed } from '../graphics/director'
import { element, type Layer, type GraphicDocument } from '../graphics/model'
import { makeGraphic, type Context } from '../visualization/compiler'
import { chart } from '../visualization/model'
import { makeData, quantile, sum } from '../visualization/values'
import { brand, reveals, ornament, motion } from './catalog'
import { type RankingProject as R, type Ranked, type Chapter, type Scene, on } from './model'
import { years } from './calculate'
import { numberLabel, fmt, sourceLine, value, disclosure } from './script'
export function hidden(r: R, i: Ranked) {
  return (
    r.protect === 'Upcoming' ||
    (r.protect === 'Custom' && i.hidden) ||
    (r.protect === 'Winner' && i.rank === 1) ||
    (r.protect === 'Top3' && i.rank <= 3)
  )
}
export function comparison(a: Context, r: R, i: Ranked | undefined, s: Scene) {
  const ko = r.language === 'ko',
    race = s.kind === 'Race',
    trend = s.kind === 'Trend',
    m = r.criteria.find((c) => c.id === s.key) ?? r.criteria.find((c) => c.enabled)
  const known = r.snapshot.filter((row) => !i || row.displayOrder <= i.displayOrder || !hidden(r, row))
  const rows = known.flatMap((row) => {
    const n = row.breakdown.find((b) => b.key === m?.id)?.raw ?? (m ? row.values[m.id] : undefined)
    return n == null ? [] : [[row.title, String(n)]]
  })
  const data = race
    ? years(r).flatMap((y) => r.items.map((x) => [y, x.title, String(x.series[y])]))
    : trend && i
      ? Object.entries(i.series)
          .sort()
          .map(([y, n]) => [y, String(n)])
      : rows
  if (!data.length) return
  const header = race ? ['Year', 'Name', m?.name ?? ''] : ['', m?.name ?? s.heading]
  const d = makeData(r.projectId, header, data, r.title.slice(0, 200), 'Ranking')
  const src = race ? r.items : trend && i ? [i] : known
  d.sources = [...new Map(src.map((x) => [sourceLine(r, x) + x.source.status, x.source])).values()].slice(
    0,
    32
  )
  const c = chart(
    race ? 'Race' : trend ? 'Line' : rows.length === 1 ? 'Counter' : 'Horizontal',
    s.heading.slice(0, 300),
    race ? [1, 2] : [1]
  )
  c.subtitle = (
    race ? years(r)[0] + ' – ' + years(r).at(-1) : i ? numberLabel(r, i) + '   /   ' + i.title : r.title
  ).slice(0, 450)
  c.ties = r.ties === 'Priority' ? 'Ordinal' : r.ties
  c.direction = m?.ascending ? 'Ascending' : 'Descending'
  c.top = r.count
  c.unit = m?.unit ?? ''
  c.span = race ? s.frames : Math.round(Math.min(s.frames * 0.55, a.fps * 2))
  c.dynamic = race
  c.digits = m?.digits ?? 1
  if (!race && !trend) {
    const ns = rows.map((x) => +x[1]).sort((a, b) => a - b)
    c.note =
      'n = ' +
      ns.length +
      '     ' +
      (ko ? '평균 ' : 'Mean ') +
      fmt(+(sum(ns) / ns.length).toFixed(2)) +
      c.unit +
      '     ' +
      (ko ? '중앙값 ' : 'Median ') +
      fmt(quantile(ns, 0.5)) +
      c.unit
  }
  const doc = makeGraphic(a, d, [c], s.start, s.frames, ko, brand(r))
  if (s.caption && on(r, 'Subtitles')) Object.assign(doc.layers[0], { y: 0.43, h: 0.84 })
  return doc
}
export function graphic(a: Context, r: R, c: Chapter, s: Scene): GraphicDocument {
  const i = r.snapshot.find((x) => x.id === c.item),
    ko = r.language === 'ko',
    tall = a.format.height > a.format.width
  if (on(r, 'Charts') && ['Metric', 'Trend', 'Compare', 'Race'].includes(s.kind)) {
    const chart = comparison(a, r, i, s)
    if (chart) return chart
  }
  const b = brand(r),
    d = compose(seed(a, undefined, s.start, s.start + s.frames), 'g1', b, s.heading || 'Ranking', '', ko),
    l: Layer[] = []
  d.layers = l
  d.name = (s.heading || 'Ranking').slice(0, 160)
  d.sceneId = s.id
  const p = reveals[s.reveal],
    reveal = i && s.kind === 'Reveal',
    layout = i?.layout ?? r.layout
  d.entry = Math.max(1, Math.round((reveal ? p.seconds : 0.52) * a.fps))
  d.exit = s.transition === 'Cut' ? 0 : Math.round(a.fps * 0.22)
  const accent =
    reveal && s.reveal >= 40 ? ['#F6AD7B', '#D6E5F9', '#FFD476'][Math.min(2, s.reveal - 40)] : b.accent
  const effect: Layer['effect'] =
    s.transition === 'Cut'
      ? 'None'
      : s.transition === 'Slide'
        ? 'Slide Right'
        : s.transition === 'Scale'
          ? 'Scale Up'
          : 'Fade In'
  const box = (o: Partial<Layer>) => l.push(element(b, 'shape', { shape: 'Rectangle', effect: 'None', ...o }))
  const label = (text: string, y: number, size: number, options: Partial<Layer> = {}) => {
    if (text)
      l.push(
        element(b, 'text', { w: 0.86, h: 0.105, role: 'body', text, fontSize: size, y, effect, ...options })
      )
  }
  const media = !!s.media && a.p.mediaAssets.some((x) => x.id === s.media)
  if (!media) {
    box({ w: 1, h: 1, fill: b.background, role: 'background', gradient: b.background })
    box({
      x: 0.78,
      y: 0.15,
      w: tall ? 1.6 : 0.98,
      h: tall ? 0.94 : 1.72,
      opacity: 0.065,
      fill: accent,
      shape: 'Circle',
      channels: [motion('x', [0.85, 0.77], s.frames)]
    })
    box({
      x: 0.14,
      y: 0.91,
      w: tall ? 1.1 : 0.61,
      h: tall ? 0.65 : 1.08,
      outline: true,
      strokeWidth: 3,
      opacity: 0.18,
      shape: 'Ring'
    })
  } else box({ w: 1, h: 1, fill: '#051427', opacity: 0.23 })
  const white = media ? '#FFFFFF' : b.text
  const stamp = disclosure(r, i ? [i] : r.snapshot)
  const gen = media && a.p.mediaAssets.find((m) => m.id === s.media)?.source.type === 'aiGenerated'
  label(
    [stamp, gen ? (ko ? 'AI 삽화' : 'AI ART') : ''].filter(Boolean).join(' · ') ||
      'BARA   /   TOP ' + r.count,
    0.079,
    tall ? 31 : 26,
    { align: 'left', w: 0.86, h: 0.06, fill: white, effect: 'None', role: 'disclosure' }
  )
  if (i) {
    label(i.displayOrder + '   /   ' + r.snapshot.length, 0.079, 28, {
      align: 'right',
      w: 0.86,
      h: 0.055,
      fill: white,
      effect: 'None'
    })
    box({
      w: (0.86 * i.displayOrder) / r.snapshot.length,
      x: 0.07 + (0.43 * i.displayOrder) / r.snapshot.length,
      h: 0.003,
      y: 0.116,
      fill: accent
    })
    label(sourceLine(r, i), 0.79, tall ? 28 : 25, { fill: white, h: 0.05, weight: 400, role: 'source' })
  }
  if (reveal && i) {
    const start = i.rank === 1 && r.special ? Math.round(a.fps * r.suspense) : 0
    for (const o of ornament(s.reveal, tall, d.entry, accent)) box({ ...o, start })
    const n = numberLabel(r, i)
    const size = tall ? 164 : 158
    if ([20, 49].includes(s.reveal))
      for (let j = 0; j < 3; j++)
        label(String(i.rank + 3 - j), 0.347, size, {
          start: start + Math.floor((j * d.entry) / 5),
          end: start + Math.floor(((j + 1) * d.entry) / 5),
          h: 0.22,
          effect: 'None',
          opacity: 0.35
        })
    const at = start + ([20, 49].includes(s.reveal) ? Math.floor(d.entry * 0.6) : 0)
    label(n, 0.347, size, {
      start: at,
      h: 0.245,
      w: 0.68,
      effect: p.effect,
      role: 'number',
      fill: accent,
      weight: 900,
      channels: [motion('scale', [1 - (0.09 + (s.reveal % 6) * 0.04) * r.intensity, 1], d.entry)]
    })
    label(i.title, 0.622, tall ? 74 : 90, {
      role: 'title',
      h: 0.156,
      effect: 'Slide Up',
      start: start + Math.round(d.entry * 0.54)
    })
    label(
      i.subtitle && r.duration / r.count > 14
        ? i.subtitle
        : [r.criteria.find((x) => x.enabled)?.name, value(r, i)].filter(Boolean).join('   '),
      0.721,
      35,
      { start: start + Math.round(d.entry * 0.69), h: 0.052, weight: 500 }
    )
  } else if (s.kind === 'Summary') {
    const limit = r.summary === 'Top5' ? 5 : r.summary === 'Podium' ? 3 : 10
    const rows = r.snapshot.slice(Number(s.key), Number(s.key) + limit)
    label(s.heading, 0.154, 49, { align: 'left', role: 'title' })
    rows.forEach((row, j) => {
      const card = r.summary === 'Grid' || r.summary === 'Podium' || r.summary === 'Dashboard'
      const cols = r.summary === 'Podium' ? 3 : 2
      const y = card ? 0.235 + Math.floor(j / cols) * 0.119 : 0.245 + j * 0.058,
        base = { y, h: 0.052, start: Math.round(j * d.entry * (r.summary === 'Animated' ? 0.28 : 0.12)) }
      if (card) {
        const col = r.summary === 'Podium' ? [1, 0, 2][j] : j % cols
        const x = 0.08 + (0.84 / cols) * (col + 0.5),
          w = 0.8 / cols
        const cy = r.summary === 'Podium' ? 0.37 + [0, 0.1, 0.15][j] : y + 0.032
        box({
          x,
          y: cy,
          h: r.summary === 'Podium' ? 0.34 : 0.108,
          w,
          fill: accent,
          opacity: 0.085,
          shape: 'Rounded Rectangle',
          effect: 'Slide Up',
          start: base.start
        })
        label(numberLabel(r, row) + '   ' + row.title, cy - 0.019, 32, {
          ...base,
          x,
          y: cy - 0.019,
          w: w - 0.02,
          fill: accent
        })
        label(
          r.summary === 'Dashboard' && row.score != null ? fmt(row.score) + ' / 100' : value(r, row),
          cy + 0.023,
          29,
          { ...base, x, y: cy + 0.023, w: w - 0.02 }
        )
        return
      }
      if (r.summary === 'Bars' && row.score != null && row.score > 0) {
        const w = (0.84 * row.score) / 100
        box({
          w,
          x: 0.08 + w / 2,
          y,
          h: 0.052,
          opacity: 0.21,
          fill: accent,
          channels: [motion('w', [0.01, w], d.entry)]
        })
      }
      if (j % 2 === 0 && r.summary !== 'Vertical') box({ ...base, w: 0.88, fill: b.text, opacity: 0.055 })
      label(numberLabel(r, row), y, 32, { ...base, x: 0.14, w: 0.14, fill: accent, align: 'left' })
      label(row.title, y, 34, { ...base, x: 0.425, w: 0.43, align: 'left' })
      label(r.summary === 'Closing' ? sourceLine(r, row) : value(r, row), y, 32, {
        ...base,
        x: 0.785,
        w: 0.27,
        align: 'right'
      })
    })
  } else if (i) {
    const left = [1, 5, 7, 12].includes(layout),
      right = [2, 4, 8, 10].includes(layout),
      offset = tall || !media ? 0.5 : left ? 0.7 : right ? 0.3 : 0.5,
      w = offset === 0.5 ? (layout === 3 ? 0.66 : layout === 11 ? 0.72 : 0.84) : 0.46
    const y = media
      ? [0.6, 0.59, 0.59, 0.612, 0.51, 0.545, 0.59, 0.55, 0.57, 0.607, 0.525, 0.589, 0.536, 0.58, 0.6][layout]
      : 0.495
    const shape = ([4, 7, 10, 12].includes(layout) ? 'Rectangle' : 'Rounded Rectangle') as Layer['shape']
    if (layout === 9) {
      box({ y: 0.035, w: 1, h: 0.07, fill: '#090c14' })
      box({ y: 0.972, w: 1, h: 0.056, fill: '#090c14' })
    }
    if (layout === 4 || layout === 8)
      box({ w: 0.002, h: 0.35, x: offset === 0.5 ? 0.09 : 0.57, y, fill: accent })
    if (layout === 7 || layout === 12)
      box({
        x: offset - w * 0.44,
        w: 0.012,
        repeat: 9,
        dx: w * 0.11,
        h: 0.006,
        y: y - 0.13,
        fill: accent,
        effect: 'Fade In'
      })
    if (layout === 6 || layout === 5)
      box({ x: offset, w: w * 0.75, h: 0.012, y: y + 0.135, fill: accent, effect: 'Mask Reveal' })
    if (layout === 10 || layout === 13)
      box({
        x: 0.5,
        w: 0.86,
        h: 0.085,
        y: 0.207,
        fill: layout === 10 ? '#285AB9' : '#836438',
        opacity: 0.83,
        effect: 'Slide Right'
      })
    if (media)
      box({
        x: offset,
        y,
        w: w + 0.06,
        h: 0.31,
        fill: '#061323',
        opacity: layout === 0 ? 0.54 : 0.87,
        shape
      })
    else
      box({
        w,
        h: 0.36,
        y: 0.495,
        opacity: 0.08,
        fill: b.text,
        shape,
        effect: 'Mask Reveal'
      })
    label(numberLabel(r, i) + '   /   ' + i.title, 0.208, 42, { role: 'title', fill: white })
    label(s.heading, media ? y - 0.077 : 0.395, [5, 11].includes(layout) ? 68 : 49, {
      x: offset,
      w,
      fill: media ? '#93FFEA' : accent,
      h: 0.075
    })
    label(s.text, media ? y + 0.045 : 0.549, media ? 48 : 66, {
      x: offset,
      w,
      h: media ? 0.14 : 0.193,
      fill: white
    })
  } else {
    box({ w: 0.109, h: 0.007, y: 0.273, fill: accent, effect: 'Slide Right' })
    label(s.heading, 0.413, s.kind === 'Intro' ? 86 : 74, { h: 0.23, role: 'title' })
    label(s.text, 0.641, 43, {
      h: 0.235,
      fill: accent,
      weight: 500,
      effect: 'Slide Up',
      start: Math.round(d.entry * 0.6)
    })
  }
  return d
}
