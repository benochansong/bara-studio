import {
  type RankingProject as R,
  type Chapter,
  type Ranked,
  type Issue,
  type Scene,
  on,
  dataKey,
  fps,
  problem,
  changed
} from './model'
import type { Project, MediaAsset } from '../project'
import { digest } from '../duck/model'
import { settings, type Voice } from '../tts/model'
import { calculate } from './calculate'
import { story, revision, speak } from './script'
export const sourceKey = (p: Project) =>
  digest([
    p.id,
    p.activeSequenceId,
    p.settings,
    ...p.sequences
      .filter((s) => s.id === p.activeSequenceId)
      .map((s) => [s.tracks, s.markers, s.settings, s.captions, s.transitions]),
    p.mediaAssets.map((a) => [a.id, a.modifiedAt, a.license, a.absolutePath]),
    p.ai?.research
  ])
export const voiceKey = (r: R, s: Scene) => digest([s.script, s.spoken, r.speaker, r.speed, r.language])
export const speechRequest = (r: R, s: Scene, v: Voice) => ({
  text: s.script,
  spoken: s.spoken,
  settings: settings.parse({ ...v, rate: r.speed, profile: 'Natural' })
})
export function candidates(r: R, i: Ranked, assets: MediaAsset[], offline: string[] = []) {
  const terms = [i.title, ...i.aliases.split(','), i.group, ...i.title.split(' ')]
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
  return assets
    .flatMap((a) => {
      if (!['image', 'video'].includes(a.type) || !r.allowed.includes(a.id) || offline.includes(a.id))
        return []
      if (
        r.media === 'Graphic' ||
        (r.media === 'AI' && a.source.type !== 'aiGenerated') ||
        (r.media === 'Local' && a.source.type !== 'local') ||
        (r.media.startsWith('Stock') &&
          (a.source.type !== 'stock' || a.type !== r.media.substring(5).toLowerCase()))
      )
        return []
      const input = [a.name, a.notes, ...a.tags].join(' ').toLowerCase()
      const matches = [...new Set(terms.filter((x) => input.includes(x)))]
      const score =
        (i.media.includes(a.id) ? 100 : 0) + (matches.includes(terms[0]) ? 60 : 0) + matches.length * 8
      return score ? [{ id: a.id, score, matches }] : []
    })
    .sort((a, b) => b.score - a.score)
}
export function match(r: R, assets: MediaAsset[], offline: string[] = []) {
  for (const c of r.chapters) {
    const i = r.snapshot.find((i) => i.id === c.item)
    if (!i || c.locked) continue
    const found = on(r, 'Media') ? candidates(r, i, assets, offline) : []
    for (const s of c.scenes)
      if (!s.locked && s.kind === 'Image' && !s.edited.includes('media')) s.media = i.media[0] ?? found[0]?.id
  }
}
export type Scope =
  | 'All'
  | 'Selected'
  | 'Script'
  | 'Voice'
  | 'Media'
  | 'Graphics'
  | 'Charts'
  | 'Camera'
  | 'Transition'
  | 'Intro'
  | 'Summary'
  | 'Timing'
