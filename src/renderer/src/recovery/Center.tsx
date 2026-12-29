import { Guidance } from '../i18n/Guidance'
import { matches as searchBy } from '../i18n/search'
import { format as format55 } from '../i18n/runtime'
import { useEffect, useMemo, useState } from 'react'
import { ShieldCheck, Clock, Pin } from 'lucide-react'
import type { Entry, Item, Reply, Request } from '../../../shared/recovery/model'
import { useProjectStore as store, openDialog, commitProject, publish } from '../stores/editor'
import { useT, type Key } from '../i18n'
import { usePreferencesStore } from '../stores/preferences'
import { openProject, viewBackups } from '../features/projects'
import { resetMedia, suspendMedia } from '../features/media'
import { capture, refresh, useRecovery, ask, issue } from './state'
import { Storage, Safe, size } from './Settings'
import { plan, options, type Selection, type Mode, type RecoveryPlan } from './plan'
const names = {
  manual: 'rManual',
  auto: 'rAuto',
  checkpoint: 'rCheckpoint',
  export: 'rExport',
  ai: 'rAI',
  major: 'rMajor',
  restore: 'rBeforeRestore',
  emergency: 'rEmergencyKind',
  close: 'rClose'
} as const
const kinds = {
  sequence: 'rSequence',
  scene: 'rScene',
  script: 'rScript',
  track: 'rTrack',
  clip: 'rClip',
  captions: 'rCues',
  cue: 'rCaption',
  keys: 'rKeysOnly',
  graphic: 'rGraphic',
  board: 'rBoard',
  mix: 'rMix',
  ai: 'rAiData'
} as const
const modes = { keep: 'rKeepNow', use: 'rUse', copy: 'rAdd', skip: 'rSkip' } as const
export function RecoveryCenter({ all }: { all: boolean }) {
  const t = useT(),
    { info, warning } = useRecovery(),
    [every, scope] = useState(all)
  const s = store(),
    [id, choose] = useState(''),
    [busy, work] = useState(false),
    [msg, show] = useState('')
  useEffect(() => {
    void refresh(true)
  }, [])
  const list = (info.items ?? []).filter((r) => every || r.projectId === s.project.id)
  const row = list.find((r) => r.id === id) ?? list.find((r) => r.interrupted && !r.broken) ?? list[0]
  const action = async (q: Request) => {
    work(true)
    show(t('rWorking'))
    try {
      const r = await ask(q)
      if (!r.error) await refresh()
      show(r.error ? t(issue(r.error)) : '')
    } finally {
      work(false)
    }
  }
  return (
    <section className="r54" data-testid="recovery-center">
      <div className="r54line">
        <button aria-pressed={!every} onClick={() => scope(false)}>
          {t('rCurrent')}
        </button>
        <button aria-pressed={every} onClick={() => scope(true)}>
          {t('rAll')} · {t('locVersions', { count: info.items?.length ?? 0 })}
        </button>
        <button disabled={busy} onClick={() => void refresh(true)}>
          {t('rReload')}
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            work(true)
            const ok = await capture('checkpoint')
            if (ok) await refresh()
            work(false)
            show(t(ok ? 'rCheckpointSaved' : 'rFailure'))
          }}
        >
          {t('checkpoint54')}
        </button>
        <Safe />
      </div>
      {warning && (
        <div role="alert">
          <em>{t(warning)}</em>
          <Guidance code={warning} />
        </div>
      )}
      {!!info.interrupted?.length && (
        <details>
          <summary>
            {t('rInterruptedJobs')} · {info.interrupted.length}
          </summary>
          {t('rNoRetry')}
          {info.interrupted.map((j, i) => (
            <p key={i}>
              {j.kind} · {j.id} · {j.percent ?? '—'}%
            </p>
          ))}
        </details>
      )}
      <div className="r54body">
        <div className="r54list">
          {list.map((i) => (
            <button
              key={i.id}
              disabled={busy}
              data-testid="version-row"
              aria-pressed={row === i}
              onClick={() => {
                choose(i.id)
                show('')
              }}
            >
              <strong>
                {i.pinned && <Pin size={13} />} {i.label || i.name}
              </strong>
              <small>
                {format55().dateTime(i.created)} · r{i.revision}
              </small>
              <span>
                {t(names[i.reason])} · {size(i.bytes)}
              </span>
              {i.broken ? <em>{t('rBroken')}</em> : i.interrupted ? <em>{t('rInterrupted')}</em> : null}
            </button>
          ))}
        </div>
        {row ? (
          <Details key={row.id} row={row} busy={busy} work={work} action={action} />
        ) : (
          <p>{t('rEmpty')}</p>
        )}
      </div>
      <output>{msg}</output>
      <Storage />
      <div className="r54line">
        <button onClick={() => openDialog(null)}>{t('rLater')}</button>
        <button onClick={() => void viewBackups()}>{t('backups')}</button>
      </div>
    </section>
  )
}
function Details({
  row,
  busy,
  work,
  action
}: {
  row: Item
  busy: boolean
  work: (b: boolean) => void
  action: (q: Request) => Promise<void>
}) {
  const t = useT(),
    ko = usePreferencesStore((s) => s.lang === 'ko')
  const [preview, set] = useState<Reply>(),
    [label, name] = useState(row.label),
    [message, show] = useState('')
  const current = store((s) => s.project)
  const id = row.id
  const versions = useRecovery((s) => s.info.items)?.filter((i) => i.projectId === row.projectId) ?? []
  const check = async () => {
    work(true)
    show(t('rChecking'))
    const r = await ask({ op: 'verify', id, open: false, ko })
    set(r)
    show(r.error ? t(issue(r.error)) : '')
    work(false)
  }
  const open = async () => {
    work(true)
    show(t('rWorking'))
    const s = store.getState()
    if (!(await capture('restore', s)) || store.getState().project !== s.project) {
      show(t('rRecheck'))
      work(false)
      return
    }
    store.setState({ switching: true })
    const resume = await suspendMedia()
    try {
      const r = await ask({ op: 'verify', id, ko, open: true })
      if (!r.project) {
        resume()
        show(t(issue(r.error)))
        return
      }
      openDialog(null)
      commitProject(r.project, '', r.offline ?? [], true)
      resetMedia()
      if (store.getState().project.id === r.project.id) {
        useRecovery.setState({
          status: 'rCopied',
          render: r.delivery ? { id: r.project.id, delivery: r.delivery } : undefined
        })
        const saved = await capture('emergency')
        if (saved && row.interrupted) await ask({ op: 'ack', id })
        if (saved && store.getState().project.id === r.project.id) useRecovery.setState({ status: 'rCopied' })
        void refresh()
      }
    } finally {
      store.setState({ switching: false })
      work(false)
    }
  }
  const stats: [
    Key,
    keyof Pick<Entry, 'sequences' | 'clips' | 'media' | 'cues' | 'images' | 'audio'>,
    number
  ][] = [
    ['rSequences', 'sequences', current.sequences.length],
    [
      'rClips',
      'clips',
      current.sequences.reduce((n, s) => n + s.tracks.reduce((a, b) => a + b.clips.length, 0), 0)
    ],
    [
      'rCues',
      'cues',
      current.sequences.reduce(
        (n, s) => n + (s.captions?.tracks.reduce((a, b) => a + b.cues.length, 0) ?? 0),
        0
      )
    ],
    ['rMedia', 'media', current.mediaAssets.length],
    ['rImages', 'images', current.mediaAssets.filter((a) => a.type === 'image').length],
    ['rAudio', 'audio', current.mediaAssets.filter((a) => a.type === 'audio').length]
  ]
  return (
    <div className="r54detail">
      <h3>{row.name}</h3>
      <small>
        <Clock size={13} /> {format55().dateTime(row.created)} · {t('rRevision')} {row.revision} ·{' '}
        {row.base ? t('rJournal') + ' ' + row.depth : t('rFull')} · {Math.floor(row.duration / 60)}m{' '}
        {(row.duration % 60).toFixed(1)}s
      </small>
      <small>
        {t('rLast')} ·{' '}
        {(['manual', 'auto'] as const).map((reason) => {
          const when = versions.find((i) => i.reason === reason && !i.broken)?.created
          return (
            <span key={reason}>
              {t(names[reason])} {when ? format55().dateTime(when) : '—'}　
            </span>
          )
        })}{' '}
        · {t('rChangedFields')} {row.changed}
      </small>
      <div className="r54stats">
        {stats.map(([k, key, count]) => (
          <div key={k}>
            {t(k)}
            <b>
              {format55().number(row[key])}{' '}
              {count !== row[key] && (
                <small>
                  ({row[key] - count > 0 ? '+' : ''}
                  {row[key] - count})
                </small>
              )}
            </b>
          </div>
        ))}
      </div>
      <small>
        {t('rCompare')} · {t('rInterruptedJobs')} {row.jobs.length}
      </small>
      <div className="r54line">
        <button className="r54main" disabled={busy} onClick={check}>
          {t('rVerify')}
        </button>
        <span>
          {preview?.project ? (
            <>
              <ShieldCheck size={14} /> {t('rVerified')} ·{' '}
              {preview.report?.status === 'relink'
                ? t('rNeedsRelink')
                : preview.report?.status === 'review'
                  ? t('rReviewNeeded')
                  : ''}{' '}
              {t('rMissing')} {preview.offline?.length}
            </>
          ) : (
            t(preview?.error || row.broken ? 'rBroken' : 'rPending')
          )}
        </span>
      </div>
      {preview?.project && (
        <>
          <div className="r54line">
            <button className="r54main" data-testid="restore-copy" disabled={busy} onClick={open}>
              {t('rRestore')}
            </button>
            {preview.source && (
              <button
                disabled={busy}
                onClick={() => void openProject({ op: 'openRecent', path: preview.source! })}
              >
                {t('rOpen')}
              </button>
            )}
          </div>
          <p>{t('rFullCopy')}</p>
          {preview.delivery && (
            <p>
              {t('rExport')} · {preview.delivery.settings.width} × {preview.delivery.settings.height} ·{' '}
              {preview.delivery.settings.video} · {preview.delivery.start}–{preview.delivery.end}
            </p>
          )}
          {preview.report && (
            <small>
              {t('rAiData')} · {t('rVerified')} {preview.report.verifiedOutputs} · {t('rInterruptedJobs')}{' '}
              {preview.report.unresolvedJobs}
            </small>
          )}
          {preview.offline?.length ? (
            <em>
              {preview.project.mediaAssets
                .filter((a) => preview.offline?.includes(a.id))
                .map((a) => a.name)
                .slice(0, 20)
                .join(', ')}
            </em>
          ) : null}
          <small>{preview.project.sequences.map((s) => s.name).join(' · ')}</small>
          {current.id === row.projectId && <Parts row={row} data={preview} busy={busy} work={work} />}
          <div className="r54line">
            {t('rReport')}
            {(['json', 'txt'] as const).map((format) => (
              <button
                key={format}
                disabled={busy}
                onClick={async () => {
                  const r = await ask({ op: 'report', id, format })
                  show(r.cancelled ? '' : t(r.error ? issue(r.error) : 'rSavedReport'))
                }}
              >
                {format.toUpperCase()}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="r54line">
        <input
          aria-label={t('rLabel')}
          value={label}
          maxLength={100}
          placeholder={t('rLabel')}
          onChange={(e) => name(e.target.value)}
        />
        <button
          disabled={busy || row.live || row.label === label}
          onClick={() => action({ op: 'mark', id, label, pinned: row.pinned })}
        >
          {t('rRename')}
        </button>
        <button
          disabled={busy || row.live}
          onClick={() => action({ op: 'mark', id, label, pinned: !row.pinned })}
        >
          {t(row.pinned ? 'rUnpin' : 'rPin')}
        </button>
        <button
          disabled={busy || row.pinned || row.live}
          onClick={() => {
            if (confirm(t('rDeleteAsk'))) void action({ op: 'remove', id })
          }}
        >
          {t('rDelete')}
        </button>
        {row.interrupted && (
          <button
            disabled={busy}
            onClick={() => {
              if (confirm(t('rNoPrompt'))) void action({ op: 'ack', id })
            }}
          >
            {t('rDismiss')}
          </button>
        )}
      </div>
      <output role="status">{message}</output>
    </div>
  )
}
function Parts({
  data,
  row,
  busy,
  work
}: {
  data: Reply
  row: Item
  busy: boolean
  work: (b: boolean) => void
}) {
  const t = useT(),
    [query, search] = useState(''),
    [mode, choose] = useState<Mode>('keep'),
    [selected, select] = useState<Selection>(),
    [result, set] = useState<RecoveryPlan>(),
    [status, show] = useState('')
  const items = useMemo(() => options(data.project!), [data])
  const filtered = items.filter((i) => searchBy(query, kinds[i.kind], i.name)).slice(0, 80)
  const apply = async () => {
    if (!result?.next) return
    const s = store.getState()
    work(true)
    try {
      if (
        s.revision !== result.targetRevision ||
        !(await capture('restore', s)) ||
        store.getState().project !== s.project
      ) {
        show(t('rRecheck'))
        return
      }
      show(t(publish(result.next, { type: 'batch', label: 'recovery54' }) ? 'rDone' : 'rFailure'))
      set(undefined)
    } finally {
      work(false)
    }
  }
  return (
    <details>
      <summary>{t('rPartial')}</summary>
      <input
        value={query}
        placeholder={t('rSelect')}
        onChange={(e) => {
          search(e.target.value)
          set(undefined)
          select(undefined)
        }}
      />
      <select
        aria-label={t('rItem')}
        value={selected ? filtered.indexOf(selected) : -1}
        onChange={(e) => {
          select(filtered[+e.target.value])
          set(undefined)
        }}
      >
        <option value={-1}>—</option>
        {filtered.map((r, i) => (
          <option key={i} value={i}>
            {t(kinds[r.kind])} · {r.name}
          </option>
        ))}
      </select>
      <div className="r54line">
        <select
          value={mode}
          onChange={(e) => {
            choose(e.target.value as Mode)
            set(undefined)
          }}
        >
          {(Object.keys(modes) as Mode[]).map((k) => (
            <option key={k} value={k}>
              {t(modes[k])}
            </option>
          ))}
        </select>
        <button
          disabled={!selected || busy}
          onClick={() => {
            const s = store.getState()
            set(plan(s.project, data.project!, selected!, mode, row.revision, s.revision))
            show('')
          }}
        >
          {t('rPlan')}
        </button>
      </div>
      {result && (
        <div>
          <p>
            r{result.sourceRevision} → r{result.targetRevision} · {size(result.estimatedStorage)} ·{' '}
            {t('rDependencies')} {result.requiredDependencies.length} · {t('rConflict')}{' '}
            {result.conflictingItems.length}
          </p>
          <p>
            {result.missingDependencies.length
              ? t('rUnavailable')
              : !result.next
                ? t('rNoEdit')
                : selected?.name}
          </p>
          <button
            disabled={
              !result.next || busy || result.requiredDependencies.some((id) => data.offline?.includes(id))
            }
            onClick={apply}
          >
            {t('rApply')}
          </button>
        </div>
      )}
      <output>{status}</output>
    </details>
  )
}
