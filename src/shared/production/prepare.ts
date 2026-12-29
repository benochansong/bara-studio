import { active, contentLength, type Project } from '../project'
import { empty } from '../ai/project'
import { newBook } from '../script/model'
import { complete } from '../script/chapters'
import { createStudy } from '../research/model'
import { plan as queries } from '../research/directory'
import { defaults as sceneSettings, locked, type Board } from '../storyboard/model'
import { refreshPart } from '../storyboard/edit'
import { analyze } from '../storyboard/source'
import { generate } from '../storyboard/generate'
import { start, current } from '../visualPrompt/model'
import { batch } from '../visualPrompt/batch'
import { sources } from '../visualPrompt/direction'
import { empty as stock } from '../stock/model'
import { plan } from '../stock/plan'
import { create, dimensions, types, styles, kinds, type Config } from './model'

export function configure(p: Project, k: Config) {
  const s = active(p),
    ai = { ...(p.ai ?? empty()) },
    old = ai.production,
    writer = ai.writer ?? newBook(p.id)
  if (
    !writer.draft.chapters.length &&
    !writer.versions.length &&
    (!writer.draft.settings.topic ||
      (old &&
        writer.draft.settings.topic === old.config.topic &&
        writer.draft.status !== 'approved' &&
        !writer.draft.title &&
        !writer.draft.titles.length &&
        !writer.draft.hooks.length))
  ) {
    ai.writer = {
      ...writer,
      draft: {
        ...writer.draft,
        settings: {
          ...writer.draft.settings,
          topic: k.topic,
          content: types[k.preset],
          language: k.language,
          target: k.target,
          tone: k.voice,
          audience: k.audience,
          channel: k.channel,
          look: k.look
        }
      }
    }
  }
  if (k.research !== 'None' && !ai.research?.studies.some((x) => x.topic === k.topic)) {
    const study = createStudy(p.id, k.topic)
    study.description = k.references
    study.language = k.language
    study.depth = k.research === 'Official' ? 'Official' : k.research === 'Custom' ? 'Custom' : 'Local'
    study.queries = queries(study)
    ai.research = { v: 1, studies: [study, ...(ai.research?.studies ?? [])] }
  }
  ai.production =
    old && old.sequence === s.id
      ? { ...old, config: k, updated: Date.now(), rev: old.rev + 1, state: 'Draft' }
      : create(p, k, old)
  const q = { ...p, ai }
  if (
    !contentLength(s) &&
    !s.narration &&
    !s.captions &&
    !p.ai?.storyboard &&
    !p.mediaAssets.length &&
    !old
  ) {
    const settings = { ...(s.settings ?? p.settings), ...dimensions(k) }
    q.sequences = p.sequences.map((seq) => (seq === s ? { ...s, settings } : seq))
    if (q.sequences.length === 1) q.settings = settings
  }
  return q
}
// Largest remainders keep the integer shot budget exact.
export function distribution(n: number, percent: number[]) {
  const weights = percent.map((v) => (v * n) / 100),
    counts = weights.map(Math.floor)
  const ids = counts.map((_, i) => i).sort((a, b) => weights[b] - counts[b] - (weights[a] - counts[a]))
  const extra = n - counts.reduce((a, b) => a + b, 0)
  for (let i = 0; i < extra; i++) counts[ids[i]]++
  return counts
}
export function allocate(b: Board, k: Config) {
  const shots = b.scenes
    .filter((s) => !locked(b, s) && !s.manual)
    .flatMap((s) =>
      s.shots.filter((h) => !h.asset && !h.manual && h.review === 'Draft').map((h) => ({ s, h }))
    )
  const left = distribution(shots.length, k.ratio)
  for (const { s, h } of shots)
    if (s.footage === 'Required') {
      h.visual = 'Real Video'
      left[0]--
    }
  const weight = left.slice(),
    used = left.map(() => 0)
  for (const { s, h } of shots) {
    if (s.footage === 'Required') continue
    const next = left.map((n, i) => (n > 0 ? (used[i] + 0.5) / weight[i] : Infinity))
    const id = next.indexOf(Math.min(...next))
    h.visual = kinds[id]
    left[id]--
    used[id]++
    if (id === 1) {
      s.footage = 'Illustration'
      h.disclosure = 'AI Generated'
    }
    if (id >= 3) {
      h.motion = 'Static'
      h.intensity = 0
    } else h.intensity = k.motion
  }
  return b
}
export async function prepare(
  p: Project,
  steps: number[],
  offline: string[],
  selected?: string[],
  stop?: () => boolean,
  refresh = false
) {
  const ai = { ...p.ai! },
    k = ai.production!.config,
    q = { ...p, ai }
  const d = ai.writer?.draft
  if (steps.some((i) => [9, 10].includes(i)) && !ai.storyboard && d && complete(d)) {
    const settings = sceneSettings(styles[k.preset], k.target, k.language)
    settings.density = k.pace
    ai.storyboard = allocate(generate(q, settings), k)
  }
  if (refresh && ai.storyboard?.settings.input === 'Writer') {
    const old = ai.storyboard
    const part = refreshPart(old, analyze(q, old.settings), 'Changed', [])
    if (part.conflicts.length) throw Error('locked')
    if (part.touched) ai.storyboard = part.board
  }
  const selection = selected ? new Set(selected) : null
  const b = ai.storyboard
  if (!b || stop?.()) return q
  if (steps.includes(11)) {
    const book = ai.visualPrompts ?? start(b),
      existing = new Map(book.docs.map((d) => [d.shot, d]))
    const list = sources(b).filter(({ s, h, eligible }) => {
      const doc = existing.get(h.id)
      return (
        eligible &&
        (!selection || selection.has(s.id)) &&
        !locked(b, s) &&
        !h.manual &&
        !h.asset &&
        !doc?.approved &&
        !doc?.manual.length &&
        !doc?.locks.length &&
        (!current(doc) || !!selected)
      )
    })
    if (list.length)
      ai.visualPrompts = (
        await batch(b, book, list, { stop, yield: () => new Promise((resolve) => setTimeout(resolve, 0)) })
      ).book
  }
  if (steps.includes(13) && !stop?.()) {
    const [v, g] = k.ratio
    const data = plan(q, offline, 'All', undefined, [], [v, g, 100 - v - g])
    const shots = new Map(b.scenes.flatMap((s) => s.shots.map((h) => [h.id, h.visual] as const)))
    for (const row of data.rows) row.type = shots.get(row.shot) ?? row.type
    if (selection) {
      const old = new Map(ai.stock?.plan?.rows.map((r) => [r.shot, r]))
      data.rows = data.rows.flatMap((r) => (selection.has(r.scene) ? [r] : (old.get(r.shot) ?? [])))
    }
    ai.stock = { ...(ai.stock ?? stock()), plan: data }
  }
  return q
}
