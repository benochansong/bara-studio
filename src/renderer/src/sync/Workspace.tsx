import { ui55 } from '../i18n/labels'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { active, type Project } from '../../../shared/project'
import { preset, all, type Scope, type Plan, type Config, type State } from '../../../shared/sync/model'
import { apply } from '../../../shared/sync/engine'
import { useProjectStore, publish, useSelectionStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { Monitor } from '../components/preview/Monitor'
import { program } from '../preview/transport'
import { Timeline } from '../subtitles/Timeline'
import { useSync, type Action } from './state'
import { Settings } from './Settings'
import { Inspector } from './Inspector'
import { Compare } from './Compare'
import { Markers, type Analysis } from './Markers'
import { begin } from '../audio/work'
import type { Query, Response } from './plan.worker'
import './sync.css'
export function SyncWorkspace() {
  const id = useProjectStore((s) => s.project.id + active(s.project).id + s.revision)
  return <Panel key={id} />
}
function Panel() {
  const p = useProjectStore((s) => s.project),
    offline = useProjectStore((s) => s.offline),
    l = useLabel(),
    previous = active(p).sync
  const [c, configure] = useState(previous?.config ?? preset()),
    [saved, store] = useState<State['saved']>(previous?.saved ?? [])
  const [scope, range] = useState<Scope>(all),
    [data, inspect] = useState<Analysis>(),
    [plan, preview] = useState<Plan>()
  const [view, display] = useState(0),
    [index, choose] = useState(0),
    [tab, show] = useState(0),
    [section, expand] = useState<Action>()
  const [error, fail] = useState(''),
    [busy, working] = useState(false),
    worker = useRef<Worker | null>(null),
    request = useSync((s) => s.request)
  const cache = useRef<{ key: string; source: Project; analysis: Analysis; plan?: Plan } | null>(null)
  const task = useRef<ReturnType<typeof begin> | null>(null)
  function cancel() {
    task.current?.finish('cancelled')
    task.current = null
    worker.current?.terminate()
    worker.current = null
    working(false)
    preview(undefined)
    display(0)
    fail('')
    program.pause()
  }
  function patch(v: Partial<Config>) {
    cancel()
    configure((old) => (v.grid && old.song !== v.grid.id ? old : { ...old, ...v }))
  }
  function limit(s: Scope) {
    cancel()
    range(s)
  }
  function save(v: State['saved']) {
    cancel()
    store(v)
  }
  function go(i: number) {
    if (!data?.blocks.length) return
    const at = Math.max(0, Math.min(i, data.blocks.length - 1))
    choose(at)
    program.seek(data.blocks[at].scene.start)
  }
  function run(act: Action = 'preview', config = c) {
    cancel()
    const pick = act === 'selected',
      wants = act === 'preview' || act === 'validate',
      key = JSON.stringify([config, scope, saved, offline, wants])
    function receive(analysis: Analysis, result?: Plan) {
      inspect(analysis)
      if (pick) {
        const ids = new Set(useSelectionStore.getState().clipIds),
          frame = program.get().frame
        const matches = analysis.blocks.filter(({ scene: s }) =>
          [...s.audio, ...(previous?.scenes.find((x) => x.id === s.id)?.visual ?? [])].some((id) =>
            ids.has(id)
          )
        )
        const list = matches.length
          ? matches
          : analysis.blocks.filter(({ scene: s }) => s.start <= frame && s.end > frame)
        range({ ...scope, mode: 'selected', ids: list.map((x) => x.scene.id) })
        if (list.length) choose(analysis.blocks.indexOf(list[0]))
      } else choose((n) => Math.max(0, Math.min(n, analysis.blocks.length - 1)))
      preview(result)
      display(result ? 1 : 0)
      show(act === 'validate' || result?.issues.some((x) => x.level === 'critical') ? 2 : result ? 1 : 0)
    }
    if (cache.current?.key === key && cache.current.source === p) {
      receive(cache.current.analysis, cache.current.plan)
      return
    }
    const w = new Worker(new URL('./plan.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    task.current = begin('sync', cancel)
    working(true)
    const onError = (msg: string) => {
      if (worker.current === w) {
        task.current?.finish('failed', msg)
        cancel()
        fail(msg)
      }
    }
    w.onerror = (e) => onError(e.message || 'Worker')
    w.onmessage = ({ data }: MessageEvent<Response>) => {
      if (worker.current !== w) return
      if ('error' in data) {
        onError(data.error)
        return
      }
      w.terminate()
      task.current?.finish('completed')
      task.current = null
      worker.current = null
      working(false)
      cache.current = { key, source: p, ...data }
      receive(data.analysis, data.plan)
    }
    w.postMessage({ p, config, scope, offline, saved, preview: wants } satisfies Query)
  }
  const blocked = !plan || plan.issues.some((x) => x.level === 'critical')
  function accept() {
    if (!plan || blocked) return
    try {
      const state = useProjectStore.getState(),
        next = apply(state.project, plan, state.offline)
      program.pause()
      if (!publish({ ...next, updatedAt: new Date().toISOString() }, { type: 'edit', label: 'autoSync' }))
        throw Error('history')
      cancel()
      inspect(undefined)
      cache.current = null
    } catch (reason) {
      // Metadata refreshes can change the duration without creating an undo entry.
      // The next preview must use the latest project even with unchanged options.
      cache.current = null
      cancel()
      if (reason instanceof Error && reason.message === 'stale') {
        inspect(undefined)
        fail(l(...ui55.sync.uiProjectOrMediaChangedGenerateA))
      } else {
        fail(l(...ui55.sync.uiCannotApplyCheckConflictsAndOffline))
      }
    }
  }
  useEffect(() => {
    if (!request) return
    useSync.setState({ request: undefined })
    const a = request.act
    if (a === 'previous' || a === 'next') go(index + (a === 'next' ? 1 : -1))
    else if (a === 'cancel') cancel()
    else if (a === 'apply') accept()
    else if (['analyze', 'preview', 'validate', 'selected'].includes(a)) run(a)
    else if (a !== 'open') {
      expand(a)
      range({ ...scope, only: a === 'motion' || a === 'subtitle' || a === 'music' ? a : undefined })
      const options: Partial<Config> =
        a === 'narration'
          ? { master: 'narration' }
          : a === 'motion'
            ? { motion: true }
            : a === 'music'
              ? { music: true }
              : { subtitle: c.subtitle === 'off' ? 'new' : c.subtitle }
      patch(options)
      run('analyze', { ...c, ...options })
    }
  }, [request])
  useLayoutEffect(() => {
    useSync.setState({ preview: view && plan ? plan.result : undefined })
    return () => {
      useSync.setState({ preview: undefined })
    }
  }, [view, plan])
  useEffect(
    () => () => {
      task.current?.finish('cancelled')
      worker.current?.terminate()
    },
    []
  )
  const issues = plan?.issues ?? data?.issues
  return (
    <div className="asr sy" data-testid="sync">
      <Settings {...{ c, p, patch, saved, save, section }} />
      <section className="sy-monitor">
        <div className="asr-side sy-head">
          <div className="sy-modes">
            {[0, 1, 2].map((i) => (
              <button
                key={i}
                data-testid={'sy-view-' + i}
                aria-pressed={view === i}
                disabled={i > 0 && !plan}
                onClick={() => {
                  program.pause()
                  display(i)
                }}
              >
                {l('Original|Synced|Side by side', '원본|동기화|나란히').split('|')[i]}
              </button>
            ))}
          </div>
          <small>
            {plan
              ? plan.old + ' → ' + plan.end + ' f'
              : previous
                ? l(...ui55.common.uiApplied) + ' · ' + previous.scenes.length
                : ''}
          </small>
        </div>
        <div className="asr-view">
          {view === 2 && <Compare {...{ p, offline }} />}
          <Monitor />
        </div>
        {data && issues && <Markers {...{ data, p, issues }} />}
        <div className="asr-side sy-actions">
          <button data-testid="sy-analyze" disabled={busy} onClick={() => run('analyze')}>
            {l(...ui55.common.uiAnalyze)}
          </button>
          <button data-testid="sy-plan" disabled={busy} className="asr-action" onClick={() => run()}>
            {plan ? l(...ui55.sync.uiRecalculate) : l(...ui55.sync.uiGeneratePreview)}
          </button>
          <button data-testid="sy-cancel" onClick={cancel}>
            {l(...ui55.common.uiCancel)}
          </button>
          <button data-testid="sy-apply" disabled={blocked || busy} className="sy-apply" onClick={accept}>
            {scope.mode === 'all' && !scope.exclude.length
              ? l(...ui55.sync.uiApplyAll)
              : l(...ui55.sync.uiApplySelection)}
          </button>
        </div>
      </section>
      <Inspector {...{ p, c, scope, patch, limit, plan, data, index, go, tab, show }} />
      <Timeline />
      <div role="status" className="asr-bar">
        <span className={error ? 'warn' : ''}>
          {busy
            ? l(...ui55.sync.uiAnalyzingLocally)
            : error
              ? l(...ui55.sync.uiCheckSettings) + ' · ' + error
              : plan
                ? l(...ui55.sync.uiPreviewOnlyReviewBeforeApplying)
                : l(...ui55.sync.uiChangesAreSavedOnlyWhenYou)}
        </span>
        {plan && (
          <span>
            {plan.elapsed.toFixed(0)} ms · {l(...ui55.common.uiConflicts)}{' '}
            {plan.issues.filter((a) => a.level === 'critical').length} · {l(...ui55.common.uiWarnings)}{' '}
            {plan.issues.filter((a) => a.level === 'warning').length}
          </span>
        )}
      </div>
    </div>
  )
}
