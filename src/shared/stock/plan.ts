import { active, type Project } from '../project'
import { sources, type Source } from '../visualPrompt/direction'
import { locked } from '../storyboard/model'
import { review } from '../storyboard/requirements'
import { empty, type Candidate, type Selection, type RecordItem, type License } from './model'
import { local, search, keywords, index, rank, usage, videoOf, remember } from './search'
import { defaults } from './model'
export const mixes = {
  'Real Footage Focus': [70, 15, 15],
  'Balanced Information': [40, 35, 25],
  'AI Illustration Focus': [10, 75, 15],
  Documentary: [50, 25, 25],
  Custom: [40, 35, 25]
}
export const scopes = [
  'Shot',
  'Scene',
  'Selection',
  'Chapter',
  'All',
  'Missing',
  'Real',
  'Images',
  'Replacement'
] as const
export type Scope = (typeof scopes)[number]
export function eligible(x: Source, scope: Scope, cur?: Source, ids: string[] = []) {
  switch (scope) {
    case 'Shot':
      return cur?.h.id === x.h.id
    case 'Scene':
      return cur?.s.id === x.s.id
    case 'Selection':
      return ids.includes(x.h.id)
    case 'Chapter':
      return cur?.s.chapter === x.s.chapter
    case 'Missing':
      return !x.h.asset
    case 'Real':
      return x.s.footage === 'Required'
    case 'Images':
      return x.h.visual.includes('Image')
    case 'Replacement':
      return !!x.h.asset
    default:
      return true
  }
}
export function plan(
  p: Project,
  offline: string[],
  scope: Scope,
  cur?: Source,
  ids: string[] = [],
  ratio = [40, 35, 25],
  max = 5,
  extra: Candidate[] = []
) {
  const b = p.ai?.storyboard
  if (!b) throw Error('board')
  if (ratio.length !== 3 || ratio.some((x) => x < 0) || ratio.reduce((n, x) => n + x, 0) !== 100)
    throw Error('ratio')
  const all = index([...local(p, offline), ...extra].filter((x) => !x.offline)),
    used = usage(p),
    refs = new Set(p.ai?.stock?.favorites)
  const rows = sources(b)
    .filter((x) => eligible(x, scope, cur, ids))
    .map((x, i) => {
      const queries = keywords('', x).queries
      const pct = (i * 37) % 100
      const type =
        x.s.footage === 'Required'
          ? 'Real'
          : x.h.asset || locked(b, x.s)
            ? x.h.visual
            : pct < ratio[0]
              ? 'Video'
              : pct < ratio[0] + ratio[1]
                ? 'Image'
                : 'Graphic'
      const length = (x.h.frames * b.rate.den) / b.rate.num
      const options = queries.length
        ? search(all, queries, defaults())
            .filter(
              (y) =>
                (x.s.footage !== 'Required' || y.origin === 'User Imported Footage') &&
                (!y.duration || y.duration >= length)
            )
            .map((y) =>
              rank(y, queries, length, b.width, b.height, used.get(y.media)?.length, refs.has(y.id))
            )
            .filter((c) => c.evidence[0].value !== null && c.evidence[0].value >= 0.5)
            .sort((a, b) => b.score - a.score)
        : []
      return { shot: x.h.id, scene: x.s.id, queries, ids: options.slice(0, max).map((r) => r.x.id), type }
    })
  return { id: crypto.randomUUID(), board: b.id, revision: b.revision, at: Date.now(), scope, ratio, rows }
}
export const authorized = (l: License) =>
  !!l.checked &&
  l.state === 'Confirmed for Intended Use' &&
  l.rights.modification !== 'Restricted' &&
  l.rights.commercial !== 'Restricted'
