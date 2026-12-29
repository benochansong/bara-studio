import type { Project } from '../project'
import { active } from '../project'
import { traceMedia } from '../imageGen/origin'
import { type Source } from '../visualPrompt/direction'
import {
  type Book,
  type Candidate,
  type Filter,
  type Provider,
  type RecordItem,
  type Range,
  type Rendition,
  fresh
} from './model'
const lexicon: [RegExp, string[]][] = [
  [
    /전기|배전반|전력|electri/i,
    [
      'Industrial Electrician',
      'Electrical Maintenance',
      'Electrical Control Panel',
      'Electrician Inspecting Control Panel'
    ]
  ],
  [/산업안전|안전|보호구|safety/i, ['Industrial Safety Inspection', 'Factory Safety', 'Construction Safety']],
  [/공조|냉동|냉방|hvac/i, ['HVAC Technician', 'Air Conditioning Maintenance', 'Refrigeration Equipment']],
  [/보일러|에너지|energy/i, ['Boiler Room', 'Industrial Heating', 'Energy Management']],
  [/배관|plumb/i, ['Plumber', 'Pipe Fitter', 'Industrial Piping Technician']],
  [/용접|weld/i, ['Industrial Welding', 'Welder', 'Metal Fabrication']],
  [
    /반도체|semiconductor/i,
    ['Semiconductor Factory Robotic Arm', 'Semiconductor Manufacturing', 'Cleanroom Automation']
  ],
  [
    /로봇|자동화|robot/i,
    ['Industrial Robot Assembly', 'Robotic Arm Factory', 'Automated Manufacturing', 'Robotic Production Line']
  ],
  [/데이터\s*센터|서버|server/i, ['Data Center Interior', 'Server Rack', 'Cooling System']],
  [/산업|공장|factory/i, ['Industrial Factory', 'Production Line']],
  [/사무실|직장|office/i, ['Office Worker', 'Office Interior']],
  [/도시|야경|city/i, ['City Skyline', 'City at Night']],
  [/서재|공부|책상|책|study/i, ['Study Room', 'Open Book on Desk', 'Reading Lamp']],
  [/퇴근|버스|commute/i, ['Evening Commute', 'City Bus']],
  [/공원|산책|park/i, ['Morning Park Walk', 'Walking Outdoors']],
  [/연구|실험실|laboratory/i, ['Laboratory Research', 'Scientist Working']],
  [/자연|숲|나무|forest/i, ['Forest', 'Nature Landscape']]
]
export const unique = (a: string[]) => [...new Set(a.map((x) => x.trim()).filter(Boolean))]
export function keywords(text: string, v?: Source) {
  const s = v?.plan.stock
  const hints = s ? [...s.primaryKeywords, ...s.secondaryKeywords] : []
  const lex = lexicon.flatMap(([pattern, list]) =>
    pattern.test([text, ...hints, v?.body].join(' ')) ? list : []
  )
  const english = unique([
    ...lex,
    ...(s?.englishKeywords ?? []),
    ...(/^[a-z\s-]+$/i.test(text) ? [text] : [])
  ]).filter((x) => /[a-z]/i.test(x))
  const korean = unique([text, ...hints]).filter((x) => /[가-힣]/.test(x))
  const queries = unique([text, ...english, ...korean, ...(s && s.action ? [hints[0] + ' ' + s.action] : [])])
    .map((x) => x.slice(0, 100))
    .slice(0, 12)
  return {
    english,
    korean,
    queries,
    exclude: s?.excludedKeywords ?? [],
    camera: s?.shot,
    mood: s?.mood,
    place: s?.environment
  }
}
export function local(p: Project, offline: string[], catalog = false): Candidate[] {
  const lib = p.ai?.stock,
    stored = new Map(lib?.records.filter((x) => x.media).map((x) => [x.media, x])),
    folders = new Map(p.folders.map((x) => [x.id, x.name]))
  const down = new Set(offline),
    ids = new Set(lib?.catalog),
    index = new Map(p.ai?.images?.results.map((r) => [r.media, r]))
  const jobs = new Map(p.ai?.images?.jobs.map((j) => [j.id, j]))
  return p.mediaAssets.flatMap((a) => {
    if (!['video', 'image'].includes(a.type) || (catalog && !ids.has(a.id))) return []
    const r = index.get(a.id),
      src = a.source,
      m = a.metadata,
      video = a.type === 'video',
      storedItem = stored.get(a.id),
      provider = storedItem?.provider ?? (catalog ? 'Catalog' : 'Local')
    const folder = folders.get(a.folderId ?? '') ?? a.absolutePath.split(/[\\/]/).at(-2) ?? ''
    const origin = r
      ? traceMedia(p, a.id).kind
      : (src.role ??
        (src.type === 'stock'
          ? video
            ? 'Stock Video'
            : 'Stock Image'
          : src.type === 'aiGenerated'
            ? 'AI Generated Image'
            : video
              ? 'User Imported Footage'
              : 'User Imported Image'))
    const width = m.width ?? undefined,
      height = m.height ?? undefined
    const x: Candidate = {
      id: 'local-' + a.id,
      externalId: a.id,
      at: 0,
      media: a.id,
      title: a.name,
      page: src.url.split(/[?#]/)[0].slice(0, 1024),
      creator: src.creator,
      author: '',
      memo: '',
      acquired: 0,
      hash: r?.hash ?? '',
      tags: [],
      license: { ...fresh(provider), name: a.license, notes: src.usage.slice(0, 3000) },
      ...storedItem,
      provider,
      kind: video ? 'Video' : 'Photo',
      width,
      height,
      origin,
      offline: down.has(a.id),
      duration: m.duration ?? undefined,
      folder,
      description: [
        folder,
        a.originalName,
        a.notes,
        ...a.tags,
        a.createdAt,
        a.modifiedAt,
        r?.notes,
        jobs.get(r?.job ?? '')?.prompt
      ].join(' '),
      files: [
        {
          id: a.id,
          width,
          height,
          format: a.extension,
          bytes: a.bytes,
          quality: 'Local',
          fps: m.frameRate ?? undefined
        }
      ]
    }
    return [x]
  })
}
export const termsOf = (x: Candidate) =>
  [x.title, x.description, ...x.tags, x.memo, x.origin, x.creator].join(' ').normalize('NFKC').toLowerCase()
const ignored = new Set([
  'and',
  'is',
  'an',
  'in',
  'the',
  'or',
  'of',
  'on',
  'to',
  'with',
  'at',
  'by',
  'for',
  'from',
  'shot',
  'detail',
  'documentary',
  'scene',
  'establishing'
])
const split = (s: string) =>
  s
    .toLowerCase()
    .split(/[\s,;._/()|]+/u)
    .filter((w) => w.length > 1 && !ignored.has(w))
export const match = (hay: string, s: string) => {
  const terms = split(s)
  return terms.length ? terms.filter((w) => hay.includes(w)).length / terms.length : 0
}
export const videoOf = (c: Candidate) => c.kind === 'Video' || c.kind === 'Animation'
export function fits(x: Candidate, f: Filter, hay = termsOf(x)) {
  const v = videoOf(x),
    w = x.width ?? 0,
    h = x.height ?? 0,
    t = x.duration
  if (
    f.kind !== 'All' &&
    !(f.kind === 'Video' ? v : f.kind === 'AI' ? x.origin?.startsWith('AI ') : x.kind === f.kind)
  )
    return false
  if (w < f.width || h < f.height) return false
  if (
    f.direction !== 'Any' &&
    (!h || !w || f.direction !== (w === h ? 'Square' : w > h ? 'Landscape' : 'Portrait'))
  )
    return false
  if (f.ratio) {
    const [a, b] = f.ratio.split(':').map(Number)
    if (!(a > 0 && b > 0 && h && Math.abs(w / h - a / b) < 0.035)) return false
  }
  if ((f.min || f.max) && (!v || !t || t < f.min || (f.max && t > f.max))) return false
  if (
    (f.fps && !x.files.some((r) => r.fps && r.fps >= f.fps - 0.1)) ||
    (f.format && !x.files.some((r) => r.format?.toLowerCase().includes(f.format.toLowerCase())))
  )
    return false
  if (f.color && x.provider === 'Local' && !hay.includes(f.color.toLowerCase()) && x.color !== f.color)
    return false
  if (f.category && x.provider !== 'Pixabay' && !hay.includes(f.category.toLowerCase())) return false
  return (!f.include || match(hay, f.include) === 1) && (!f.exclude || !match(hay, f.exclude))
}
export const index = (results: Candidate[]) => results.map((x) => ({ x, hay: termsOf(x) }))
export function search(items: ReturnType<typeof index>, queries: string[], f: Filter) {
  return items
    .filter(
      ({ x, hay }) =>
        (!queries.length || queries.some((q) => match(hay, q) > 0 || hay.includes(q.toLowerCase()))) &&
        fits(x, f, hay)
    )
    .map(({ x }) => x)
}
export function dedupe(items: Candidate[]) {
  const ids = new Set<string>(),
    pages = new Set<string>(),
    hash = new Set<string>()
  return items.filter((x) => {
    if (ids.has(x.id) || (x.page && pages.has(x.page) && !x.media) || (x.hash && hash.has(x.hash)))
      return false
    ids.add(x.id)
    pages.add(x.page)
    hash.add(x.hash)
    return true
  })
}
export function best(files: Rendition[], width = 1920, height = 1080) {
  const rank = (x: Rendition) =>
    Math.abs((x.width ?? 0) * (x.height ?? 0) - width * height) * ((x.width ?? 0) < width ? 2 : 1)
  return [...files].sort((a, b) => rank(a) - rank(b))[0]
}
export function usage(p: Project) {
  const map = new Map<string, [number, number][]>()
  for (const c of active(p).tracks.flatMap((t) => t.clips)) {
    if (!c.assetId || c.type === 'audio') continue
    const list = map.get(c.assetId) ?? []
    list.push([c.sourceSeconds?.start ?? 0, c.sourceSeconds?.end ?? 0])
    map.set(c.assetId, list)
  }
  return map
}
export function rank(
  x: Candidate,
  q: string[],
  length: number,
  w: number,
  h: number,
  used = 0,
  favorite = false
) {
  const text = termsOf(x),
    score = Math.max(0, ...q.map((s) => match(text, s)))
  const evidence: { key: string; weight: number; value: number | null }[] = [
    { key: 'Subject', weight: 35, value: q.length ? score : null },
    { key: 'Visual', weight: 20, value: null },
    {
      key: 'Duration',
      weight: 15,
      value: videoOf(x) && length && x.duration ? Math.min(1, x.duration / length) : null
    },
    {
      key: 'Resolution',
      weight: 10,
      value: x.width && x.height ? Math.min(1, x.width / w, x.height / h) : null
    },
    {
      key: 'Framing',
      weight: 10,
      value:
        x.width && x.height ? Math.min((x.width * h) / (w * x.height), (x.height * w) / (x.width * h)) : null
    },
    { key: 'Variety', weight: 10, value: used ? 1 / (1 + used) : 1 }
  ]
  const divisor = evidence.reduce((n, r) => (r.value === null ? n : n + r.weight), 0)
  return {
    x,
    evidence,
    used,
    score: Math.min(
      100,
      Math.round((evidence.reduce((n, r) => n + r.weight * (r.value ?? 0), 0) * 100) / divisor) +
        (favorite ? 2 : 0)
    )
  }
}
export function segments(duration: number, length: number, used: [number, number][]): Range[] {
  if (length <= 0 || duration + 0.00001 < length) return []
  const gap = Math.max(0, duration - length)
  const starts = [
    ...new Set(
      [0.12, 0.5, 0.88, 0, 1, 0.3, 0.7]
        .map((v) => Number((v * gap).toFixed(5)))
        .concat(used.map((x) => x[1]).filter((t) => t <= gap))
    )
  ]
  return starts
    .map((start) => {
      const end = start + length,
        repeat = used.some(([a, b]) => a < end - 1e-5 && b > start + 1e-5)
      return { start, end, repeat, score: (repeat ? -50 : 50) + (start > 0 && end < duration ? 10 : 0) }
    })
    .sort((a, b) => b.score - a.score)
}
export function remember(b: Book, x: RecordItem) {
  return { ...b, records: [...b.records.filter((a) => a.id !== x.id), x] }
}
export const isExternal = (id: Provider): id is 'Pexels' | 'Pixabay' | 'Unsplash' =>
  id !== 'Local' && id !== 'Catalog'
