import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { registry } from '../../../shared/transitions/registry'
import type { Studio } from './session'
export function Review({ v }: { v: Studio }) {
  const { l, t, ko, x, q, d, change, regen, s, select, index, jump, shift, stale } = v
  const [page, open] = useState(0),
    [tap, press] = useState<number[]>([])
  const clip = s.tracks.find((t) => t.id === d?.track)?.clips.find((c) => c.id === d?.target)
  const bpm = x?.signals.find((s) => s.bpm)?.bpm
  const lock = q?.settings.gridLocked
  return (
    <>
      <div className="rd-row">
        {[
          l(...ui55.common.uiPlan),
          l(...ui55.rhythm.uiIssues),
          l(...ui55.rhythm.uiSpeech),
          l(...ui55.common.uiBeats)
        ].map((name, i) => (
          <button key={name} aria-pressed={i === page} onClick={() => open(i)}>
            {name}
          </button>
        ))}
      </div>
      {page === 0 && q && (
        <>
          <h3>
            {l(...ui55.rhythm.uiDecisions)} · {q.decisions.length}
          </h3>
          <div className="rd-row">
            <button data-testid="rd-all" onClick={() => change({ state: 'Approved' }, true)}>
              {l(...ui55.rhythm.uiAcceptAll)}
            </button>
            <button onClick={() => change({ state: 'Rejected' }, true)}>
              {l(...ui55.rhythm.uiRejectAll)}
            </button>
            <button onClick={() => change({ state: 'Pending' }, true)}>{l(...ui55.common.uiReset)}</button>
          </div>
          <div className="rd-list">
            {q.decisions.map((e, i) => (
              <button
                key={e.id}
                data-testid={'rd-item-' + i}
                aria-pressed={i === index}
                onClick={() => select(i)}
              >
                <code>{e.at}</code> {t(e.kind)}{' '}
                <small>
                  {e.locked ? '◆ ' : ''}
                  {t(e.state)}
                </small>
              </button>
            ))}
          </div>
          {d && (
            <>
              <h3>
                {index + 1} · {t(d.kind)} · {Math.round(d.score * 100)}%
              </h3>
              <p>
                {clip?.name} · {d.track} · {d.at} → {d.to} f
              </p>
              <p>
                {t(d.reason)} · Δ {d.delta} f <em>{t(d.warning)}</em>
              </p>
              <fieldset disabled={d.locked}>
                {d.kind === 'Transition' && (
                  <select
                    data-testid="rd-fx"
                    value={d.preset}
                    onChange={(e) => change({ preset: +e.target.value })}
                  >
                    {registry
                      .filter((v) => ![9, 10].includes(v.id))
                      .map((v) => (
                        <option key={v.id} value={v.id}>
                          {ko ? v.ko : v.name}
                        </option>
                      ))}
                  </select>
                )}
                {['Transition', 'J', 'L'].includes(d.kind) && (
                  <label>
                    {l(...ui55.common.uiFrames)}
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={Math.abs(d.to - d.at)}
                      onChange={(e) =>
                        change({ to: Math.max(0, d.at + (d.kind === 'J' ? -1 : 1) * +e.target.value) })
                      }
                    />
                  </label>
                )}
                <div className="rd-row">
                  <button className="rd-primary" onClick={() => change({ state: 'Approved' })}>
                    {l(...ui55.common.uiAccept)}
                  </button>
                  <button data-testid="rd-reject" onClick={() => change({ state: 'Rejected' })}>
                    {l(...ui55.common.uiReject)}
                  </button>
                  <button disabled={stale} onClick={regen}>
                    {l(...ui55.common.uiRegenerate)}
                  </button>
                </div>
              </fieldset>
              <button aria-pressed={d.locked} onClick={() => change({ locked: !d.locked })}>
                {d.locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
              </button>
            </>
          )}
        </>
      )}
      {page === 1 && x && (
        <>
          <h3>
            {l(...ui55.rhythm.uiReviewFlags)} · {x.notes.length}
          </h3>
          {x.notes.map((n, i) => (
            <button key={i} onClick={() => jump(n.at)}>
              {n.at} · {t(n.reason)}
            </button>
          ))}
          <h3>{l(...ui55.rhythm.uiProtectedRanges)}</h3>
          {x.regions.map((r, i) => (
            <button key={i} onClick={() => jump(r.start)}>
              {r.start}–{r.end} · {t(r.reason)}
            </button>
          ))}
        </>
      )}
      {page === 2 && (
        <>
          {s.transcript?.segments.map((r) => (
            <button key={r.id} onClick={() => jump(Math.round((x?.fps ?? 30) * r.start))}>
              {r.edited ?? r.text}
            </button>
          ))}
          {s.captions?.tracks.flatMap((t) =>
            t.cues.map((r) => (
              <button key={r.id} onClick={() => jump(r.startFrame)}>
                {r.startFrame} · {r.text}
              </button>
            ))
          )}
          {!s.transcript && !s.captions && <p>{l(...ui55.rhythm.uiNoTranscriptOrCaptions)}</p>}
        </>
      )}
      {page === 3 && q && (
        <>
          <h3>
            {l(...ui55.common.uiEstimated)} · {bpm ? bpm.toFixed(1) : '—'} BPM
          </h3>
          <button
            onClick={() =>
              press([...tap.filter((n) => performance.now() - n < 6000), performance.now()].slice(-8))
            }
          >
            {l(...ui55.rhythm.uiTapTempo)}{' '}
            {tap.length >= 2 ? Math.round((60000 * (tap.length - 1)) / (tap.at(-1)! - tap[0])) : ''}
          </button>
          <button disabled={stale} aria-pressed={lock} onClick={() => shift(0, 1, !lock)}>
            {l(...ui55.rhythm.uiLockGrid)}
          </button>
          <fieldset disabled={lock || stale || !q.beats.length}>
            <div className="rd-row">
              {[-1, 1].map((n) => (
                <button key={n} onClick={() => shift(n, 1, false)}>
                  {n}f
                </button>
              ))}
              {[0.5, 2].map((n) => (
                <button key={n} onClick={() => shift(0, n, false)}>
                  × {n}
                </button>
              ))}
            </div>
            <button onClick={() => shift(v.at - q.beats[0].at, 1, false)}>
              {l(...ui55.rhythm.uiSetFirstBeatHere)}
            </button>
          </fieldset>
          {q.beats.map((b, i) => (
            <button key={i} onClick={() => jump(b.at)}>
              {b.strong ? '◆' : '·'} {b.at}
            </button>
          ))}
        </>
      )}
      {!x && page !== 2 && <p>{l(...ui55.rhythm.uiAnalyzeTheTimelineToReviewLocal)}</p>}
    </>
  )
}