export const canDownload = (l: License) => authorized(l) && l.rights.storage === 'Allowed'
export function link(p: Project, v: Source, c: RecordItem, s: Selection, offline: string[], replace = false) {
  const board = p.ai?.storyboard,
    lib = p.ai?.stock ?? empty(),
    file = p.mediaAssets.find((a) => a.id === c.media)
  const row = board && sources(board).find((x) => x.h.id === v.h.id)
  if (
    !board ||
    !row ||
    row.digest !== v.digest ||
    s.revision !== board.revision ||
    s.shot !== v.h.id ||
    s.scene !== v.s.id ||
    s.item !== c.id ||
    s.media !== c.media
  )
    throw Error('stale')
  if (
    !file ||
    file.preview === 'unsupported' ||
    offline.includes(file.id) ||
    !['video', 'image'].includes(file.type)
  )
    throw Error('offline')
  if (!authorized(c.license)) throw Error('license')
  if (locked(board, row.s)) throw Error('locked')
  if (
    row.h.asset &&
    row.h.asset !== c.media &&
    (!replace || p.ai?.images?.results.some((r) => r.media === row.h.asset && r.locked))
  )
    throw Error('replace')
  const ai = file.source.type === 'aiGenerated',
    video = file.type === 'video',
    actual = [
      'Actual Event Footage',
      'Actual Location Footage',
      'Original Interview',
      'User Recorded Media'
    ].includes(s.role)
  if (
    (ai && s.role !== 'AI Generated Illustration') ||
    (!ai && s.role === 'AI Generated Illustration') ||
    p.ai?.images?.results.some((r) => r.media === file.id && r.status !== 'Approved')
  )
    throw Error('illustration')
  if (
    (row.s.footage === 'Required' && (!actual || !c.license.evidence.trim())) ||
    (actual &&
      (file.source.type !== 'local' ||
        !video ||
        file.source.role ||
        (s.role !== 'User Recorded Media' && !c.license.evidence.trim())))
  )
    throw Error('original')
  if (video) {
    const seconds = (v.h.frames * board.rate.den) / board.rate.num
    if (s.start < 0 || s.end - s.start < seconds - 0.00001 || s.end > (file.metadata.duration ?? 0) + 0.0001)
      throw Error('short')
    if (!s.repeat && segmentsForRepeat(p, s)) throw Error('repeat')
    if (s.audio !== 'Mute' && (!file.metadata.hasAudio || c.license.rights.sound !== 'Allowed'))
      throw Error('audio')
  }
  const next = structuredClone(board)
  const shot = next.scenes[row.index].shots[row.shotIndex]
  shot.review = 'Approved'
  shot.asset = c.media
  shot.visual = ai
    ? 'AI Image'
    : video
      ? file.source.type === 'stock'
        ? 'Stock Video'
        : 'Real Video'
      : 'Still Image'
  shot.disclosure = ai
    ? 'AI Generated'
    : actual
      ? 'Original'
      : s.role === 'Simulation'
        ? 'Simulation'
        : s.role === 'Reconstruction'
          ? 'Reconstruction'
          : 'Reference'
  next.revision++
  const stock = remember({ ...lib, links: [...lib.links.filter((a) => a.shot !== s.shot), s] }, c)
  return { ...p, ai: { ...p.ai!, stock, storyboard: next } }
}
function segmentsForRepeat(p: Project, s: Selection) {
  return p.ai?.stock?.links.some(
    (x) => x.shot !== s.shot && x.media === s.media && s.start < x.end - 0.00001 && s.end > x.start + 0.00001
  )
}
export function segment(p: Project, x: Candidate, v: Source) {
  const b = p.ai!.storyboard!,
    duration = (v.h.frames * b.rate.den) / b.rate.num
  return {
    id: crypto.randomUUID(),
    item: x.id,
    shot: v.h.id,
    scene: v.s.id,
    media: x.media,
    role: x.origin?.startsWith('AI ')
      ? ('AI Generated Illustration' as const)
      : x.provider === 'Local'
        ? ('Generic Reference Footage' as const)
        : ('Illustrative Stock Footage' as const),
    start: 0,
    end: videoOf(x) ? duration : 0,
    volume: 1,
    audio: 'Mute' as const,
    repeat: false,
    at: Date.now(),
    revision: b.revision
  }
}
export function union(list: [number, number][]) {
  let sum = 0,
    end = 0
  for (const [a, b] of [...list].sort((x, y) => x[0] - y[0])) {
    sum += Math.max(0, b - Math.max(a, end))
    end = Math.max(end, b)
  }
  return sum
}
export function coverage(p: Project, offline: string[]) {
  const b = p.ai?.storyboard
  if (!b) return
  const report = review(p, b, offline),
    rows = Array.from(report.byScene.values()).flat()
  const valid = rows.filter((v) => v.ready && v.h.review === 'Approved')
  const frames = union(valid.map((x) => [x.start, x.end]))
  const linked = new Set(valid.map((x) => x.h.id))
  const ranges = active(p).tracks.flatMap((t) =>
    t.clips
      .filter((c) => linked.has(c.metadata?.shot ?? '') && c.type !== 'audio')
      .map((c) => [c.startFrame, c.startFrame + c.durationFrames] as [number, number])
  )
  const unique = new Set(valid.map((x) => x.h.asset)),
    media = p.mediaAssets.filter((a) => unique.has(a.id))
  const by = (type: string) => media.filter((a) => a.source.type === type).length
  return {
    scenes: b.scenes.length,
    shots: rows.length,
    ready: valid.length,
    frames,
    total: b.total,
    missing: b.total - frames,
    video: valid.filter((v) => v.selected?.type === 'video').length,
    images: valid.filter((v) => v.selected?.type === 'image').length,
    offline: rows.filter((v) => v.status === 'Offline').length,
    review: rows.filter((v) => !!v.h.asset && !linked.has(v.h.id)).length,
    ai: by('aiGenerated'),
    stock: by('stock'),
    local: by('local'),
    duplicates: valid.length - media.length,
    bytes: media.reduce((n, x) => n + x.bytes, 0),
    placed: union(ranges),
    chapters: b.chapters.map((c) => ({
      id: c.id,
      total: rows.filter((r) => r.s.chapter === c.id).length,
      ready: valid.filter((r) => r.s.chapter === c.id).length
    }))
  }
}
export function credits(p: Project) {
  const lib = p.ai?.stock ?? empty(),
    clips = active(p).tracks.flatMap((t) => t.clips)
  return lib.records.flatMap((x) => {
    const uses = clips
      .filter((c) => c.assetId === x.media)
      .map((c) => ({
        scene: c.metadata?.scene,
        shot: c.metadata?.shot,
        start: c.startFrame,
        length: c.durationFrames,
        source: c.sourceSeconds
      }))
    if (!uses.length) return []
    return [
      {
        title: x.title,
        creator: x.creator,
        provider: x.provider,
        source: x.page,
        profile: x.author,
        terms: x.license.url,
        checked: x.license.checked,
        acquired: x.acquired,
        required: x.license.attribute,
        uses
      }
    ]
  })
}
export function creditText(x: Pick<RecordItem, 'title' | 'creator' | 'provider' | 'page'>) {
  return [x.title, x.creator, x.provider, x.page].filter(Boolean).join(' · ')
}
