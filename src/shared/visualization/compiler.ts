import { analyze, seed } from '../graphics/director'
import { brands, compose } from '../graphics/catalog'
import { element, type GraphicDocument, type MotionGraphicPlan } from '../graphics/model'
import { compileGraphics } from '../graphics/compiler'
import type { Project } from '../project'
import { digest } from '../duck/model'
import type { VisualizationDataset as D, ChartDocument as C } from './model'
import { inspect } from './validation'
import { recalculate } from './values'
export type Context = ReturnType<typeof analyze>
export function tiles(count: number, tall: boolean, i: number) {
  if (count === 1) return { x: 0.5, y: 0.5, w: 1, h: 1 }
  const cols = tall ? (count < 4 ? 1 : 2) : Math.min(3, Math.ceil(Math.sqrt(count))),
    rows = Math.ceil(count / cols)
  return {
    x: ((i % cols) + 0.5) / cols,
    y: (Math.floor(i / cols) + 0.5) / rows,
    w: 0.985 / cols,
    h: 0.98 / rows
  }
}
export function makeGraphic(
  a: Context,
  data: D,
  charts: C[],
  start: number,
  length: number,
  ko: boolean,
  b = brands[0]
) {
  const row = a.rows.find((r) => r.c.startFrame <= start && r.c.startFrame + r.c.durationFrames > start)
  const doc = compose(seed(a, row, start, start + length), 'g1', b, charts[0].title)
  doc.entry = doc.exit = 0
  doc.layers = []
  doc.visualization = { schemaVersion: 1, ko, panels: [], data, template: '' }
  return populate(doc, charts)
}
export function populate(doc: GraphicDocument, charts: C[], arrange = true) {
  const v = doc.visualization!,
    data = v.data
  const layers = doc.layers.filter((l) => !v.panels.some((c) => c.id === l.id))
  const out: GraphicDocument = {
    ...doc,
    name: (charts[0].title || data.name).slice(0, 200),
    visualization: { ...v, panels: charts },
    layers: [
      ...charts.map((c, i) => {
        const old = doc.layers.find((l) => l.id === c.id)
        const item = old ?? element(doc.brand, 'shape', { id: c.id, role: 'chart', effect: 'None' })
        return {
          ...item,
          name: (c.title || c.kind).slice(0, 200),
          ...(!old || (arrange && !item.locked) ? tiles(charts.length, doc.width < doc.height, i) : {})
        }
      }),
      ...layers
    ],
    dataBindings: charts.map((c) => ({
      id: c.id,
      field: c.ys.join(','),
      datasetId: data.id,
      sourceReferenceId: data.sources[data.columns[c.ys[0]]?.source ?? 0].id,
      valueType: c.kind === 'Race' ? 'Ranking' : 'Series',
      animationMode: 'Reveal',
      displayFormat: c.kind,
      unit: c.unit,
      precision: c.digits,
      locale: v.ko ? 'ko-KR' : 'en-US',
      missingValuePolicy: 'Review'
    }))
  }
  return out
}
export function approve(document: GraphicDocument, replace?: string): MotionGraphicPlan {
  const v = document.visualization!
  const warnings = v.panels.flatMap((c) => inspect(v.data, c))
  if (
    warnings.some((x) => x.level === 'Error') ||
    digest(recalculate(structuredClone(v.data)).rows) !== digest(v.data.rows)
  )
    throw Error('invalid')
  return {
    document,
    replace,
    status: 'Approved',
    source: 'Manual',
    confidence: 1,
    reason: 'Reviewed',
    warnings: [...new Set(warnings.map((x) => x.code))]
  }
}
export function applyCharts(p: Project, plans: MotionGraphicPlan[], offline: string[] = []) {
  for (const q of plans) {
    if (q.document.visualization?.data.projectId !== p.id) throw Error('stale')
    if (q.replace) {
      const clip = p.sequences
        .find((s) => s.id === p.activeSequenceId)
        ?.tracks.flatMap((t) => t.clips)
        .find((c) => c.id === q.replace)
      const prev = clip?.type === 'text' ? clip.text.motionGraphic?.visualization : undefined
      const v = q.document.visualization
      if (prev?.data.id === v.data.id) {
        if (
          prev.data.revision > v.data.revision ||
          (prev.data.frozen && v.data.frozen && digest(prev.data) !== digest(v.data)) ||
          (prev.data.revision === v.data.revision && digest(prev.data) !== digest(v.data))
        )
          throw Error('stale')
      }
    }
    approve(q.document, q.replace)
  }
  return compileGraphics(p, plans, offline)
}
