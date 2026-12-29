import type { Project } from '../project'
import { current } from '../visualPrompt/model'
import { sources, sourceKey, type Source } from '../visualPrompt/direction'
import { references } from '../visualPrompt/profiles'
import { locked, type Shot } from '../storyboard/model'
import { stable } from '../sync/model'
import { type Job, type Mask, type Params, type Result, type Output, type Library, job, empty } from './model'
import { cloud, validate } from './workflow'
export const scopes = [
  'Shot',
  'Scene',
  'Selection',
  'Chapter',
  'Planned',
  'All',
  'Approved',
  'Missing',
  'Changed',
  'Review',
  'Failed'
] as const
export type Scope = (typeof scopes)[number]
export function inputs(p: Project, v?: Source) {
  const b = p.ai?.visualPrompts,
    d = b?.docs.find((x) => x.shot === v?.h.id),
    a = current(d),
    refs = b && d ? references(b, d) : undefined
  return {
    v,
    d,
    a,
    refs,
    fresh: !!(a && b && d && v && a.source === sourceKey(b, d, v)),
    approved: !!a && d?.approved === a.id
  }
}
export type Draft = {
  params: Params
  prompt: string
  negative: string
  ref: string
  parent: string
  mask?: Mask
  character?: string
}
export function make(p: Project, form: Draft, v?: Source, n = 0): Job {
  const { d, a, refs } = inputs(p, v),
    b = p.ai?.storyboard,
    t = Date.now(),
    s = form.params
  const seed = s.seed < 0 ? crypto.getRandomValues(new Uint32Array(1))[0] : (s.seed + n) >>> 0
  const data = job.parse({
    id: crypto.randomUUID(),
    project: p.id,
    board: v ? b?.id : '',
    chapter: v?.s.chapter ?? '',
    scene: v?.s.id ?? '',
    shot: v?.h.id ?? '',
    chapterNo: Math.max(0, b?.chapters.findIndex((c) => c.id === v?.s.chapter) ?? 0),
    sceneNo: v?.index ?? 0,
    shotNo: v?.shotIndex ?? 0,
    doc: d?.id ?? '',
    version: a?.id ?? '',
    revision: d?.revision ?? 0,
    digest: v ? stable(v.digest, d?.selected, d?.revision, refs?.versions) : '',
    prompt: form.prompt,
    negative: form.negative,
    profiles: form.character ? [form.character] : (refs?.ids ?? []),
    style: String(p.ai?.visualPrompts?.config.style ?? ''),
    ref: form.ref,
    parent: form.parent,
    mask: form.mask,
    settings: { ...s, seed },
    at: t,
    updated: t,
    phase: 'Queued',
    remote: '',
    reason: '',
    attempt: 0
  })
  if (v?.s.footage === 'Required') throw Error('original')
  validate(data)
  return data
}
export function stale(p: Project, j: Job) {
  if (p.id !== j.project) return true
  if (!j.shot) return false
  const b = p.ai?.storyboard,
    v = b && sources(b).find((v) => v.h.id === j.shot)
  if (!v || b?.id !== j.board || v.s.id !== j.scene) return true
  const { d, refs } = inputs(p, v)
  return j.digest !== stable(v.digest, d?.selected, d?.revision, refs?.versions)
}
export function targets(p: Project, scope: Scope, v: Source | undefined, selection: string[]) {
  const b = p.ai?.storyboard,
    lib = p.ai?.images ?? empty(),
    book = p.ai?.visualPrompts
  if (!b || !book) return []
  return sources(b)
    .filter((x) => {
      if (x.s.footage === 'Required') return false
      const { a, d, approved, fresh } = inputs(p, x)
      if (!a || !d || !fresh || d.manual.includes('sync')) return false
      const jobs = lib.jobs.filter((j) => j.shot === x.h.id),
        result = lib.results.filter((r) => jobs.some((j) => j.id === r.job))
      switch (scope) {
        case 'Shot':
          return v?.h.id === x.h.id
        case 'Scene':
          return v?.s.id === x.s.id
        case 'Chapter':
          return v?.s.chapter === x.s.chapter
        case 'Selection':
          return selection.includes(x.h.id)
        case 'Planned':
          return (
            approved &&
            book.jobs.some((j) => j.shot === d.shot && j.version === a.id && j.enabled && j.approved)
          )
        case 'Approved':
          return approved
        case 'Missing':
          return !result.length
        case 'Failed':
          return jobs.some((j) => j.phase === 'Failed') && !result.length
        case 'Changed':
          return !!result.length && jobs.some((j) => j.phase === 'Review' && stale(p, j))
        case 'Review':
          return result.some(
            (r) => r.status === 'Regenerate' || (r.status !== 'Approved' && r.flags.length > 0)
          )
        default:
          return true
      }
    })
    .sort((a, b) =>
      scope !== 'Planned'
        ? 0
        : book.jobs.find((j) => j.shot === a.h.id)!.rank - book.jobs.find((j) => j.shot === b.h.id)!.rank
    )
}
export function cost(list: Job[], lib: Library) {
  const prior = lib.results.filter(
    (r) => lib.jobs.find((j) => r.job === j.id)?.settings.model === list[0]?.settings.model
  )
  const average = prior.reduce((n, r) => n + r.ms, 0) / prior.length
  return {
    count: list.length,
    bytes: list.reduce((n, j) => n + j.settings.width * j.settings.height * 4, 0),
    estimated: list.reduce((n, j) => n + (cloud(j.settings) ? j.settings.unit : 0), 0),
    ms: prior.length ? Math.round(average * list.length) : null
  }
}
export function duplicate(r: Result, results: Result[]) {
  if (results.some((x) => x.hash === r.hash)) return 'duplicate'
  return results.some(
    (x) =>
      x.visual.length === r.visual.length &&
      Array.from(r.visual).reduce((n, c, i) => n + Math.abs(parseInt(c, 16) - parseInt(x.visual[i], 16)), 0) <
        r.visual.length * 0.7
  )
    ? 'similar'
    : ''
}
export function upsert(data: Library, j: Job): Library {
  const jobs = data.jobs.some((x) => x.id === j.id)
    ? data.jobs.map((x) => (x.id === j.id ? j : x))
    : [...data.jobs, j]
  return { ...data, jobs }
}
export function register(p: Project, j: Job, out: Output): Project {
  if (
    p.id !== j.project ||
    out.asset.id !== out.result.media ||
    out.result.job !== j.id ||
    out.asset.type !== 'image'
  )
    throw Error('stale')
  const lib = p.ai?.images ?? empty()
  if (lib.results.some((r) => r.job === j.id)) return p
  const dup = duplicate(out.result, lib.results),
    flags = [...out.result.flags, ...(dup ? [dup] : []), ...(stale(p, j) ? ['stale'] : [])]
  const original = j.settings.provider === 'Resize' && p.mediaAssets.find((m) => m.id === j.ref)
  const asset = original
    ? { ...out.asset, source: original.source, license: original.license, attribution: original.attribution }
    : out.asset
  const images = {
    ...upsert(lib, { ...j, phase: 'Review', updated: Date.now() }),
    results: [...lib.results, { ...out.result, flags }]
  }
  return {
    ...p,
    mediaAssets: p.mediaAssets.some((x) => x.id === asset.id) ? p.mediaAssets : [...p.mediaAssets, asset],
    ai: { ...(p.ai ?? { v: 1, routes: [], versions: [] }), images }
  }
}
export function approve(
  p: Project,
  id: string,
  motion: Shot['motion'],
  replace = false,
  frame: 'fit' | 'fill' = 'fill',
  focus: [number, number] = [0.5, 0.5]
): Project {
  const lib = p.ai?.images,
    b = p.ai?.storyboard,
    r = lib?.results.find((x) => x.id === id),
    j = lib?.jobs.find((x) => x.id === r?.job)
  if (
    !r ||
    !j ||
    !lib ||
    !b ||
    !p.mediaAssets.some((m) => m.id === r.media) ||
    r.status === 'Rejected' ||
    stale(p, j)
  )
    throw Error('stale')
  const scene = b.scenes.find((s) => s.id === j.scene),
    shot = scene?.shots.find((h) => h.id === j.shot)
  if (!scene || !shot || locked(b, scene) || scene.footage === 'Required') throw Error('locked')
  const generated = p.mediaAssets.find((m) => m.id === r.media)?.source.type === 'aiGenerated'
  const prior = lib.results.find((x) => x.media === shot.asset)
  if (shot.asset && shot.asset !== r.media && (prior?.locked || !replace)) throw Error('replace')
  const board = {
    ...b,
    revision: b.revision + 1,
    scenes: b.scenes.map((s) =>
      s !== scene
        ? s
        : {
            ...s,
            shots: s.shots.map((h) =>
              h !== shot
                ? h
                : {
                    ...h,
                    asset: r.media,
                    review: 'Approved' as const,
                    disclosure: generated ? ('AI Generated' as const) : ('Reference' as const),
                    visual: generated ? ('AI Image' as const) : ('Still Image' as const),
                    motion,
                    focus
                  }
            )
          }
    )
  }
  const before = sources(b).find((x) => x.h === shot)!,
    after = sources(board).find((x) => x.h.id === shot.id)!,
    book = p.ai?.visualPrompts
  const prompts = book && {
    ...book,
    docs: book.docs.map((d) =>
      d.shot === j.shot
        ? {
            ...d,
            versions: d.versions.map((a) =>
              a.source === sourceKey(book, d, before) ? { ...a, source: sourceKey(book, d, after) } : a
            )
          }
        : d
    )
  }
  const { d, refs } = inputs(p, before),
    digest = stable(after.digest, d?.selected, d?.revision, refs?.versions)
  const images: Library = {
    ...lib,
    jobs: lib.jobs.map((x) => (x.shot === j.shot && x.digest === j.digest ? { ...x, digest } : x)),
    results: lib.results.map((x) =>
      x.id === id ? { ...x, status: 'Approved', frame } : x === prior ? { ...x, status: 'Review' } : x
    )
  }
  return { ...p, ai: { ...p.ai!, storyboard: board, images, visualPrompts: prompts } }
}
export const terminal = (j: Job) =>
  j.phase === 'Failed' && ['execution', 'oom', 'workflow'].includes(j.reason)
export function retryJob(j: Job): Job {
  if ((j.phase === 'Unknown' && (!j.remote || cloud(j.settings))) || j.phase === 'Review')
    throw Error('unknown')
  const resume = (!!j.remote && !terminal(j)) || j.phase === 'Queued'
  return {
    ...j,
    ...(resume ? {} : { id: crypto.randomUUID(), retryOf: j.id, remote: '', attempt: j.attempt + 1 }),
    phase: 'Queued',
    reason: '',
    updated: Date.now()
  }
}
export function recover(j: Job): Job {
  return ['Preparing', 'Generating', 'Uploading', 'Processing', 'Saving', 'Downloading'].includes(j.phase)
    ? { ...j, phase: 'Unknown' }
    : j
}
