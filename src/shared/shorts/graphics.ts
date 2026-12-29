import type { Project } from '../project'
import { compose, brands } from '../graphics/catalog'
import { element, type Layer, type MotionGraphicPlan } from '../graphics/model'
import { analyze, seed } from '../graphics/director'
import { compileGraphics } from '../graphics/compiler'
import { makeGraphic, approve } from '../visualization/compiler'
import { chart } from '../visualization/model'
import { makeData } from '../visualization/values'
import { table } from '../oneclick/plan'
import type { Context } from './context'
import { criteria } from './ranking'
import type { Candidate, Options, Segment } from './schema'
export function graphics(p: Project, a: Context, o: Options, c: Candidate, rows: Segment[]) {
  const info = analyze(p),
    ko = o.language === 'ko',
    b = brands[o.style % brands.length],
    plans: MotionGraphicPlan[] = []
  for (const [i, x] of rows.entries()) {
    const n = x.offset,
      last = i === rows.length - 1,
      first = i === 0
    if (x.kind === 'Chart') {
      const src = a.chartData[0]
      let data = src?.data,
        panels = src?.panels
      if (o.data) {
        const { columns, rows: values, race } = table(o.data)
        data = makeData(p.id, columns, values, c.title.slice(0, 200), 'Shorts')
        Object.assign(data.sources[0], {
          publisher: o.source.slice(0, 200),
          status: o.sample ? 'Sample' : 'User'
        })
        const panel = chart(
          race ? 'Race' : values.length === 1 ? 'Counter' : 'Horizontal',
          c.title,
          race ? [1, 2] : [columns.length - 1]
        )
        panel.dynamic = race
        panel.subtitle = o.source.slice(0, 300)
        panel.unit = data.columns.at(-1)!.unit
        panels = [panel]
      }
      if (!panels || !data) throw Error('data')
      const doc = makeGraphic(
        info,
        structuredClone(data),
        panels.map((v) => ({ ...structuredClone(v), span: v.dynamic ? x.span : Math.min(x.span, 60) })),
        n,
        x.span,
        ko,
        b
      )
      if (doc.layers.length === 1) Object.assign(doc.layers[0], { x: 0.47, y: 0.448, w: 0.84, h: 0.7 })
      plans.push(approve(doc))
      continue
    }
    const d = compose(seed(info, undefined, n, n + x.span), 'g1', b, c.title, '', ko)
    d.sceneId = x.sourceId || c.id
    d.name = (x.title || c.title).slice(0, 125)
    d.layers = []
    d.entry = Math.max(2, 12 - o.pace * 2)
    d.exit = 0
    const warm = o.style === 6 || o.style === 7,
      accent = o.accent,
      ink = warm ? '#fff3de' : '#f3f7ff',
      dark = warm ? '#261b15' : '#091827',
      muted = warm ? '#d9bfa3' : '#a7bfd4'
    const box = (v: Partial<Layer>) =>
      d.layers.push(element(b, 'shape', { effect: 'None', shape: 'Rectangle', fill: dark, ...v }))
    const text = (value: string, y: number, size: number, v: Partial<Layer> = {}) => {
      if (value)
        d.layers.push(
          element(b, 'text', {
            text: value.slice(0, 4000),
            role: 'body',
            align: 'left',
            x: 0.466,
            y,
            w: 0.765,
            h: 0.072,
            fontSize: size,
            weight: 700,
            fill: ink,
            effect: 'None',
            ...v
          })
        )
    }
    const rank = x.rank > 0,
      media = !!x.visual && a.media?.type !== 'audio',
      quiz = o.mode === 'Quiz',
      full = media && !rank && !['Fit', 'Graphic', 'Split', 'Inset'].includes(o.layout)
    if (!media) box({ w: 1, h: 1, fill: dark })
    if (full) box({ w: 1, h: 1, opacity: 0.11 })
    const tag = rank
      ? ko
        ? a.rankingData?.category === 0
          ? '직업 탐색'
          : '순위 탐색'
        : 'RANKING'
      : quiz
        ? ko
          ? '학습 퀴즈'
          : 'QUIZ'
        : warm
          ? a.p.ai?.production?.creator?.request.channel || (ko ? '오늘의 생각' : 'REFLECTIONS')
          : ko
            ? '핵심 장면'
            : 'HIGHLIGHTS'
    const labelY = warm && full ? 0.49 : 0.125,
      hookY = warm && full ? 0.57 : 0.206
    if (media) {
      box({ x: 0.46, y: labelY, w: 0.81, h: 0.071, opacity: 0.88, shape: 'Rounded Rectangle', radius: 22 })
    }
    box({ x: 0.099, y: labelY, w: 0.013, h: 0.024, fill: accent })
    text(tag, labelY, 32, { x: 0.338, w: 0.435, fill: accent })
    text(String(i + 1).padStart(2, '0') + '   /   ' + String(rows.length).padStart(2, '0'), labelY, 28, {
      x: 0.72,
      w: 0.22,
      align: 'right'
    })
    const top = first ? c.hook : last ? c.closing : rank ? x.title : quiz ? x.title : ''
    if (top) {
      if (media)
        box({ x: 0.46, y: hookY, w: 0.81, h: 0.075, opacity: 0.77, shape: 'Rounded Rectangle', radius: 18 })
      text(top, hookY, 37, {
        w: 0.72,
        fill: ink,
        h: 0.065,
        effect: 'Fade In',
        end: first ? Math.min(x.span, Math.round(info.fps * 3)) : x.span
      })
    }
    if (rank) {
      const y = o.graphicY
      box({
        x: 0.225,
        y: y - 0.082,
        w: 0.274,
        h: 0.075,
        shape: 'Rounded Rectangle',
        radius: 36,
        fill: accent,
        effect: 'Slide Right'
      })
      text(ko ? x.rank + '위' : '#' + x.rank, y - 0.082, 53, {
        x: 0.225,
        w: 0.22,
        h: 0.058,
        align: 'center',
        fill: dark
      })
      text(x.topic, y + 0.011, 66, { w: 0.77, h: 0.102, effect: 'Slide Up' })
      box({
        x: 0.464,
        y: y + 0.147,
        w: 0.766,
        h: 0.146,
        shape: 'Rounded Rectangle',
        radius: 30,
        fill: '#15314a'
      })
      text(x.title, y + 0.113, 30, { x: 0.464, w: 0.682, h: 0.041, fill: accent })
      const fact = x.text.startsWith(x.title + '. ') ? x.text.slice(x.title.length + 2) : x.text
      text(fact, y + 0.166, 39, { x: 0.464, w: 0.682, h: 0.079, effect: 'Fade In' })
      const line = criteria(a)
      if (line) text(line, 0.795, 23, { h: 0.043, weight: 500, fill: muted })
    } else if (!media || quiz) {
      const countdown = quiz && /^\d$/.test(x.text)
      if (countdown)
        box({
          x: 0.466,
          y: 0.43,
          w: 0.42,
          h: (0.42 * o.width) / o.height,
          shape: 'Ring',
          fill: accent,
          stroke: accent,
          outline: true,
          strokeWidth: 6
        })
      text(countdown ? '' : x.title, 0.294, 44, { fill: accent, h: 0.074 })
      text(x.text || c.title, o.graphicY + 0.064, countdown ? 144 : quiz ? 53 : 64, {
        h: 0.236,
        fill: x.title === (ko ? '정답' : 'Answer') ? accent : ink,
        effect: countdown ? 'Pop In' : 'Slide Up',
        align: countdown ? 'center' : 'left'
      })
    } else if (first && !full && !rank) text(x.title, 0.28, 42, { h: 0.07 })
    if (last && first && c.closing)
      text(c.closing, hookY, 38, {
        start: Math.max(Math.round(3 * info.fps), x.span - Math.round(3 * info.fps))
      })
    if (
      x.reference ||
      o.sample ||
      a.p.mediaAssets.some((m) => m.id === x.visual && m.source.type === 'aiGenerated')
    ) {
      const source = [
        o.sample ? (ko ? '가상 자료' : 'SAMPLE') : '',
        a.p.mediaAssets.some((m) => m.id === x.visual && m.source.type === 'aiGenerated')
          ? ko
            ? 'AI 삽화'
            : 'AI illustration'
          : '',
        x.reference.replace(/ · Sample$/, '')
      ]
        .filter(Boolean)
        .join('   /   ')
      if (media && !rank) box({ x: 0.455, y: 0.8, w: 0.8, h: 0.036, opacity: 0.84 })
      text(source.slice(0, 85), rank ? 0.837 : 0.8, 25, { h: 0.036, fill: muted, weight: 500 })
    }
    if (x.kind === 'Source') {
      const start = Math.max(1, Math.round(((x.to - x.from) * info.fps) / a.fps))
      if (x.span - start > info.fps * 0.35)
        text(last ? c.closing || c.title : x.title || c.title, 0.46, 56, { h: 0.21, start, fill: accent })
    }
    const w = (0.75 * (i + 1)) / rows.length
    box({ x: 0.465, y: 0.086, w: 0.75, h: 0.003, fill: '#344557' })
    box({ x: 0.09 + w / 2, y: 0.086, w, h: 0.003, fill: accent, effect: 'Slide Right' })
    plans.push({
      document: d,
      source: 'Script',
      reason: 'Shorts',
      confidence: 1,
      warnings: [],
      status: 'Approved'
    })
  }
  return compileGraphics(p, plans)
}
