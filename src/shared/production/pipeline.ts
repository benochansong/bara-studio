import { active, sequenceSettings, type Project } from '../project'
import { digest } from '../duck/model'
import { current as take } from '../tts/model'
import { current } from '../visualPrompt/model'
import { sources, sourceKey } from '../visualPrompt/direction'
import { complete } from '../script/chapters'
import { parents, type Stage, type Plan } from './model'
import { researchPlan, evidence } from '../oneclick/evidence'
import { inspect } from './quality'
export function outputKey(p: Project) {
  const s = active(p)
  return digest([
    s.id,
    sequenceSettings(p),
    s.tracks,
    s.captions,
    s.mastering,
    s.mixer,
    s.autoMix,
    s.transitions,
    p.mediaAssets.map((m) => [m.id, m.modifiedAt, m.bytes])
  ])
}
const unique = (x: string[]) => [...new Set(x)].filter(Boolean).slice(0, 20000)
export function assess(p: Project, offline: string[] = [], now = Date.now()) {
  const ai = p.ai!,
    plan = ai.production!,
    k = plan.config,
    b = ai.storyboard,
    d = ai.writer?.draft,
    s = active(p),
    q = inspect(p, offline)
  const research = ai.research?.studies ?? [],
    refs = research.flatMap((x) => x.sources),
    ev = research.flatMap((x) => x.evidence)
  const visual = ai.visualPrompts,
    docs = new Map(visual?.docs.map((x) => [x.shot, x])),
    shots = b ? sources(b) : [],
    pictures = shots.filter((x) => x.eligible)
  const stale = pictures.filter((x) => {
    const doc = docs.get(x.h.id)
    return !doc || current(doc)?.source !== sourceKey(visual!, doc, x)
  })
  const approvedImages = new Set(
    ai.images?.results.filter((a) => a.status === 'Approved').map((a) => a.media)
  )
  const aiShots = pictures.filter((x) => q.valid.has(x.h.id) && approvedImages.has(x.h.asset))
  const library = shots.filter((x) =>
    ['Real Video', 'Stock Video', 'Still Image', 'Existing Media'].includes(x.h.visual)
  )
  const stock = library.filter((x) => q.valid.has(x.h.id))
  const narration = s.narration?.segments ?? [],
    audio = narration.flatMap((t) => take(t) ?? [])
  const visuals = s.tracks.filter((t) => t.kind === 'video'),
    clips = visuals.flatMap((t) => t.clips),
    sounds = s.tracks.filter((t) => t.kind === 'audio'),
    record = plan.exported
  const solo = sounds.some((t) => t.solo)
  const placed = new Map<string, number>()
  for (const t of sounds) {
    if (t.muted || t.enabled === false || (solo && !t.solo)) continue
    for (const c of t.clips)
      if (c.enabled && c.type === 'audio' && !c.audio.muted)
        placed.set(c.assetId, (placed.get(c.assetId) ?? 0) + 1)
  }
  const placedTakes = audio.filter((a) => {
    const left = placed.get(a.asset) ?? 0
    if (!left) return false
    placed.set(a.asset, left - 1)
    return true
  })
  const stages: Stage[] = [],
    skipped = new Set<number>()
  if (k.research === 'None' && !refs.length) {
    skipped.add(2)
    skipped.add(3)
    if (!q.findings.some((x) => x.step === 4)) skipped.add(4)
  }
  if (b && !pictures.length) {
    skipped.add(11)
    skipped.add(12)
  }
  if (b && !library.length) skipped.add(13)
  function push(ok: boolean, refs: string[], data: unknown, review = false, partial = 0, error = '') {
    const id = stages.length + 1,
      prev = plan.stages[id - 1],
      outputs = unique(refs),
      deps = parents[id - 1].filter((i) => !skipped.has(i)).map((i) => stages[i - 1])
    const inputRevision = digest([deps.map((d) => [d.id, d.outputRevision]), id === 1 ? k.topic : null]),
      outputRevision = digest([data])
    const same = prev && inputRevision === prev.inputRevision && outputRevision === prev.outputRevision
    const accepted = plan.accepted[id] === digest([inputRevision, outputRevision])
    const approved = !review || accepted
    const changed = prev && prev.status === 'Completed' && !same
    const blocked = q.findings.find((x) => x.step === id && x.level === 'Blocked')
    const status: Stage['status'] = skipped.has(id)
      ? 'Draft'
      : blocked
        ? 'Blocked'
        : error
          ? 'Failed'
          : deps.some((x) => x.status !== 'Completed')
            ? 'Waiting for Dependency'
            : !ok
              ? changed || prev?.status === 'Needs Rebuild'
                ? 'Needs Rebuild'
                : partial > 0
                  ? 'Partially Completed'
                  : 'Ready'
              : !approved
                ? 'Waiting for Approval'
                : 'Completed'
    const done = status === 'Completed'
    stages.push({
      id,
      inputs: unique(deps.flatMap((x) => x.outputs)),
      outputs,
      inputRevision,
      outputRevision,
      attempts: prev?.attempts ?? 0,
      start: prev?.start ?? 0,
      end: done ? (same && prev.end) || now : 0,
      elapsed: prev?.elapsed ?? 0,
      approved: done && approved,
      status,
      error: blocked?.code ?? error,
      progress: done ? 1 : status === 'Partially Completed' ? Math.min(0.999, partial) : 0
    })
  }
  if (plan.creator) {
    const c = plan.creator,
      r = c.request,
      key = outputKey(p),
      review = c.reviewed !== key,
      scene = c.scenes.map((x) => x.id)
    skipped.clear()
    c.skips.forEach((id) => skipped.add(id))
    push(
      plan.sequence === s.id && plan.project === p.id,
      [plan.id, s.id],
      [r.topic, k.target, k.language, sequenceSettings(p)]
    )
    const queries = researchPlan(p, r)
    push(!!queries, [r.id], queries)
    push(!!r.source, [r.id], r.source)
    push(!!r.source, [r.id], [r.source, r.sample, evidence(p)], review)
    push(
      scene.length > 0,
      scene,
      c.scenes.map((x) => x.script)
    )
    push(
      scene.length > 0,
      scene,
      c.scenes.map((x) => x.caption),
      review
    )
    push(placed.size > 0, [...placed.keys()], sounds[0]?.clips)
    push(!!s.transcript, [s.id], s.transcript)
    push(
      !!scene.length,
      scene,
      c.scenes.map((x) => x.chapter)
    )
    push(
      !!scene.length,
      scene,
      c.scenes.map((x) => [x.start, x.frames, x.heading])
    )
    push(
      c.scenes.some((x) => x.prompt),
      scene,
      c.scenes.map((x) => x.prompt)
    )
    push(false, [], null)
    push(false, [], null)
    push(true, [...q.valid], [...q.valid], review)
    push(
      !!clips.length,
      clips.map((x) => x.id),
      clips.map((x) => [x.startFrame, x.durationFrames, x.assetId])
    )
    push(
      !!q.cues.length,
      q.cues.map((x) => x.id),
      q.cues
    )
    push(
      !!clips.length,
      clips.map((x) => x.id),
      [s.transitions, clips.map((x) => [x.camera, x.type === 'text' && x.text])],
      review
    )
    push(placed.size > 0, [...placed.keys()], [sounds, s.mixer, s.mastering, s.autoMix], review)
  } else {
    push(
      plan.sequence === s.id && plan.project === p.id,
      [plan.id, s.id],
      [k.topic, k.target, k.language, k.preset, sequenceSettings(p)]
    )
    push(
      research.some((x) => x.topic === k.topic && x.queries.trim()),
      research.map((x) => x.id),
      research.map((x) => [x.topic, x.queries, k.research])
    )
    push(
      !!refs.length,
      refs.map((x) => x.id),
      refs
    )
    push(
      !q.findings.some((x) => x.step === 4),
      ev.map((x) => x.id),
      [ev, q.lines.map((v) => [v.text, v.sources])],
      true
    )
    push(
      !!d && complete(d) && !!q.lines.length && !q.findings.some((x) => x.code === 'topic'),
      q.lines.map((v) => v.id),
      [d?.id, d?.chapters]
    )
    push(d?.status === 'approved', d ? [d.id] : [], [d?.status, d?.revision])
    push(
      !!audio.length &&
        !q.findings.some((x) => x.code === 'voice') &&
        placedTakes.length === narration.length &&
        narration.length === q.lines.length,
      audio.map((x) => x.asset),
      [audio.map((x) => x.id), sounds.find((t) => t.id === 'A1')?.clips],
      false,
      placedTakes.length / Math.max(q.lines.length, 1)
    )
    push(
      !!s.transcript?.segments.length && !q.findings.some((x) => x.step === 8),
      s.transcript ? [s.transcript.id] : [],
      s.transcript,
      true
    )
    push(!!b && !q.findings.some((x) => x.step === 9), b?.scenes.map((x) => x.id) ?? [], [
      b?.lines,
      b?.scenes.map((x) => [x.id, x.start, x.end])
    ])
    push(
      !!shots.length,
      shots.map((x) => x.h.id),
      shots.map((x) => [x.s.id, x.h.id, x.h.description, x.h.visual, x.h.motion, x.s.footage]),
      true
    )
    push(
      !!pictures.length && !stale.length,
      pictures.map((x) => docs.get(x.h.id)?.selected ?? ''),
      [pictures.map((x) => docs.get(x.h.id)?.selected), stale.map((x) => x.h.id)],
      true,
      (pictures.length - stale.length) / Math.max(pictures.length, 1)
    )
    const unavailable = new Set(pictures.filter((x) => !q.valid.has(x.h.id)).map((x) => x.h.id))
    const failed = ai.images?.jobs.some((j) => j.phase === 'Failed' && unavailable.has(j.shot))
    push(
      !!pictures.length && aiShots.length === pictures.length,
      aiShots.map((x) => x.h.asset),
      aiShots.map((x) => [x.h.id, x.h.asset]),
      false,
      aiShots.length / Math.max(pictures.length, 1),
      failed ? 'image' : ''
    )
    push(
      !!library.length && stock.length === library.length,
      stock.map((x) => x.h.asset),
      [stock.map((x) => [x.h.id, x.h.asset]), ai.stock?.links],
      false,
      stock.length / Math.max(library.length, 1)
    )
    push(
      !!q.total && q.approved === q.total,
      shots.map((x) => x.h.asset),
      [...q.valid, shots.map((x) => x.h.asset)],
      true,
      q.approved / Math.max(q.total, 1)
    )
    push(
      !!clips.length && !q.findings.some((x) => x.step === 15 && x.level !== 'Warning'),
      clips.map((x) => x.id),
      visuals
    )
    push(
      !!q.cues.length && !q.findings.some((x) => x.step === 16),
      q.cues.map((x) => x.id),
      s.captions,
      true
    )
    push(
      !!clips.length,
      clips.map((x) => x.id),
      [s.transitions, clips.map((x) => x.camera)],
      true
    )
    push(
      !!s.mastering && !q.findings.some((x) => x.step === 18),
      sounds.flatMap((t) => t.clips.map((x) => x.id)),
      [sounds, s.mixer, s.mastering, s.autoMix],
      true
    )
  }
  push(!q.blocked, [s.id], q.findings, !plan.creator || plan.creator.reviewed !== outputKey(p))
  push(
    !!record && record.revision === outputKey(p) && record.frames === q.actual,
    record ? [record.file] : [],
    record
  )
  const required = stages.filter((x) => !skipped.has(x.id)),
    done = required.filter((x) => x.status === 'Completed').map((x) => x.id),
    pending = required.filter((x) => x.status !== 'Completed').map((x) => x.id)
  return {
    q,
    stages,
    skipped,
    stale: stale.map((x) => x.s.id),
    done,
    pending,
    progress: done.length / required.length
  }
}
export function approve(p: Project, id: number, offline: string[]) {
  const x = assess(p, offline).stages[id - 1]
  if (x?.status !== 'Waiting for Approval') throw Error('review')
  const plan = p.ai!.production!
  return snapshot(
    {
      ...p,
      ai: {
        ...p.ai!,
        production: {
          ...plan,
          accepted: { ...plan.accepted, [id]: digest([x.inputRevision, x.outputRevision]) }
        }
      }
    },
    offline
  )
}
export function snapshot(
  p: Project,
  offline: string[],
  action = 'validate',
  cost: number | null = null,
  work?: { steps: number[]; start: number; error?: string },
  state?: Plan['state']
) {
  const a = assess(p, offline),
    prev = p.ai!.production!,
    now = Date.now()
  const issues = a.q.findings.map((x) => x.id)
  const checkpoints = prev.checkpoints.slice(),
    files = new Map(p.mediaAssets.map((x) => [x.id, x.name]))
  for (const v of a.stages) {
    if (work?.steps.includes(v.id)) {
      v.start = work.start
      v.elapsed = now - work.start
      v.attempts++
      if (work.error && v.status !== 'Completed') {
        v.status = 'Failed'
        v.error = work.error.slice(0, 200)
      }
    }
    if (
      v.status !== 'Completed' ||
      checkpoints.some((c) => c.step === v.id && c.input === v.inputRevision && c.output === v.outputRevision)
    )
      continue
    checkpoints.push({
      id: crypto.randomUUID(),
      step: v.id,
      at: now,
      input: v.inputRevision,
      output: v.outputRevision,
      done: a.done,
      pending: a.pending,
      refs: v.outputs,
      files: v.outputs.flatMap((id) => files.get(id) ?? (v.id === 20 ? id : [])),
      cost,
      warnings: issues
    })
  }
  const plan: Plan = {
    ...prev,
    updated: now,
    stages: a.stages,
    log: [...prev.log, now + ' ' + action].slice(-100),
    checkpoints: checkpoints.slice(-60),
    issues,
    state: state ?? (a.pending.length ? 'Review' : 'Completed')
  }
  return { ...p, ai: { ...p.ai!, production: plan } }
}
export function rebuild(
  p: Project,
  scope: 'changed' | 'chapter' | 'scene' | 'missing' | 'failed' | 'all' | 'timing' | 'timeline' | 'range',
  id = '',
  offline: string[] = []
) {
  const a = assess(p, offline),
    b = p.ai!.storyboard
  const ids = new Set(a.stale)
  const list = (b?.scenes ?? []).filter((s) => {
    switch (scope) {
      case 'scene':
        return s.id === id
      case 'chapter':
        return s.chapter === id
      case 'missing':
        return s.shots.some((h) => !a.q.valid.has(h.id))
      case 'failed':
        return (
          p.ai?.images?.jobs.some((j) => j.scene === s.id && j.phase === 'Failed') ||
          s.shots.some((h) => p.ai?.visualPrompts?.failed.includes(h.id))
        )
      case 'changed':
        return ids.has(s.id) || s.parts.some(([line]) => a.q.stale.has(line))
      default:
        return true
    }
  })
  return {
    steps: a.stages
      .filter((x) => !a.skipped.has(x.id) && (scope === 'all' || x.status !== 'Completed'))
      .map((x) => x.id),
    scenes: list.map((s) => s.id),
    locks: [
      ...list
        .filter((s) => s.locked || s.manual || b?.chapters.find((c) => c.id === s.chapter)?.locked)
        .map((s) => s.id),
      ...active(p)
        .tracks.filter((t) => t.locked)
        .map((t) => t.id)
    ],
    preserve: list.flatMap((s) =>
      s.shots.filter((h) => h.asset || h.review === 'Approved' || h.manual).map((h) => h.id)
    ),
    external: false,
    cost: null,
    elapsed: null
  }
}
