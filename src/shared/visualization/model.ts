import { inspect } from './validation'
import { z } from 'zod'
import { ink } from '../titles/model'
export const kinds = [
  'Bar',
  'Horizontal',
  'Grouped',
  'Stacked',
  'Percent',
  'Line',
  'MultiLine',
  'Area',
  'StackedArea',
  'Pie',
  'Donut',
  'Scatter',
  'Bubble',
  'Radar',
  'Histogram',
  'Waterfall',
  'Funnel',
  'Treemap',
  'Heatmap',
  'Box',
  'Range',
  'Slope',
  'Lollipop',
  'Gauge',
  'Bullet',
  'Pictogram',
  'Timeline',
  'Gantt',
  'Candle',
  'Race',
  'Counter',
  'Map',
  'OHLC',
  'Card'
] as const
export type Kind = (typeof kinds)[number]
export const types = [
  'Text',
  'Integer',
  'Decimal',
  'Percentage',
  'Currency',
  'Date',
  'DateTime',
  'Duration',
  'Boolean',
  'Category',
  'Region'
] as const
export const calculations = [
  'Sum',
  'Average',
  'Median',
  'Min',
  'Max',
  'Count',
  'Difference',
  'Percentage',
  'Change',
  'Points',
  'Growth',
  'Cumulative',
  'Moving',
  'Rank',
  'Share',
  'Ratio',
  'Index',
  'CAGR'
] as const
export const statuses = [
  'Verified',
  'User',
  'Unverified',
  'Outdated',
  'Conflicting',
  'Sample',
  'Missing'
] as const
const key = z.string().min(1).max(320),
  text = z.string().max(500),
  index = z.int().min(0).max(127),
  frame = z.int().min(0).max(1e8)
export const reference = z.strictObject({
  id: key,
  publisher: text,
  datasetName: text,
  url: z.string().max(2048),
  publication: text,
  period: text,
  accessed: text,
  unit: text,
  method: text,
  notes: text,
  status: z.enum(statuses)
})
export const formula = z.strictObject({
  op: z.enum(calculations),
  field: index,
  base: index,
  period: z.number().positive().max(1e6)
})
const column = z.strictObject({
  name: key,
  type: z.enum(types),
  unit: z.string().max(32),
  nullable: z.boolean(),
  min: z.number().optional(),
  max: z.number().optional(),
  formula: formula.optional(),
  source: index.optional()
})
const rows = z.array(z.array(z.string().max(8192)).max(128)).max(100000)
export const dataset = z
  .strictObject({
    id: key,
    schemaVersion: z.literal(1),
    projectId: key,
    name: key,
    origin: key,
    revision: frame,
    columns: z.array(column).min(1).max(128),
    rows,
    original: rows,
    edits: z.array(z.string().max(64)).max(500000),
    primary: index.optional(),
    sources: z.array(reference).min(1).max(32),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
    frozen: z.boolean()
  })
  .refine(
    (d) =>
      d.rows.length * d.columns.length <= 500000 &&
      d.rows.every((r) => r.length === d.columns.length) &&
      d.columns.every(
        (c, i) =>
          (c.source ?? 0) < d.sources.length && (!c.formula || (c.formula.field < i && c.formula.base < i))
      )
  )
const pos = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)])
export const geography = z
  .array(z.strictObject({ key, paths: z.array(z.array(pos).min(1).max(50000)).max(500) }))
  .max(5000)
  .refine((g) => g.reduce((s, f) => s + f.paths.reduce((a, p) => a + p.length, 0), 0) <= 100000)
export const panel = z.strictObject({
  id: key,
  kind: z.enum(kinds),
  x: index,
  ys: z.array(index).min(1).max(12),
  title: text,
  subtitle: text,
  note: text,
  start: frame,
  span: frame,
  delay: frame,
  stagger: frame,
  easing: z.enum(['Linear', 'Smooth', 'Out', 'Step']),
  keys: z.array(z.tuple([frame, z.number().min(0).max(1)])).max(500),
  sync: text,
  estimated: z.boolean(),
  locked: z.boolean(),
  sort: z.boolean().optional(),
  top: z.int().min(1).max(100),
  direction: z.enum(['Descending', 'Ascending']),
  ties: z.enum(['Competition', 'Dense', 'Ordinal']),
  dynamic: z.boolean(),
  pause: z.number().min(0).max(0.9),
  unit: z.string().max(32),
  prefix: z.string().max(32),
  digits: z.int().min(0).max(10),
  compact: z.boolean(),
  round: z.enum(['Nearest', 'Floor', 'Ceil', 'Truncate']),
  from: z.number(),
  reference: z.number().optional(),
  forecast: frame.optional(),
  currency: z.string().max(20),
  calendar: z.boolean(),
  period: z.int().min(1).max(10000),
  western: z.boolean(),
  normalize: z.boolean(),
  grid: z.boolean(),
  labels: z.boolean(),
  legend: z.boolean(),
  gradient: z.boolean(),
  transparent: z.boolean(),
  ticks: z.int().min(2).max(12),
  padding: z.number().min(0).max(0.22),
  palette: z.array(ink).max(40),
  focus: frame.optional(),
  offset: frame,
  limit: frame,
  source: z.enum(['Bottom', 'Right', 'End']),
  mapMode: z.enum(['Fill', 'Bubble', 'Marker', 'Route']),
  geo: geography.optional(),
  cutoffs: z.array(z.number()).max(12),
  caption: text
})
export const visualization = z
  .strictObject({
    schemaVersion: z.literal(1),
    data: dataset,
    ko: z.boolean(),
    panels: z.array(panel).min(1).max(12),
    template: text
  })
  .refine(
    (v) =>
      new Set(v.panels.map((p) => p.id)).size === v.panels.length &&
      v.panels.every(
        (p) =>
          [p.x, ...p.ys].every((i) => i < v.data.columns.length) &&
          !inspect(v.data, p).some((x) => x.level === 'Error')
      )
  )
export type ChartDocument = z.infer<typeof panel>
export type VisualizationDataset = z.infer<typeof dataset>
export type Formula = z.infer<typeof formula>
export type Source = z.infer<typeof reference>
export type Board = z.infer<typeof visualization>
export type Geo = z.infer<typeof geography>
export function chart(kind: Kind = 'Horizontal', title = '', ys = [1]): ChartDocument {
  return {
    id: crypto.randomUUID(),
    kind,
    title,
    ys,
    x: 0,
    subtitle: '',
    note: '',
    start: 0,
    span: 0,
    delay: 0,
    stagger: 0,
    easing: 'Smooth',
    keys: [],
    sync: '',
    estimated: false,
    locked: false,
    top: 10,
    direction: 'Descending',
    ties: 'Competition',
    dynamic: false,
    pause: 0.12,
    unit: '',
    digits: 0,
    compact: true,
    prefix: '',
    round: 'Nearest',
    from: 0,
    currency: '',
    calendar: true,
    period: 5,
    western: false,
    normalize: false,
    grid: true,
    labels: true,
    legend: true,
    gradient: true,
    transparent: false,
    ticks: 5,
    padding: 0.063,
    palette: [],
    offset: 0,
    limit: 0,
    source: 'Bottom',
    mapMode: 'Fill',
    cutoffs: [],
    caption: ''
  }
}
