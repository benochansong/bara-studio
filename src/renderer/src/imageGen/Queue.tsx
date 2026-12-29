import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { cost, terminal } from '../../../shared/imageGen/plan'
import { cloud } from '../../../shared/imageGen/workflow'
import { data, ui, set, rows, safe, run, retry, move, cancel, restore } from './state'
import { word, msg, size } from './ui'
export function Confirmation() {
  const { preview: q } = ui(),
    l = useLabel()
  if (!q) return null
  const { list, reply } = q,
    lib = data(),
    p = list[0].settings,
    stats = cost(list, lib)
  return (
    <div className="ig-confirm" role="dialog">
      <h3>
        {l(...ui55.imageGen.uiReviewImageRequests)} · {p.provider} · {p.model}
      </h3>
      <p>
        {new Set(list.map((j) => j.scene)).size} {l(...ui55.common.uiScenes2)} · {stats.count}{' '}
        {l(...ui55.imageGen.uiImages2)} · {l(...ui55.imageGen.uiRawEstimate)} {size(stats.bytes)} ·{' '}
        {stats.ms ? Math.ceil(stats.ms / 1000) + 's' : l(...ui55.imageGen.uiTimeUnknown)} ·{' '}
        {l(...ui55.imageGen.uiApprovedFilesProtected)}
      </p>
      {cloud(p) ? (
        <p className="vp-warn">
          {l(...ui55.imageGen.uiExternalTransferTextOnly)} · USD {stats.estimated.toFixed(4)} ·{' '}
          {l(...ui55.imageGen.uiRemainingMonthlyProject)} {reply.remaining} / {reply.project}
        </p>
      ) : (
        <p>{l(...ui55.imageGen.uiLocalOperationNoExternalAPICharge)}</p>
      )}
      <div className="ig-plan">
        {list.map((j) => (
          <section key={j.id}>
            <b>
              {j.sceneNo + 1}.{j.shotNo + 1} · {word(j.settings.tool)} · {j.settings.width}×
              {j.settings.height}
              {!cloud(p) && ' · Seed ' + j.settings.seed} {j.ref && l(...ui55.imageGen.uiInput) + j.ref}
            </b>
            <p>{j.prompt}</p>
            <small>{j.negative}</small>
          </section>
        ))}
      </div>
      <button data-testid="ig-confirm" className="vp-primary" onClick={() => safe(run)}>
        {l(...ui55.imageGen.uiConfirmAndStart)}
      </button>
      <button onClick={() => set({ preview: undefined })}>{l(...ui55.common.uiCancel)}</button>
    </div>
  )
}
export function Queue() {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    u = ui(),
    { jobs, results } = data(),
    off = useProjectStore((s) => s.offline),
    [filter, show] = useState(''),
    [limit, more] = useState(60)
  const retried = new Set(jobs.map((x) => x.retryOf))
  const failed = jobs.filter((j) => j.phase === 'Failed' && (!j.remote || terminal(j)) && !retried.has(j.id)),
    pending = jobs.filter(
      (j) => j.phase === 'Queued' && !u.progress[j.id] && !results.some((r) => r.job === j.id)
    ),
    average = results.reduce((n, r) => n + r.ms, 0) / (results.length || 1)
  const index = new Map(results.map((x) => [x.job, x]))
  const list = jobs
    .filter((j) => {
      const r = index.get(j.id)
      return (
        !filter ||
        (filter === 'Missing' && r && off.includes(r.media)) ||
        (filter === 'Generating' && !!u.progress[j.id]) ||
        (filter === 'Review' && r?.status === 'Review') ||
        (filter !== 'Review' && (filter === j.phase || filter === r?.status))
      )
    })
    .reverse()
  const shots = rows().filter((x) => x.s.footage !== 'Required'),
    assigned = new Set(
      jobs.filter((j) => index.has(j.id) && !off.includes(index.get(j.id)!.media)).map((j) => j.shot)
    )
  const paid = jobs.filter((j) => cloud(j.settings))
  return (
    <>
      <div className="ig-stats">
        {[
          [l(...ui55.common.uiScenes), new Set(rows().map((x) => x.s.id)).size],
          [l(...ui55.imageGen.uiTargetShots), shots.length],
          [l(...ui55.imageGen.uiUnfilled), shots.filter((x) => !assigned.has(x.h.id)).length],
          [l(...ui55.imageGen.uiRequested), jobs.length],
          [l(...ui55.imageGen.uiSaved), results.length],
          [l(...ui55.common.uiApproved), results.filter((r) => r.status === 'Approved').length],
          [l(...ui55.common.uiFailed), jobs.filter((j) => j.phase === 'Failed').length],
          [l(...ui55.imageGen.uiRevisions), results.filter((r) => r.status === 'Regenerate').length],
          [l(...ui55.imageGen.uiStorage), size(results.reduce((n, r) => n + r.bytes, 0))]
        ].map(([k, n]) => (
          <div key={k}>
            <b>{n}</b>
            <small>{k}</small>
          </div>
        ))}
      </div>
      <p>
        {l(...ui55.common.uiModel)} · {jobs.at(-1)?.settings.model || u.p.model || 'N/A'} ·{' '}
        {l(...ui55.common.uiElapsed)} {u.busy ? Math.floor((Date.now() - u.started) / 1000) + 's' : 'N/A'} ·{' '}
        {l(...ui55.imageGen.uiEstimatedRequestsReportedCost)} USD{' '}
        {paid.reduce((n, j) => n + j.settings.unit, 0).toFixed(4)} / {paid.length ? 'N/A' : '0'}
      </p>
      <p>
        {l(...ui55.imageGen.uiAverage)} {average ? (average / 1000).toFixed(1) + 's' : 'N/A'} ·{' '}
        {l(...ui55.imageGen.uiSampledPeakVRAM)}{' '}
        {results.some((r) => r.peak) ? size(Math.max(...results.map((r) => r.peak ?? 0))) : 'N/A'} ·{' '}
        {l(...ui55.common.uiRemaining)}{' '}
        {average && u.busy ? Math.round((average * u.queue.length) / 1000) + 's' : 'N/A'}
      </p>
      <div className="vp-bar">
        {u.busy ? (
          <>
            <button onClick={() => set({ paused: !u.paused })}>
              {u.paused ? l(...ui55.common.uiResume) : l(...ui55.imageGen.uiPauseQueue)}
            </button>
            <button onClick={() => safe(() => cancel())}>{l(...ui55.imageGen.uiCancelRemaining)}</button>
          </>
        ) : (
          <>
            <button onClick={() => safe(restore)}>{l(...ui55.imageGen.uiRecoverSavedJobs)}</button>
            <button disabled={!pending.length} onClick={() => safe(() => retry(pending))}>
              {l(...ui55.imageGen.uiResumeQueued)} {pending.length}
            </button>
            <button disabled={!failed.length} onClick={() => safe(() => retry(failed))}>
              {l(...ui55.common.uiRetryFailed)} {failed.length}
            </button>
          </>
        )}
        <select value={filter} onChange={(e) => show(e.target.value)}>
          {[
            '',
            'Generating',
            'Queued',
            'Review',
            'Approved',
            'Regenerate',
            'Missing',
            'Failed',
            'Unknown',
            'Cancelled'
          ].map((k) => (
            <option key={k} value={k}>
              {word(k || 'All')}
            </option>
          ))}
        </select>
      </div>
      {list.slice(0, limit).map((j) => {
        const live = u.progress[j.id],
          r = index.get(j.id),
          rank = u.queue.findIndex((x) => x.id === j.id)
        return (
          <section key={j.id}>
            <div className="vp-bar">
              <b>
                {j.sceneNo + 1}.{j.shotNo + 1} · {word(live?.phase ?? r?.status ?? j.phase)}
              </b>
              <small>
                {j.settings.model} · {j.id.slice(0, 8)}
              </small>
              {rank >= 0 && (
                <>
                  <span>#{rank + 1}</span>
                  {[-1, 1].map((n) => (
                    <button key={n} onClick={() => move(j.id, n)}>
                      {n < 0 ? '↑' : '↓'}
                    </button>
                  ))}
                </>
              )}
              {(live || rank >= 0) && (
                <button onClick={() => safe(() => cancel(j.id))}>{l(...ui55.common.uiCancel)}</button>
              )}
              {!u.busy && !r && (
                <button disabled={j.phase === 'Unknown' && !j.remote} onClick={() => safe(() => retry([j]))}>
                  {j.remote && !terminal(j)
                    ? l(...ui55.imageGen.uiCheckServerResult)
                    : l(...ui55.common.uiRetry)}
                </button>
              )}
              {r && (
                <button onClick={() => set({ chosen: r.id, tab: 'Gallery' })}>
                  {l(...ui55.imageGen.uiViewResult)}
                </button>
              )}
            </div>
            {live && (
              <>
                <progress value={live.step} max={live.total || j.settings.steps} /> {live.step} / {live.total}{' '}
                {live.available !== undefined && size(live.available)}{' '}
                {live.preview && (
                  <img alt={uiText55('aPreview')} src={live.preview} style={{ maxWidth: 220 }} />
                )}
              </>
            )}
            {j.reason && <p className="vp-warn">{msg(j.reason)}</p>}
            <small>{j.prompt.slice(0, 90)}</small>
          </section>
        )
      })}
      {limit < list.length && <button onClick={() => more(limit + 60)}>{l(...ui55.common.uiMore)}</button>}
    </>
  )
}
