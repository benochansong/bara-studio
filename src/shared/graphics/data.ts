import { dataset, type Study, type Grid } from '../research/model'
import { binding, type GraphicDataBinding, type GraphicDocument } from './model'
export function researchBinding(
  study: Study,
  key: string,
  table: number,
  grid: Grid,
  row: number,
  column: number,
  previous?: GraphicDataBinding
) {
  const data = dataset(study, key, table, grid),
    source = study.sources.find((s) => s.asset.key === key && !s.merged)
  if (
    !source ||
    !data.approved ||
    !Number.isSafeInteger(row) ||
    !Number.isSafeInteger(column) ||
    row < 0 ||
    column < 0
  )
    throw Error('source')
  const cell = data.rows[row]?.[column]?.trim()
  if (!cell) throw Error('missing')
  const numeric = /^-?(?:0|[1-9]\d{0,13})(?:\.\d{1,10})?$/.test(cell)
  return binding.parse({
    id: previous?.id ?? crypto.randomUUID(),
    datasetId: study.id + '/' + key + '/' + table,
    sourceReferenceId: source.id,
    field: row + ':' + column,
    value: numeric ? Number(cell) : cell,
    valueType: numeric ? (cell.includes('.') ? 'Decimal' : 'Integer') : 'Category',
    displayFormat: previous?.displayFormat ?? '',
    unit: data.meta.unit,
    precision: cell.split('.')[1]?.length && numeric ? cell.split('.')[1].length : 0,
    locale: study.language === 'ko' ? 'ko-KR' : 'en-US',
    animationMode: previous?.animationMode ?? 'None',
    missingValuePolicy: 'Review'
  })
}
export function refreshData(d: GraphicDocument, b: GraphicDataBinding) {
  const current = d.dataBindings.find((x) => x.id === b.id)
  if (
    !current ||
    d.locked ||
    d.layers.some((l) => l.locked && l.binding === b.id) ||
    current.datasetId !== b.datasetId ||
    current.sourceReferenceId !== b.sourceReferenceId ||
    current.field !== b.field
  )
    throw Error('locked')
  return { ...d, dataBindings: d.dataBindings.map((x) => (x.id === b.id ? binding.parse(b) : x)) }
}
