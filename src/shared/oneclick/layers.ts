import { active, type Project } from '../project'
import { compose, brands } from '../graphics/catalog'
import { element, type MotionGraphicPlan, type Layer } from '../graphics/model'
import { analyze, seed } from '../graphics/director'
import { compileGraphics } from '../graphics/compiler'
import { makeData } from '../visualization/values'
import { chart } from '../visualization/model'
import { makeGraphic, approve } from '../visualization/compiler'
import { table } from './plan'
import { type Request, type Shot } from './model'
export function layers(p: Project, r: Request, shots: Shot[]) {
  const a = analyze(p),
    ko = r.language === 'ko',
    tall = r.height > r.width,
    b = brands[r.graphicStyle]
  const plans: MotionGraphicPlan[] = []
  for (const [i, x] of shots.entries()) {
    if (r.data && i === Math.floor(shots.length / 2)) {
      const { columns, rows, race } = table(r.data)
      const d = makeData(p.id, columns, rows, r.topic.slice(0, 200), 'Creator')
      Object.assign(d.sources[0], { publisher: r.source.slice(0, 200), status: r.sample ? 'Sample' : 'User' })
      const c = chart(
        race ? 'Race' : rows.length === 1 ? 'Counter' : rows.length > 14 ? 'Line' : 'Horizontal',
        r.topic.slice(0, 300),
        race ? [1, 2] : [columns.length - 1]
      )
      c.subtitle = [columns.at(-1), r.sample ? (ko ? '가상 자료' : 'Sample data') : r.source]
        .join('   /   ')
        .slice(0, 400)
      c.unit = d.columns.at(-1)!.unit
      c.span = race ? x.frames : Math.min(Math.round(x.frames * 0.6), Math.round(a.fps * 2))
      c.dynamic = race
      const doc = makeGraphic(a, d, [c], x.start, x.frames, ko, b)
      doc.sceneId = x.id
      if (r.subtitles !== 'Off') Object.assign(doc.layers[0], { y: 0.43, h: 0.84 })
      plans.push(approve(doc))
      continue
    }
    if (!r.auto.includes('Graphics')) continue
    const first = !i,
      last = i === shots.length - 1,
      media = !!x.media,
      minimal = media && [5, 6, 7].includes(r.visualStyle)
    const chapter = first || shots[i - 1].chapter !== x.chapter
    if (minimal && !chapter && !last) continue
    const d = compose(seed(a, undefined, x.start, x.start + x.frames), 'g1', b, x.heading, '', ko)
    d.layers = []
    d.sceneId = x.id
    d.name = x.heading.slice(0, 150) || 'BARA'
    const box = (o: Partial<Layer>) =>
      d.layers.push(element(b, 'shape', { shape: 'Rectangle', effect: 'None', ...o }))
    const label = (text: string, y: number, fontSize: number, options: Partial<Layer> = {}) =>
      d.layers.push(
        element(b, 'text', {
          role: 'body',
          text,
          w: 0.83,
          h: 0.1,
          align: 'left',
          y,
          fontSize,
          effect: 'Fade In',
          ...options
        })
      )
    const white = media ? '#ffffff' : b.text,
      accent = minimal ? '#ffe5af' : b.accent
    if (!media) {
      box({ w: 1, h: 1, fill: b.background, role: 'background' })
      box({ x: 0.84, y: 0.35, w: tall ? 0.94 : 0.61, h: tall ? 0.53 : 1.08, opacity: 0.08, shape: 'Circle' })
      box({
        x: 0.84,
        y: 0.35,
        w: tall ? 0.81 : 0.54,
        h: tall ? 0.45 : 0.96,
        opacity: 0.23,
        shape: 'Ring',
        outline: true,
        strokeWidth: 2
      })
    } else if (minimal)
      box({
        x: 0.5,
        y: 0.64,
        w: 0.89,
        h: 0.25,
        fill: '#24150D',
        opacity: 0.65,
        effect: 'Fade In',
        shape: 'Rounded Rectangle'
      })
    else box({ x: 0.5, y: 0.5, w: 1, h: 1, fill: '#061529', opacity: first ? 0.46 : 0.38 })
    const top = minimal ? 0.58 : 0.13
    const generated = p.mediaAssets.find((m) => m.id === x.media)?.source.type === 'aiGenerated'
    const line = [
      r.channel || (!i ? r.topic : x.chapter + '    /    ' + r.topic),
      generated ? (ko ? 'AI 삽화' : 'AI illustration') : '',
      r.sample ? (ko ? '가상 자료' : 'Sample') : ''
    ]
      .filter(Boolean)
      .join('     ·     ')
    label(line.slice(0, 65), top, tall ? 30 : 27, {
      fill: minimal ? accent : white,
      h: 0.065,
      w: 0.82,
      weight: 500
    })
    const y = minimal ? 0.68 : media && !first ? 0.58 : 0.43
    if (!minimal) box({ w: 0.057, h: 0.006, x: 0.119, y: y - 0.15, fill: accent, effect: 'Slide Right' })
    label(
      (!media && !first ? x.script : x.heading).slice(0, 300),
      y,
      tall ? 58 : first ? 84 : minimal ? 53 : 63,
      { fill: white, w: 0.82, h: minimal ? 0.13 : 0.255, delay: 3 }
    )
    if (!minimal) {
      label(
        String(i + 1).padStart(2, '0') + '     /     ' + String(shots.length).padStart(2, '0'),
        0.755,
        tall ? 27 : 25,
        { fill: white, weight: 500, w: 0.82, h: 0.06 }
      )
      const w = (0.82 * (i + 1)) / shots.length
      box({ w, x: 0.09 + w / 2, y: 0.805, h: 0.004, fill: accent, effect: 'Slide Right' })
    }
    plans.push({
      document: d,
      source: 'Script',
      status: 'Approved',
      reason: 'Creator',
      confidence: 1,
      warnings: []
    })
  }
  const out = plans.length ? compileGraphics(p, plans) : p,
    s = active(out)
  const graphics = s.tracks.find((t) => t.id === 'V3')!,
    title = s.tracks.find((t) => t.id === 'V4')!
  for (const c of graphics.clips) {
    const x = shots.find((x) => x.start === c.startFrame)!
    if (x.voice || x.media) c.linkedGroupId = x.id
    if (x === shots[0] && (shots.length > 1 || !r.data)) {
      c.trackId = 'V4'
      title.clips.push(c)
    }
  }
  graphics.clips = graphics.clips.filter((c) => c.trackId === 'V3')
  return out
}
