import { useState, useMemo, useRef, useEffect } from 'react'
import { useProjectStore, useSelectionStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { commit } from '../titles/state'
import { analyze } from '../../../shared/graphics/director'
import { type GraphicDocument as Doc, type MotionGraphicPlan as Plan } from '../../../shared/graphics/model'
import { active } from '../../../shared/project'
import { fields, themes, preset } from '../../../shared/visualization/catalog'
import {
  chart,
  dataset,
  type Kind,
  type VisualizationDataset as D,
  type ChartDocument as C
} from '../../../shared/visualization/model'
import { inspect } from '../../../shared/visualization/validation'
import { makeData, recalculate } from '../../../shared/visualization/values'
import { analyzeCharts, type Proposal, recommend } from '../../../shared/visualization/director'
import { populate, approve, applyCharts, makeGraphic } from '../../../shared/visualization/compiler'
import { check } from '../../../shared/graphics/layout'
export function useData(initial?: string) {
  const l = useLabel(),
    ko = l('', 'k') === 'k',
    { project, offline } = useProjectStore()
  const a = useMemo(() => analyze(project, offline), [project, offline])
  const [id, pick] = useState<string | undefined>(
    () => initial ?? useSelectionStore.getState().clipId ?? undefined
  )
  const clips = a.x.s.tracks.flatMap((t) => t.clips)
  const linked = clips.flatMap((c) =>
    c.type === 'text' && c.text.motionGraphic?.visualization
      ? [{ clip: c, doc: c.text.motionGraphic, data: c.text.motionGraphic.visualization.data }]
      : []
  )
  const old = linked.find((v) => v.clip.id === id),
    target = a.rows.find((r) => r.c.id === (old?.doc.clipId ?? id)) ?? a.rows[0]
  function current() {
    if (old)
      return {
        ...old.doc,
        projectId: project.id,
        sequenceId: a.x.s.id,
        startFrame: old.clip.startFrame,
        endFrame: old.clip.startFrame + old.clip.durationFrames,
        sourceRevision: a.revision,
        width: a.format.width,
        height: a.format.height
      }
    const d = makeData(
      project.id,
      [l('Category', '항목'), l('Value', '값')],
      [['', '']],
      l('Untitled data', '새 데이터')
    )
    return makeGraphic(
      a,
      d,
      [chart('Horizontal', l('Comparison', '항목 비교'))],
      target?.c.startFrame ?? 0,
      Math.min(target?.c.durationFrames ?? Infinity, Math.round(8 * a.fps)),
      ko,
      themes[0]
    )
  }
  const [doc, set] = useState<Doc>(current),
    [index, focus] = useState(0),
    v = doc.visualization!,
    data = v.data,
    panels = v.panels,
    idx = Math.min(index, panels.length - 1),
    c = panels[idx],
    layer = doc.layers.find((x) => x.id === c.id)!
  const [dirty, mark] = useState(false),
    [message, tell] = useState(''),
    [n, seek] = useState(() => (old ? old.clip.durationFrames - 1 : 0)),
    [playing, play] = useState(false),
    [busy, wait] = useState(false)
  const [tab, open] = useState('Input'),
    [mode, show] = useState('Chart'),
    [bottom, expand] = useState('Table')
  const [votes, vote] = useState<Record<string, string>>({})
  const past = useRef<Doc[]>([]),
    future = useRef<Doc[]>([])
  const length = doc.endFrame - doc.startFrame,
    stale = a.revision !== doc.sourceRevision,
    locked = !!old?.doc.locked || !!a.x.s.tracks.find((t) => t.id === old?.clip.trackId)?.locked
  const issues = useMemo(() => panels.flatMap((q) => inspect(data, q)), [data, panels])
  const errors = issues.some((x) => x.level === 'Error'),
    layout = useMemo(() => check(a, target, doc, old?.clip.id), [a, target, doc, old?.clip.id])
  const rec = useMemo(() => recommend(data, target?.script), [data, target])
  const [proposals, list] = useState<Proposal[]>([]),
    [progress, report] = useState(0),
    [running, run] = useState(false)
  const job = useRef<AbortController | null>(null)
  const cache = useMemo(() => new Map<string, Proposal | null>(), [a, data])
  useEffect(() => {
    list([])
    report(0)
    run(false)
    return () => job.current?.abort()
  }, [cache])
  async function analyzeData(only?: string) {
    job.current?.abort()
    const ctrl = (job.current = new AbortController())
    run(true)
    report(0)
    try {
      await analyzeCharts(a, data, ctrl.signal, cache, report, only)
      if (job.current === ctrl) list([...cache.values()].filter((x): x is Proposal => !!x))
    } catch {
      tell(
        l('Analysis interrupted. Retry to resume.', '분석이 중단됐습니다. 다시 실행하면 이어서 진행합니다.')
      )
    } finally {
      if (job.current === ctrl) run(false)
    }
  }
  function stop() {
    job.current?.abort()
  }
  const frozen = data.frozen || panels.some((p) => p.locked)
  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => seek((k) => (k + 1) % length), 1000 / doc.fps)
    return () => clearInterval(timer)
  }, [playing, length, doc.fps])
  function update(d: Doc, resetVotes = true) {
    if (locked || busy) return
    past.current = [...past.current.slice(data.rows.length > 10000 ? -3 : -39), doc]
    future.current = []
    mark(true)
    set(d)
    tell('')
    if (resetVotes) vote({})
  }
  function undo(redo = false) {
    const src = redo ? future : past,
      to = redo ? past : future,
      d = src.current.pop()
    if (!d) return
    to.current.push(doc)
    set(d)
    mark(true)
    vote({})
    tell('')
  }
  function replaceData(next: D, reset = false) {
    if (frozen || locked) return
    const d = {
      ...next,
      projectId: project.id,
      updatedAt: new Date().toISOString(),
      revision: Math.max(data.revision, next.revision) + 1
    }
    if (!dataset.safeParse(d).success) {
      tell(l('Check dimensions, cell length and columns', '표 크기와 열, 셀 길이를 확인하세요'))
      return
    }
    const base = { ...doc, visualization: { ...v, data: d } }
    let arr = panels
    if (reset) {
      arr = [chart('Horizontal', d.name, [d.columns.length > 1 ? 1 : 0])]
      focus(0)
    } else if (panels.some((x) => [x.x, ...x.ys].some((i) => i >= d.columns.length))) {
      tell(l('Reassign the linked fields first', '연결 열을 먼저 바꾸세요'))
      return
    }
    update(populate(base, arr, reset))
    if (!playing) seek(length - 1)
  }
  function edit(fn: (d: D) => void) {
    if (frozen) return
    const d = structuredClone(data)
    fn(d)
    if (
      JSON.stringify(data.rows) !== JSON.stringify(d.rows) ||
      JSON.stringify(data.columns) !== JSON.stringify(d.columns)
    )
      d.sources.forEach((q) => {
        if (q.status === 'Verified') q.status = 'Unverified'
      })
    replaceData(recalculate(d))
  }
  function setPanel(patch: Partial<C>) {
    if (c.locked && patch.locked !== false) return
    const arr = panels.map((p, i) => (i === idx ? { ...p, ...patch } : p))
    update(populate(doc, arr, false))
  }
  function kind(k: Kind, add = false) {
    if (c.locked) return
    const ys = fields(k, data)
    const patch = { kind: k, ys: ys.length ? ys : [0] }
    if (add) {
      if (panels.length >= 12) return
      update(populate(doc, [...panels, { ...chart(k, data.name), ...patch }]))
      focus(panels.length)
    } else setPanel(patch)
    show('Chart')
  }
  function choose(i: number) {
    if (panels.some((x) => x.locked)) return
    const arr = preset(i, data, ko, c, length)
    update(populate({ ...doc, visualization: { ...v, template: 'v' + (i + 1) } }, arr))
    focus(0)
    seek(Math.min(80, length - 1))
  }
  function reset(d: Doc, next?: string) {
    set(d)
    pick(next)
    focus(0)
    seek(d.endFrame - d.startFrame - 1)
    play(false)
    mark(false)
    past.current = []
    future.current = []
    vote({})
  }
  const linkedPeers = linked.filter(
    (q) => q.data.id === data.id && q.clip.id !== old?.clip.id && !q.data.frozen
  )
  function apply(action: 'single' | 'linked' | 'review') {
    try {
      if (stale || locked || busy || errors || useProjectStore.getState().project !== project) throw Error()
      const plans: Plan[] = []
      if (action === 'review') {
        for (const q of proposals.filter((r) => votes[r.id] === 'yes')) {
          if (
            !q.matched ||
            q.rec.missing ||
            data.sources.some((s) => s.status !== 'Verified' && s.status !== 'User')
          )
            throw Error()
          const start = q.r.c.startFrame,
            duration = q.r.c.durationFrames
          const d = {
            ...doc,
            id: crypto.randomUUID(),
            clipId: q.id,
            sceneId: q.r.sceneId,
            startFrame: start,
            endFrame: start + duration,
            offset: 0,
            originalDuration: undefined
          }
          if (
            check(a, q.r, d).length &&
            !window.confirm(l('Review scene overlap. Continue?', '장면의 겹침 경고를 확인했나요?'))
          )
            return
          plans.push(approve(d))
        }
      } else {
        if (
          layout.length &&
          !window.confirm(
            l(
              'Review overlap and safe areas before applying. Continue?',
              '겹침이나 안전 영역 경고가 있습니다. 적용할까요?'
            )
          )
        )
          return
        plans.push(approve(doc, old?.clip.id))
        if (action === 'linked') {
          for (const peer of linkedPeers) {
            if (
              peer.data.revision > (old?.data.revision ?? data.revision) ||
              peer.doc.visualization!.panels.some((x) => x.locked)
            )
              throw Error()
            const d = {
              ...peer.doc,
              sourceRevision: a.revision,
              sequenceId: a.x.s.id,
              startFrame: peer.clip.startFrame,
              endFrame: peer.clip.startFrame + peer.clip.durationFrames,
              visualization: { ...peer.doc.visualization!, data }
            }
            plans.push(approve(populate(d, d.visualization.panels, false), peer.clip.id))
          }
        }
      }
      if (
        data.sources.some((x) => x.status !== 'Verified') &&
        !window.confirm(
          l(
            'Sample data or source pending. Add with a visible notice?',
            '가상 자료 또는 출처 미검증 상태입니다. 표시를 포함해 적용할까요?'
          )
        )
      )
        return
      if (!plans.length) throw Error()
      const out = applyCharts(project, plans, offline)
      if (new TextEncoder().encode(JSON.stringify(out)).length > 15 * 1024 * 1024) {
        tell(l('Project too large. Split the table.', '프로젝트가 큽니다. 표를 나누세요.'))
        return
      }
      const ids = active(out).tracks.flatMap((t) =>
        t.clips
          .filter(
            (x) =>
              x.type === 'text' &&
              plans.some((q) => (q.replace ? q.replace === x.id : x.text.motionGraphic?.id === q.document.id))
          )
          .map((x) => x.id)
      )
      if (!commit(out, undefined, true, ids)) throw Error()
      const next = analyze(out, offline),
        first = plans[0]
      reset({ ...first.document, sourceRevision: next.revision }, first.replace ?? ids[0])
      tell(l('Applied to timeline', '타임라인에 적용됨') + ' · ' + plans.length)
    } catch {
      tell(
        l(
          'Check data, revisions, timing and locks. No changes applied.',
          '값과 자료 버전, 시간, 잠금을 확인하세요. 적용하지 않았습니다.'
        )
      )
    }
  }
  return {
    l,
    ko,
    a,
    doc,
    v,
    data,
    panels,
    c,
    idx,
    layer,
    old,
    target,
    linked,
    linkedPeers,
    n,
    seek,
    playing,
    play,
    busy,
    wait,
    dirty,
    message,
    tell,
    tab,
    open,
    mode,
    show,
    bottom,
    expand,
    votes,
    vote,
    length,
    locked,
    stale,
    frozen,
    issues,
    layout,
    errors,
    rec,
    proposals,
    progress,
    running,
    analyzeData,
    stop,
    focus,
    edit,
    replaceData,
    setPanel,
    kind,
    choose,
    update,
    undo,
    apply,
    pick,
    reset
  }
}
export type Session = ReturnType<typeof useData>
