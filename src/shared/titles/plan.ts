import { z } from 'zod'
import { active, clipSchema, initialTransform, sequenceSettings, type Project } from '../project'
import { action } from './motion'
import { brandFace, template } from './templates'
import { baseCounter, brand, decimal, ink, templateId, type Face, type Title } from './model'
import { imageIds } from './renderer'
import { reconcile } from '../transitions/timing'
export const kinds = [
  'opening',
  'chapter',
  'section',
  'ranking',
  'number',
  'lower',
  'card',
  'source',
  'closing',
  'callout'
] as const
const frame = z.int().min(0).max(999999999)
const row = z.object({
  title: z.string().trim().min(1).max(4000),
  subtitle: z.string().max(500).optional(),
  description: z.string().max(2000).optional(),
  kind: z.enum(kinds).optional(),
  rank: z.coerce.number().int().min(1).max(10000).optional(),
  previous: z.coerce.number().int().min(0).max(10000).optional(),
  value: decimal.optional(),
  unit: z.string().max(80).optional(),
  image: z.string().max(255).optional(),
  icon: z.string().max(60).optional(),
  accent: ink.optional(),
  background: ink.optional(),
  template: templateId.optional(),
  animation: z.int().min(1).max(40).optional(),
  start: frame.optional(),
  duration: frame.positive().optional()
})
export type Row = z.infer<typeof row>
const csv = (s: string) => {
  const lines: string[][] = []
  let fields: string[] = [],
    value = '',
    quoted = false
  for (let i = 0; i <= s.length; i++) {
    const ch = s[i] ?? '\n'
    if (ch === '"') {
      if (quoted && s[i + 1] === '"') {
        value += '"'
        i++
      } else quoted = !quoted
    } else if ((ch === ',' || ch === '\n') && !quoted) {
      fields.push(value.trim())
      value = ''
      if (ch === '\n') {
        if (fields.some(Boolean)) lines.push(fields)
        fields = []
      }
    } else value += ch
  }
  if (quoted || lines.length < 2) throw Error('titleInvalid')
  const names = lines.shift()!
  return lines.map((values) =>
    Object.fromEntries(names.flatMap((k, i) => (values[i] ? [[k, values[i]]] : [])))
  )
}
const map: Record<string, string> = {
  직업명: 'title',
  제목: 'title',
  순위: 'rank',
  '기존 순위': 'previous',
  부제: 'subtitle',
  설명: 'description',
  값: 'value',
  연봉: 'value',
  단위: 'unit',
  시작: 'start',
  길이: 'duration'
}
export function parseRows(s: string, mode: 'json' | 'csv' | 'plain') {
  if (s.length > 2000000) throw Error('titleInvalid')
  const raw =
    mode === 'json'
      ? JSON.parse(s)
      : mode === 'csv'
        ? csv(s)
        : s
            .split(/\r?\n/)
            .filter((v) => v.trim())
            .map((title) => ({ title }))
  const rows = Array.isArray(raw) ? raw : [raw]
  if (!rows.length || rows.length > 2000) throw Error('titleInvalid')
  return rows.map((value) => {
    const obj = Object.fromEntries(
      Object.entries(value).map(([k, v]) => [Object.hasOwn(map, k) ? map[k] : k, v])
    )
    if (obj.value !== undefined) {
      if (typeof obj.value === 'number' && Math.abs(obj.value) > Number.MAX_SAFE_INTEGER)
        throw Error('titleInvalid')
      const match = /^([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)([^\d.,]*)$/.exec(String(obj.value))
      if (!match) throw Error('titleInvalid')
      obj.value = match[1].replaceAll(',', '')
      obj.unit ??= match[2]
    }
    if (obj.rank !== undefined) obj.rank = String(obj.rank).replace(/위$/, '')
    for (const k of ['template', 'animation', 'start', 'duration'])
      if (obj[k] !== undefined) obj[k] = Number(obj[k])
    return row.parse(obj)
  })
}
export function sources(
  p: Project,
  what: 'selected' | 'markers' | 'track' | 'sequence' | 'script',
  ids: string[],
  track: string
): Row[] {
  const seq = active(p)
  if (what === 'markers')
    return seq.markers.map((m) => ({
      title: m.name,
      description: m.comment,
      start: m.frame,
      duration: m.durationFrames || undefined
    }))
  if (what === 'script')
    return p.scriptScenes.map((v) => ({ title: v.script, duration: v.durationFrames || undefined }))
  return seq.tracks
    .filter((t) => what !== 'track' || t.id === track)
    .flatMap((t) => t.clips)
    .filter((c) => c.type !== 'audio' && c.type !== 'text' && (what !== 'selected' || ids.includes(c.id)))
    .sort((a, b) => a.startFrame - b.startFrame)
    .map((c) => ({ title: c.name, start: c.startFrame, duration: c.durationFrames }))
}
export function titleClip(
  text: Face,
  trackId: string,
  startFrame: number,
  durationFrames: number,
  id: string = crypto.randomUUID()
): Title {
  return {
    type: 'text',
    assetId: null,
    id,
    trackId,
    startFrame,
    durationFrames,
    sourceInFrame: 0,
    sourceOutFrame: durationFrames,
    name: text.value.trim().slice(0, 160) || 'Title',
    enabled: true,
    transform: { ...initialTransform },
    effects: [],
    keyframes: [],
    text,
    labelColor: '#7157d9'
  }
}
const config = z.object({
  start: frame,
  duration: frame.positive(),
  track: z.string().optional(),
  template: templateId.optional(),
  brand: brand.optional(),
  kind: z.enum(kinds).optional(),
  animation: z.int().min(1).max(40).optional(),
  style: z.int().min(0).max(9).optional(),
  medals: z.boolean().optional(),
  reverse: z.boolean().optional(),
  linked: z.boolean().optional(),
  follow: z.boolean().optional()
})
export type Options = z.infer<typeof config>
export const titlePlan = z.object({
  planId: z.string(),
  schemaVersion: z.literal(1),
  projectId: z.string(),
  sequenceId: z.string(),
  sourceRevision: frame,
  brandKitId: z.string().optional(),
  templateIds: z.array(templateId),
  targetTrackIds: z.array(z.string()),
  generatedTitles: z.array(clipSchema).max(2000),
  generatedGraphics: z.array(z.string()),
  generatedAnimations: z.array(z.string()),
  sourceData: z.array(row).max(2000),
  warnings: z.array(z.string()),
  conflicts: z.array(z.string()),
  validationResult: z.boolean(),
  options: config
})
export type TitlePlan = z.infer<typeof titlePlan>
export function createTitlePlan(
  p: Project,
  rev: number,
  data: Row[],
  input: Options,
  check?: (f: Face) => string[]
) {
  const o = config.parse(input),
    seq = active(p),
    r = sequenceSettings(p).frameRate
  const sourceData = z.array(row).min(1).max(2000).parse(data)
  const plan: TitlePlan = {
    planId: crypto.randomUUID(),
    schemaVersion: 1,
    sequenceId: seq.id,
    projectId: p.id,
    sourceRevision: rev,
    brandKitId: o.brand?.id,
    templateIds: [],
    targetTrackIds: [],
    generatedTitles: [],
    generatedGraphics: [],
    generatedAnimations: [],
    sourceData,
    warnings: [],
    conflicts: [],
    validationResult: true,
    options: o
  }
  const tracks = seq.tracks
    .filter(
      (t) =>
        t.kind === 'video' && t.visible && !t.locked && t.enabled !== false && (!o.track || t.id === o.track)
    )
    .sort((a, b) => Number(b.id === 'V4') - Number(a.id === 'V4'))
  const refs = new Set(p.mediaAssets.filter((a) => a.type === 'image').map((a) => a.id))
  let cursor = o.start
  for (const item of o.reverse ? [...sourceData].reverse() : sourceData) {
    const kind =
      item.kind ?? o.kind ?? (item.rank ? 'ranking' : item.value !== undefined ? 'number' : 'opening')
    const id =
      item.template ??
      o.template ??
      [o.brand?.title ?? 51, 10, o.brand?.subtitle ?? 9, 39, 61, o.brand?.lower ?? 41, 65, 69, 80, 66][
        kinds.indexOf(kind)
      ]
    const start = item.start ?? cursor,
      len = item.duration ?? o.duration
    cursor = start + len
    const track = tracks.find(
      (t) =>
        ![...t.clips, ...plan.generatedTitles].some(
          (c) => c.trackId === t.id && c.startFrame < cursor && c.startFrame + c.durationFrames > start
        )
    )
    if (!track || cursor > 999999999) {
      plan.conflicts.push(String(start))
      continue
    }
    const fps = r.num / r.den
    let f = template(id, item.title, fps)
    if (o.brand) f = brandFace(f, o.brand, o.linked)
    const d = f.design,
      g = d.graphic
    if (kind === 'callout' || kind === 'ranking' || kind === 'card' || kind === 'lower' || kind === 'number')
      g.kind = kind
    if (item.animation || o.animation || o.brand)
      d.entrance = action(item.animation ?? o.animation ?? o.brand!.animation, fps)
    if (d.entrance && [34, 36, 37].includes(d.entrance.id) && !item.animation && !o.animation)
      d.entrance = action(1, fps)
    for (const k of ['subtitle', 'description', 'icon', 'accent', 'image', 'rank', 'previous'] as const)
      if (item[k] !== undefined) Object.assign(g, { [k]: item[k] })
    if (o.style !== undefined) g.style = o.style
    if (o.medals !== undefined) g.medals = o.medals
    if (item.background) d.back.color = item.background
    if (kind === 'callout') {
      d.box.x = 0.32
      d.box.w = 0.44
      d.box.y = 0.32
    }
    if (o.follow) {
      const link = seq.tracks
        .flatMap((t) => t.clips)
        .find((c) => c.camera?.enabled && start >= c.startFrame && start < c.startFrame + c.durationFrames)
      if (link) {
        g.follow = kind === 'callout' ? 'focus' : 'camera'
        g.linkId = link.id
      } else plan.warnings.push('camera')
    }
    if (item.value !== undefined)
      d.counter = {
        ...baseCounter,
        to: item.value,
        places: item.value.split('.')[1]?.length ?? 0,
        suffix: item.unit ?? '',
        duration: Math.max(1, Math.round(len * 0.65))
      }
    else if (d.counter) {
      delete d.counter
      plan.warnings.push('value')
    }
    if (kind === 'ranking' && !item.rank) plan.warnings.push('rank')
    const c = titleClip(f, track.id, start, len)
    if (imageIds(c).some((id) => !refs.has(id))) plan.warnings.push('image')
    if (check) plan.warnings.push(...check(f))
    plan.generatedTitles.push(c)
    if (g.kind !== 'title' || d.counter) plan.generatedGraphics.push(c.id)
    if (d.entrance || d.exit || d.emphasis) plan.generatedAnimations.push(c.id)
    if (!plan.templateIds.includes(id)) plan.templateIds.push(id)
    if (!plan.targetTrackIds.includes(track.id)) plan.targetTrackIds.push(track.id)
  }
  plan.validationResult = !plan.conflicts.length && !!plan.generatedTitles.length
  return plan
}
export function validateTitlePlan(p: Project, rev: number, plan: TitlePlan) {
  const a = titlePlan.parse(plan),
    s = active(p)
  if (
    !a.validationResult ||
    a.sourceRevision !== rev ||
    a.projectId !== p.id ||
    a.sequenceId !== s.id ||
    a.conflicts.length ||
    !a.generatedTitles.length ||
    a.generatedTitles.length !== a.sourceData.length
  )
    throw Error('titleInvalid')
  const seen = new Set(p.sequences.flatMap((s) => s.tracks.flatMap((t) => t.clips.map((v) => v.id))))
  for (const [i, c] of a.generatedTitles.entries()) {
    const t = s.tracks.find((t) => t.id === c.trackId)
    if (
      c.type !== 'text' ||
      !c.text.design ||
      c.text.rejectedDesign !== undefined ||
      c.text.value.length > 20000 ||
      seen.has(c.id) ||
      !t ||
      t.kind !== 'video' ||
      t.locked ||
      !t.visible ||
      t.enabled === false ||
      !a.targetTrackIds.includes(t.id) ||
      !a.templateIds.includes(c.text.design.template) ||
      [...t.clips, ...a.generatedTitles.slice(0, i)].some(
        (v) =>
          c.trackId === v.trackId &&
          v.startFrame < c.startFrame + c.durationFrames &&
          v.startFrame + v.durationFrames > c.startFrame
      )
    )
      throw Error('titleInvalid')
    seen.add(c.id)
  }
  return a
}
export function previewTitlePlan(p: Project, rev: number, plan: TitlePlan) {
  const a = validateTitlePlan(p, rev, plan)
  return reconcile({
    ...p,
    sequences: p.sequences.map((s) =>
      s.id !== a.sequenceId
        ? s
        : {
            ...s,
            tracks: s.tracks.map((t) =>
              a.targetTrackIds.includes(t.id)
                ? {
                    ...t,
                    clips: [...t.clips, ...a.generatedTitles.filter((c) => c.trackId === t.id)].sort(
                      (a, b) => a.startFrame - b.startFrame
                    )
                  }
                : t
            )
          }
    )
  })
}
export const applyTitlePlan = previewTitlePlan
export const cancelTitlePlan = (a: TitlePlan) => ({ ...a, validationResult: false, generatedTitles: [] })
export const regenerateTitlePlan = (p: Project, rev: number, a: TitlePlan) =>
  createTitlePlan(p, rev, a.sourceData, a.options)
export const serializeTitlePlan = (a: TitlePlan) => JSON.stringify(titlePlan.parse(a))
