import { digest } from '../../../shared/duck/model'
import { useMemo, useState, useRef, useEffect } from 'react'
import { active } from '../../../shared/project'
import { revision } from '../../../shared/rhythm/context'
import { initial } from '../../../shared/rhythm/profiles'
import { generateEditingPlan, grid } from '../../../shared/rhythm/director'
import {
  config,
  type EditingDecision as Decision,
  type EditingPlan,
  type Profile
} from '../../../shared/rhythm/model'
import { publish, useProjectStore, useSelectionStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { checkpoint, applyEditingPlan } from './compile'
import { AnalysisJob } from './jobs'
import { label } from './words'
type Result = Awaited<ReturnType<AnalysisJob['start']>>
export function useDirector() {
  const l = useLabel(),
    ko = l('', 'k') === 'k',
    t = (k: string) => label(k, ko)
  const { project: p, offline } = useProjectStore(),
    s = active(p),
    old = s.rhythm?.checkpoint
  const ids = useSelectionStore((v) => v.clipIds)
  const [opt, set] = useState(old?.settings ?? initial()),
    [profiles, save] = useState(s.rhythm?.profiles ?? [])
  const [result, show] = useState<Result>(),
    [info, progress] = useState<AnalysisJob['status']>(),
    [busy, wait] = useState(false),
    [paused, pause] = useState(false),
    [message, tell] = useState(''),
    [at, jump] = useState(0),
    [index, pick] = useState(0),
    [dirty, mark] = useState(false)
  const ctl = useRef<AnalysisJob | null>(null)
  useEffect(() => () => ctl.current?.cancel(), [])
  const q = result?.q,
    x = result?.x,
    d = q?.decisions[index],
    ready = q?.decisions.filter((v) => v.state === 'Approved') ?? []
  const patch = (partial: Partial<typeof opt>) => {
    set({ ...opt, ...partial })
    mark(true)
    tell('Replan')
  }
  const adjust = (partial: Partial<Profile>) => patch({ profile: { ...opt.profile, ...partial } })
  const stale = useMemo(
    () =>
      !!x &&
      (revision(p) !== x.revision ||
        offline.some((id) => s.tracks.some((t) => t.clips.some((c) => c.assetId === id)))),
    [p, x, offline, s]
  )
  const preview = useMemo(() => {
    if (!result || stale || !ready.length) return { project: p, error: '' }
    try {
      return { project: applyEditingPlan(p, result.x, result.q, profiles), error: '' }
    } catch (e) {
      return {
        project: p,
        error:
          e instanceof Error && ['Handles', 'Stale', 'Duration', 'Locked'].includes(e.message)
            ? e.message
            : 'Conflict'
      }
    }
  }, [result, p, stale, profiles, ready.length])
  function update(edit: Partial<EditingPlan>) {
    if (!result) return
    show({ ...result, q: { ...result.q, ...edit } })
    tell('')
    mark(true)
  }
  function change(partial: Partial<Decision>, all = false) {
    if (!q) return
    update({
      decisions: q.decisions.map((v) =>
        (all || d === v) && (!v.locked || partial.locked === false) ? { ...v, ...partial } : v
      )
    })
  }
  function shift(delta: number, scale = 1, lock = true) {
    if (!q) return
    const beats = grid(q.beats, delta, scale, q.duration)
    const settings = { ...q.settings, gridLocked: lock }
    const next = generateEditingPlan(p, result!.x, settings, beats)
    if (q.decisions.some((d) => d.locked && d.kind === 'Beat')) {
      tell('Locked')
      return
    }
    next.decisions = next.decisions.map((v) =>
      v.kind === 'Beat'
        ? v
        : (q.decisions.find((o) => o.kind === v.kind && o.at === v.at && v.target === o.target) ?? v)
    )
    set(settings)
    update(next)
  }
  async function analyze(restore = false) {
    const cfg = restore && old ? old.settings : opt
    if (!config.safeParse(cfg).success) {
      tell('Invalid')
      return
    }
    if (cfg.mode === 'Assisted' && !cfg.scope.length) {
      tell('Scope')
      return
    }
    wait(true)
    pause(false)
    tell('')
    progress(undefined)
    const job = (ctl.current = new AnalysisJob(progress))
    try {
      const v = await job.start(p, cfg, offline, restore ? old : q)
      if (revision(useProjectStore.getState().project) !== v.x.revision) throw Error('Stale')
      set(cfg)
      show(v)
      pick(0)
      jump(v.q.decisions[0]?.at ?? 0)
      mark(true)
      tell(!v.q.decisions.length ? 'None' : 'Review')
    } catch (e) {
      tell(
        e instanceof Error && e.message === 'Stale'
          ? 'Stale'
          : e instanceof Error && e.message === 'Decode'
            ? 'Decode'
            : job.paused || e instanceof DOMException || (e instanceof Error && e.message === 'Cancelled')
              ? 'Cancelled'
              : 'Failed'
      )
    } finally {
      wait(false)
      ctl.current = null
    }
  }
  function commit(apply: boolean) {
    if (!q || stale || busy || (opt !== q.settings && digest(opt) !== digest(q.settings))) {
      tell('Replan')
      return
    }
    try {
      const out = apply ? preview.project : checkpoint(p, q, profiles)
      if (
        p !== useProjectStore.getState().project ||
        out === p ||
        (apply && preview.error) ||
        !publish(out, { type: 'batch', label: 'titleBatch', count: apply ? ready.length : 1 })
      )
        throw Error('Conflict')
      show(undefined)
      mark(false)
      tell(apply ? 'Applied' : 'Saved')
    } catch {
      tell('Conflict')
    }
  }
  function select(i: number) {
    pick(i)
    jump(q?.decisions[i]?.at ?? 0)
  }
  function regen() {
    if (!result || !d || d.locked || stale) return
    const next = generateEditingPlan(p, result.x, result.q.settings, result.q.beats).decisions.find(
      (v) => v.target === d.target && v.kind === d.kind && v.at === d.at
    )
    if (next) change(next)
  }
  return {
    ko,
    t,
    l,
    p,
    s,
    old,
    ids,
    opt,
    profiles,
    save,
    patch,
    adjust,
    at,
    jump,
    select,
    index,
    x,
    q,
    d,
    ready,
    busy,
    paused,
    dirty,
    info,
    stale,
    preview,
    change,
    shift,
    commit,
    analyze,
    regen,
    tell,
    message,
    offline,
    cancel: () => ctl.current?.cancel(),
    pause: () => {
      if (ctl.current) pause((ctl.current.paused = !paused))
    }
  }
}
export type Studio = ReturnType<typeof useDirector>
