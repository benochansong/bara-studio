import { clipTime } from '../../../../shared/time/mapping'
import { useState, type ReactNode } from 'react'
import {
  trackNames,
  sequenceSettings,
  type TimelineClip as Clip,
  type Project
} from '../../../../shared/project'
import { assetUrl } from '../../../../shared/media'
import { useT, type Key } from '../../i18n'
import { fps, timecode, timecodeToFrames } from '../../features/time'
import { openDialog, useWorkspaceStore, useTimelineStore, useProjectStore } from '../../stores/editor'
import { usePreferencesStore } from '../../stores/preferences'
import { program } from '../../preview/transport'
import { edit, useEdit, acceptEdit, chosen } from '../../timeline/editActions'
import { planEdit, type Edit } from '../../timeline/editing'
import { bounds, endOf } from '../../timeline/ranges'
import { handles } from '../../timeline/trim'
import { issue, colors } from '../../timeline/commands'
import { Button } from '../common/UI'
import s from './Edit.module.css'
function Form({ op, children, can = true }: { op: Edit; children: ReactNode; can?: boolean }) {
  const { project: p, offline } = useProjectStore(),
    t = useT()
  let error: Key | undefined,
    valid = false,
    warnings: Key[] = []
  try {
    const draft = planEdit(p, op, offline)
    valid = draft.changed
    warnings = draft.warnings
  } catch (e) {
    error = issue(e)
  }
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid && can) edit(op)
      }}
    >
      {children}
      {error && <small className="warn">{t(error)}</small>}
      {warnings.map((k) => (
        <small key={k} className="warn">
          {t(k)}
        </small>
      ))}
      <div className="actions">
        <Button label="cancel" onClick={() => openDialog(null)} />
        <Button label="apply" type="submit" disabled={!valid || !can} className="primary" />
      </div>
    </form>
  )
}
function Duration({ c, p }: { c: Clip; p: Project }) {
  const t = useT(),
    r = sequenceSettings(p).frameRate,
    b = bounds(p, c),
    h = handles(p, c)
  const [rate, setRate] = useState<number | null>(null),
    [adjust, setAdjust] = useState(false)
  const [unit, setUnit] = useState('framesUnit'),
    [value, set] = useState(String(c.durationFrames))
  const [ripple, shift] = useState(false),
    [linked, link] = useState(useTimelineStore.getState().linked)
  const prefs = usePreferencesStore()
  const [stretch, retime] = useState(false)
  const [pitch, maintain] = useState(c.preservePitch ?? prefs.pitch)
  const still = c.type === 'image' || c.type === 'text' || c.holdSeconds !== undefined
  const frames =
    unit === 'framesUnit'
      ? Number(value)
      : unit === 'seconds'
        ? Math.round(+value * fps(r))
        : (timecodeToFrames(value, r, prefs.drop) ?? 0)
  const length = (b.end - b.start) * fps(r)
  const speed = adjust ? (rate ?? length / frames) : undefined
  const format = (n: number, unit: string) =>
    unit === 'framesUnit'
      ? String(n)
      : unit === 'seconds'
        ? String(+(n / fps(r)).toFixed(6))
        : timecode(n, r, prefs.drop)
  const duration: Edit = {
    kind: 'duration',
    id: c.id,
    frames,
    speed,
    ripple,
    linked,
    stretch,
    pitch: adjust ? pitch : undefined
  }
  return (
    <Form op={duration}>
      <b>
        {c.name} · {timecode(c.durationFrames, r)} · {(c.playbackRate ?? 1) * 100}%
      </b>
      {c.type !== 'text' && (
        <Button label="timeRemap" className="secondary" onClick={() => openDialog('timeRemap')} />
      )}
      {!still && (
        <>
          <small>
            {t('sourceRange')} {b.start.toFixed(3)} – {b.end.toFixed(3)} / {b.limit.toFixed(3)} s　·　
            {+fps(b.sr).toFixed(3)} fps
          </small>
          <small>
            {t('sourceHandles')}　{h.left} / {h.right} f
          </small>
          <label className="field">
            {t('durationMode')}
            <select
              value={+adjust}
              onChange={(e) => {
                setAdjust(!!+e.target.value)
                setRate(null)
              }}
            >
              <option value={0}>{t('adjustTrim')}</option>
              <option value={1}>{t('adjustSpeed')}</option>
            </select>
          </label>
          <label className="field">
            {t('clipSpeed')}
            <select
              aria-label={t('clipSpeed')}
              value={rate ?? ''}
              onChange={(e) => {
                const n = +e.target.value
                if (!n) {
                  setRate(null)
                  return
                }
                setAdjust(true)
                setRate(n)
                set(format(Math.max(1, Math.round(length / n)), unit))
              }}
            >
              <option value="">{+((speed ?? c.playbackRate ?? 1) * 100).toFixed(3)}%</option>
              {[0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n * 100}%
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label className="field">
        {t('length')}
        <input
          aria-label={t('length')}
          value={value}
          onChange={(e) => {
            set(e.target.value)
            setRate(null)
          }}
        />
      </label>
      <select
        aria-label={t('timecodeInput')}
        value={unit}
        onChange={(e) => {
          setUnit(e.target.value)
          set(format(Number.isSafeInteger(frames) && frames > 0 ? frames : c.durationFrames, e.target.value))
        }}
      >
        {(['framesUnit', 'seconds', 'timecodeInput'] as const).map((k) => (
          <option value={k} key={k}>
            {t(k)}
          </option>
        ))}
      </select>
      <label>
        <input type="checkbox" checked={ripple} onChange={(e) => shift(e.target.checked)} />
        {t('rippleFollowing')}
      </label>
      {c.linkedGroupId && (
        <label>
          <input type="checkbox" checked={linked} onChange={(e) => link(e.target.checked)} />
          {t('applyLinked')}
        </label>
      )}
      {adjust && (
        <>
          <label>
            <input
              type="checkbox"
              checked={pitch}
              disabled={!('preservesPitch' in HTMLMediaElement.prototype)}
              onChange={(e) => maintain(e.target.checked)}
            />
            {t('keepPitch')}
          </label>
          {(c.animation || c.camera) && (
            <label>
              <input type="checkbox" checked={stretch} onChange={(e) => retime(e.target.checked)} />
              {t('animStretch')}
            </label>
          )}
          <small>{t('speedNote')}</small>
        </>
      )}
    </Form>
  )
}
function Properties({ c }: { c: Clip }) {
  const [name, set] = useState(c.name),
    [color, choose] = useState(c.labelColor),
    t = useT()
  return (
    <Form op={{ kind: 'properties', id: c.id, name, color }}>
      <label className="field">
        {t('clipLabel')}
        <input value={name} maxLength={255} onChange={(e) => set(e.target.value)} />
      </label>
      <label className="field">
        {t('labelColor')}
        <input type="color" value={color ?? colors[3]} onChange={(e) => choose(e.target.value)} />
      </label>
      <small>
        {t('sourceRange')} {c.sourceInFrame} – {c.sourceOutFrame} f
      </small>
      <small>
        {t('clipStart')} {c.startFrame} f　·　{t('clipEnd')} {endOf(c)} f
      </small>
    </Form>
  )
}
function Hold({ c, p }: { c: Clip; p: Project }) {
  const r = sequenceSettings(p).frameRate,
    t = useT(),
    b = bounds(p, c),
    [frame] = useState(program.get().frame)
  const [frames, set] = useState(Math.round(fps(r) * 3)),
    [replace, toggle] = useState(false)
  const [audio, choose] = useState<'silence' | 'keepAudio' | 'syncRipple'>('silence'),
    [ready, show] = useState(0)
  const a = p.mediaAssets.find((v) => v.id === c.assetId),
    at = c.remap ? clipTime(c, fps(r), frame - c.startFrame) : b.start + (frame - c.startFrame) * b.step
  return (
    <Form can={ready === 1} op={{ kind: 'hold', id: c.id, frame, frames, replace, audio }}>
      <b>
        {c.name} · {timecode(frame, r)}
      </b>
      {a && frame >= c.startFrame && frame < endOf(c) && (
        <video
          className={s.sample}
          muted
          preload="auto"
          src={assetUrl(a.id, a.thumbnailKey)}
          style={{ visibility: ready === 1 ? 'visible' : 'hidden' }}
          onLoadedMetadata={(e) => {
            e.currentTarget.currentTime = Math.min(e.currentTarget.duration - 0.0001, at + 0.0001)
          }}
          onSeeked={(e) => show(Math.abs(e.currentTarget.currentTime - at) < 0.001 ? 1 : -1)}
          onError={() => show(-1)}
        />
      )}
      {ready < 0 && <p className="warn">{t('holdError')}</p>}
      <small>{t('holdInfo')}</small>
      <label className="field">
        {t('length')} ({t('framesUnit')})
        <input type="number" min={1} value={frames} onChange={(e) => set(+e.target.value)} />
      </label>
      <label>
        <input
          type="checkbox"
          checked={replace}
          onChange={(e) => {
            toggle(e.target.checked)
            choose('silence')
          }}
        />
        {t('holdReplace')}
      </label>
      <label className="field">
        {t('audio')}
        <select value={audio} onChange={(e) => choose(e.target.value as typeof audio)}>
          <option value="silence">{t(replace ? 'muteHold' : 'silence')}</option>
          <option value="keepAudio">{t('keepAudio')}</option>
          {!replace && <option value="syncRipple">{t('syncRipple')}</option>}
        </select>
      </label>
    </Form>
  )
}
export function EditDialogs() {
  const dialog = useWorkspaceStore((s) => s.dialog),
    review = useEdit((s) => s.review),
    p = useProjectStore((s) => s.project),
    t = useT(),
    r = sequenceSettings(p).frameRate
  if (dialog === 'editReview' && review) {
    const { warnings, changes, spans } = review.draft
    return (
      <div className="form">
        {warnings.map((k) => (
          <p key={k} className="warn">
            {t(k)}
          </p>
        ))}
        <b>
          {t('affectedClips')} · {changes.size}
        </b>
        {spans.length > 0 && (
          <span>
            {spans.length} × {t('reviewTime')}　
            {timecode(
              spans.reduce((n, [a, b]) => n + b - a, 0),
              r
            )}
          </span>
        )}
        <section className={s.changes}>
          {spans.map(([a, b]) => (
            <div key={a}>
              {timecode(a, r)} → {timecode(b, r)}
            </div>
          ))}
          {review.p.sequences
            .find((a) => a.id === review.p.activeSequenceId)
            ?.tracks.map((track) =>
              track.clips
                .filter((c) => changes.has(c.id))
                .map((c) => {
                  const items = changes.get(c.id)!
                  return (
                    <div key={c.id}>
                      {trackNames.some((k) => k === track.name) ? t(track.name as Key) : track.name} ·{' '}
                      {c.name} · {timecode(c.startFrame, r)} – {timecode(endOf(c), r)} →{' '}
                      {items.length
                        ? items
                            .map((m) => timecode(m.startFrame, r) + ' – ' + timecode(endOf(m), r))
                            .join(', ')
                        : t('delete')}
                    </div>
                  )
                })
            )}
        </section>
        <div className="actions">
          <Button label="cancel" onClick={() => openDialog(null)} />
          <Button label="apply" onClick={acceptEdit} className="primary" />
        </div>
      </div>
    )
  }
  const c = chosen()
  if (!c) return <p>{t('missingSource')}</p>
  if (dialog === 'clipDuration') return <Duration c={c} p={p} />
  if (dialog === 'hold') return <Hold c={c} p={p} />
  return <Properties c={c} />
}