export function plan(p: Project, src: R, scope: Scope = 'All', selected = '', offline: string[] = []) {
  const r = structuredClone(src)
  if (!on(r, 'Calculate') && !['Editorial', 'Imported', 'Manual'].includes(r.mode)) r.mode = 'Manual'
  const { issues, ranked } = calculate(r)
  r.warnings = issues
  r.status = 'Draft'
  if (issues.some((i) => i.level === 'Error')) return r
  const old = new Map(r.chapters.map((c) => [c.id, c]))
  r.snapshot = ranked
  r.checkpoint = {}
  const focus = scope === 'Intro' || scope === 'Summary' ? 'section/' + scope : selected
  const fields: Partial<Record<Scope, (keyof Scene)[]>> = {
    Script: ['script', 'caption', 'spoken'],
    Media: ['media', 'prompt'],
    Camera: ['camera'],
    Transition: ['transition'],
    Graphics: ['reveal', 'heading', 'text'],
    Charts: ['key', 'heading', 'text'],
    Voice: ['voice', 'voiceKey']
  }
  const blocks = story(r)
  for (const c of r.chapters)
    if (!blocks.some((b) => b.id === c.id) && (c.locked || c.scenes.some((s) => s.locked || s.edited.length)))
      issues.push(problem('Error', 'lock', c.id, c.item))
  r.chapters = blocks.map((c) => {
    const before = old.get(c.id),
      item = ranked.find((i) => i.id === c.item)
    if (!before) return c
    const delta = before.revision !== c.revision,
      requested =
        scope === 'All' ||
        (scope !== 'Timing' && (scope === 'Summary' ? c.id.startsWith(focus) : focus === c.id))
    if (before.locked || c.locked || (!requested && !delta)) {
      if (delta) issues.push(problem('Error', 'lock', c.id, c.item))
      return { ...before, locked: c.locked || before.locked }
    }
    if (!requested && delta && scope !== 'Timing')
      issues.push(problem('Info', 'dependent', item?.title ?? c.id, c.item))
    const prev = new Map(before.scenes.map((s) => [s.id, s]))
    if (before.custom) {
      c.custom = true
      c.scenes = before.scenes.map((b) => c.scenes.find((s) => s.id === b.id) ?? b)
    }
    const fresh = c.scenes.map((s) => {
      const b = prev.get(s.id)
      if (!b) return s
      if (b.locked) {
        if (delta) issues.push(problem('Error', 'lock', s.heading, c.item, s.id))
        return b
      }
      const keys = fields[scope]
      if (keys && !delta && requested) {
        if (scope === 'Charts' && !['Metric', 'Compare', 'Trend', 'Race'].includes(s.kind)) return b
        const copy = { ...b }
        for (const k of keys) if (!b.edited.includes(k)) Object.assign(copy, { [k]: s[k] })
        s = copy
      }
      for (const k of b.edited) if (Object.hasOwn(b, k)) Object.assign(s, { [k]: b[k as keyof Scene] })
      s.edited = b.edited
      if (!s.edited.includes('spoken')) s.spoken = speak(s.script, r.language === 'ko')
      if (!s.edited.includes('caption')) s.caption = s.script
      if (delta && s.edited.length) issues.push(problem('Review', 'edited', s.heading, c.item, s.id))
      if (b.voice && !b.voiceKey) s.voice = b.voice
      if (b.voice && b.voiceKey === voiceKey(r, s) && !(requested && scope === 'Voice')) {
        s.voice = b.voice
        s.voiceKey = b.voiceKey
      }
      return s
    })
    for (const b of before.scenes)
      if (!fresh.some((s) => s.id === b.id) && (b.locked || b.edited.length))
        issues.push(problem('Error', 'lock', b.heading, c.item, b.id))
    if (!delta && scope !== 'All') c.scenes = before.scenes.map((s) => fresh.find((f) => f.id === s.id) ?? s)
    else c.scenes = fresh
    return c
  })
  if (r.chapters.length === 0) issues.push(problem('Error', 'empty'))
  r.datasetRevision = dataKey(r)
  r.sourceRevision = sourceKey(p)
  r.sequenceId = p.activeSequenceId
  r.updatedAt = new Date().toISOString()
  match(r, p.mediaAssets, offline)
  for (const c of r.chapters) {
    const i = r.snapshot.find((i) => i.id === c.item)
    if (i?.voice && r.voice !== 'None' && !c.locked) {
      c.scenes[0].voice = i.voice
      delete c.scenes[0].voiceKey
    }
    if (r.voice === 'None')
      for (const s of c.scenes) {
        delete s.voice
        delete s.voiceKey
      }
  }
  schedule(r, p.mediaAssets)
  r.status = issues.some((i) => i.level === 'Error') ? 'Draft' : 'Ready'
  return r
}
function spread(total: number, min: number[], weights: number[]) {
  const extra = Math.max(0, total - min.reduce((a, b) => a + b, 0)),
    sum = weights.reduce((a, b) => a + b, 0)
  let x = 0,
    last = 0
  return min.map((n, i) => {
    x += weights[i]
    const end = Math.round((x * extra) / (sum || 1)),
      v = n + end - last
    last = end
    return v
  })
}
export function schedule(r: R, assets: MediaAsset[]) {
  const rate = fps(r),
    f = (sec: number) => Math.round(sec * rate),
    map = new Map(assets.map((a) => [a.id, a]))
  const durations = r.chapters.map((c) =>
    c.scenes.map((s) => {
      const seconds = s.voice && map.get(s.voice)?.metadata.duration
      s.voiceFrames = seconds ? Math.ceil(seconds * rate) : 0
      s.delay = s.kind === 'Reveal' ? f(r.delay + (c.rank === 1 && r.special ? r.suspense : 0)) : 0
      const reading = s.script
        ? Math.ceil(((s.script.length / (r.language === 'ko' ? 5 : 14)) * rate) / r.speed)
        : 0
      return Math.max(
        2,
        f(s.seconds),
        s.delay + (s.voiceFrames || reading) + f(0.18),
        f(s.kind === 'Summary' ? 3 : s.kind === 'Reveal' ? 1.5 : 1)
      )
    })
  )
  const min = durations.map((ds, k) => {
    const c = r.chapters[k],
      i = r.snapshot.find((i) => i.id === c.item)
    return Math.max(
      ds.reduce((a, b) => a + b, 0),
      f(r.pace === 'Custom' ? (i?.duration ?? 0) : 0)
    )
  })
  const chapterWeights = r.chapters.map((c, k) => {
    if (c.scenes.every((s) => s.seconds > 0)) return 0
    if (!c.item)
      return c.scenes[0].kind === 'Race'
        ? 25
        : c.scenes[0].kind === 'Summary' || c.scenes[0].kind === 'Compare'
          ? 0.19
          : 0.1
    if (r.pace === 'Custom' && r.snapshot.find((i) => i.id === c.item)?.duration) return 0
    return r.pace === 'Weighted'
      ? c.rank === 1
        ? 1.75
        : c.rank! <= 3
          ? 1.35
          : 1
      : r.pace === 'Content'
        ? min[k]
        : 1
  })
  const target = f(r.duration)
  const lengths = spread(target, min, chapterWeights)
  let t = 0
  for (const [k, c] of r.chapters.entries()) {
    c.start = t
    c.frames = lengths[k]
    const lens = spread(
      c.frames,
      durations[k],
      c.scenes.map((s) => (s.seconds ? 0 : s.kind === 'Reveal' ? 0.55 : s.kind === 'Image' ? 1.25 : 1))
    )
    c.scenes.forEach((s, j) => {
      s.start = t
      s.frames = lens[j]
      t += lens[j]
    })
    c.frames = t - c.start
  }
  r.actual = t
  r.warnings = r.warnings.filter((w) => w.code !== 'duration')
  if (t !== target)
    r.warnings.push(problem('Warning', 'duration', Math.ceil(t / rate) + ' s / ' + r.duration + ' s'))
}
export function impacted(r: R) {
  const next = calculate(r).ranked
  return next
    .filter((i) => r.chapters.find((c) => c.item === i.id)?.revision !== revision(r, i))
    .map((i) => i.title)
}
export function checkPlan(p: Project, r: R) {
  if (
    r.projectId !== p.id ||
    p.activeSequenceId !== r.sequenceId ||
    changed(r) ||
    sourceKey(p) !== r.sourceRevision
  )
    throw Error('stale')
  if (r.status !== 'Approved' || r.warnings.some((w) => w.level === 'Error') || !r.chapters.length)
    throw Error('approval')
}
export function snippets(r: R) {
  return r.chapters
    .flatMap((c) => c.scenes)
    .filter((s) => s.script)
    .map((s) => s.script)
    .join('\n')
}
export type RankingProductionPlan = Pick<
  R,
  | 'id'
  | 'projectId'
  | 'sourceRevision'
  | 'datasetRevision'
  | 'snapshot'
  | 'chapters'
  | 'warnings'
  | 'status'
  | 'actual'
  | 'cost'
  | 'createdAt'
>
export type ChapterIssues = Map<Chapter['id'], Issue[]>
