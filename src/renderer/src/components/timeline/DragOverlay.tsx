import { createPortal } from 'react-dom'
import { useState } from 'react'
import { trackNames, active, sequenceSettings, type FrameRate } from '../../../../shared/project'
import { useT, type Key } from '../../i18n'
import { timecode, clamp } from '../../features/time'
import { useTimelineStore as timeline, openDialog } from '../../stores/editor'
import { confirmPlacement, useDrag } from '../../timeline/drag'
import { endOf } from '../../timeline/ranges'
import type { Row } from '../../timeline/viewport'
import { Button } from '../common/UI'
import s from './Drag.module.css'

export function PlacementTools() {
  const t = useT(),
    { mode, stacked, order, syncInsert } = timeline()
  return (
    <div className={s.tools} data-mode={mode}>
      <select
        value={mode}
        aria-label={t('placementMode')}
        onChange={(e) => {
          timeline.setState({ mode: e.target.value as typeof mode })
          e.target.blur()
        }}
      >
        {(['normalMode', 'insertMode', 'overwriteMode'] as const).map((k, i) => (
          <option key={k} value={k}>
            {['◇', '↦', '▧'][i]} {t(k)}
          </option>
        ))}
      </select>
      {mode === 'insertMode' && (
        <label data-tip={t('syncInsert')}>
          <input
            style={{ width: 14 }}
            type="checkbox"
            checked={syncInsert}
            aria-label={t('syncInsert')}
            onChange={(e) => timeline.setState({ syncInsert: e.target.checked })}
          />
        </label>
      )}
      <select
        aria-label={t('placementLayout')}
        value={+stacked}
        onChange={(e) => {
          timeline.setState({ stacked: !!+e.target.value })
          e.target.blur()
        }}
      >
        <option value={0}>↔ {t('sequential')}</option>
        <option value={1}>↕ {t('stackedPlacement')}</option>
      </select>
      <select
        aria-label={t('placementOrder')}
        value={order}
        onChange={(e) => {
          timeline.setState({ order: e.target.value as typeof order })
          e.target.blur()
        }}
      >
        {(['viewOrder', 'selectionOrder', 'nameOrder', 'importOrder'] as const).map((k) => (
          <option key={k} value={k}>
            {t(k)}
          </option>
        ))}
      </select>
    </div>
  )
}
export function DragOverlay({
  rows,
  px,
  header,
  rate
}: {
  rows: Row[]
  px: number
  header: number
  rate: FrameRate
}) {
  const t = useT(),
    v = useDrag((a) => a.preview)
  if (!v || v.adjust) return null
  const { plan: q, point, error, snap, target } = v,
    mode = q?.request.mode ?? 'normalMode',
    move = q && 'move' in q.request ? q.request.move : null
  const label =
    error ??
    (v.external
      ? 'provisional'
      : mode === 'insertMode'
        ? 'dropInsert'
        : mode === 'overwriteMode'
          ? 'dropOverwrite'
          : move
            ? move.copy
              ? 'dropCopy'
              : 'dropMove'
            : 'dropAdd')
  const row = (id?: string) => rows.find((r) => r.track.id === id)
  const stamp = (f: number) => timecode(f, rate)
  const x = clamp(point.clientX + 16, 5, window.innerWidth - 312),
    y = point.clientY > window.innerHeight - 132 ? point.clientY - 120 : point.clientY + 18
  const color = error
    ? '#EF5350'
    : mode === 'overwriteMode'
      ? '#F5AD42'
      : mode === 'insertMode'
        ? '#39C987'
        : '#82b2ff'
  return (
    <>
      <div data-testid="drag-overlay" className={s.overlay} style={{ left: header, color }}>
        {rows
          .filter((r) => q?.targets.has(r.track.id) || r.track === target)
          .map((r) => (
            <i key={r.track.id} className={s.highlight} style={{ top: r.top, height: r.height }} />
          ))}
        {q &&
          Array.from(q.affected.values()).map((c) => {
            const r = row(c.trackId)
            if (!r) return null
            return (
              <div
                className={s.impact}
                key={c.id}
                style={{
                  left: c.startFrame * px,
                  width: c.durationFrames * px,
                  top: r.top + 2,
                  height: r.height - 4
                }}
              >
                {mode === 'insertMode' ? '→ +' + (q.end - q.start) + ' f' : '⚠'}
              </div>
            )
          })}
        {q?.placements.map((c) => {
          const r = row(c.trackId) ?? row(target?.id)
          return (
            r && (
              <div
                className={s.ghost}
                data-testid="ghost"
                key={c.id}
                style={{
                  left: c.startFrame * px,
                  width: Math.max(3, c.durationFrames * px),
                  top: r.top + 2,
                  height: r.height - 4
                }}
              >
                <strong>
                  {move?.copy ? '+ ' : ''}
                  {c.name}
                </strong>
                <br />
                {stamp(c.durationFrames)}
              </div>
            )
          )
        })}
        {v.external && (
          <div
            className={s.ghost}
            style={{ left: v.frame * px, top: row(target?.id)?.top, width: 108, height: 34 }}
          >
            + …
          </div>
        )}
        {snap && <div className={s.snap} data-testid="drag-snap" style={{ left: snap.frame * px }} />}
      </div>
      {createPortal(
        <aside data-testid="drag-tip" className={s.tip} style={{ left: x, top: y, borderColor: color }}>
          <strong style={{ color }}>
            {error ? '⊘ ' : move?.copy ? '+ ' : '◆ '}
            {t(label)} · {row(target?.id)?.label} · {t(mode)}
          </strong>
          {q && (
            <>
              <div>
                {q.placements.length} × {q.placements[0]?.name} {q.delta > 0 ? '+' : ''}
                {q.delta} f
              </div>
              <div>
                {stamp(q.start)} → {stamp(q.end)} · {stamp(q.end - q.start)}
              </div>
            </>
          )}
          {snap && (
            <div style={{ color: '#39D5F6' }}>
              {t(snap.kind)} · {stamp(snap.frame)}
            </div>
          )}
          {q && q.extra.length > 0 && (
            <div>
              {t('newTracks')} +{q.extra.length}
            </div>
          )}
        </aside>,
        document.body
      )}
    </>
  )
}
export function PlacementReview() {
  const t = useT(),
    review = useDrag((a) => a.review),
    [skip, set] = useState(false)
  if (!review) return null
  const { plan: q, p, invalid, external } = review,
    rate = sequenceSettings(p).frameRate,
    tracks = [...active(p).tracks, ...q.extra]
  const name = (id: string) => {
    const key = tracks.find((x) => x.id === id)?.name
    return trackNames.some((k) => k === key) ? t(key as Key) : key
  }
  const line = (c: (typeof q.placements)[number]) => (
    <div key={c.id}>
      {name(c.trackId)} · {c.name} · {timecode(c.startFrame, rate)} → {timecode(endOf(c), rate)}
    </div>
  )
  return (
    <div className="form">
      <strong>
        {t(q.request.mode)} · {q.placements.length} · {t('duration')} {timecode(q.end - q.start, rate)}
      </strong>
      <section className={s.summary}>{q.placements.map(line)}</section>
      {!!q.extra.length && (
        <p>
          {t('newTracks')} +{q.extra.length}
        </p>
      )}
      {q.warning && <p className="warn">{t(q.warning)}</p>}
      {!!q.affected.size && (
        <>
          <b>
            {t('affectedClips')} · {q.affected.size}
          </b>
          <section className={s.summary}>{Array.from(q.affected.values()).map(line)}</section>
        </>
      )}
      {external && <p>{t('importKept')}</p>}
      {!!invalid.length && (
        <label>
          <input checked={skip} type="checkbox" onChange={(e) => set(e.target.checked)} />
          {t('skipUnavailable')} · {t('missingSource')} · {invalid.join(', ')}
        </label>
      )}
      <div className="actions">
        <Button label="cancel" onClick={() => openDialog(null)} />
        <Button
          label="apply"
          disabled={!!invalid.length && !skip}
          className="primary"
          onClick={confirmPlacement}
        />
      </div>
    </div>
  )
}
