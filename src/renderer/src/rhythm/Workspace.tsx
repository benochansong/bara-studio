import { ui55 } from '../i18n/labels'
import { digest } from '../../../shared/duck/model'
import { useRef, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Activity, X } from 'lucide-react'
import { active, contentLength } from '../../../shared/project'
import { intensity } from '../../../shared/rhythm/profiles'
import { rate } from '../../../shared/transitions/timing'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { Controls } from './Controls'
import { Review } from './Review'
import { Monitor } from './Monitor'
import { useDirector, type Studio } from './session'
import './rhythm.css'
export function RhythmLink() {
  const l = useLabel()
  return (
    <button onClick={() => window.dispatchEvent(new Event('bara-rhythm'))}>
      <Activity size={14} />
      {l(...ui55.rhythm.uiEditingDirector)}
    </button>
  )
}
export function RhythmWorkspace() {
  const [show, set] = useState(false)
  useEffect(() => {
    const open = () => {
      if (!document.querySelector('dialog[open]')) {
        program.pause()
        set(true)
      }
    }
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.altKey && e.shiftKey && e.code === 'KeyE' && !e.repeat) {
        e.preventDefault()
        e.stopPropagation()
        open()
      }
    }
    window.addEventListener('keydown', key, true)
    window.addEventListener('bara-rhythm', open)
    return () => {
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('bara-rhythm', open)
    }
  }, [])
  return show ? createPortal(<Editor close={() => set(false)} />, document.body) : null
}
function Timeline({ v }: { v: Studio }) {
  const { at, p, s, l, opt, adjust, x, q, jump, ko } = v
  const z = opt.profile,
    duration = contentLength(s) || 1,
    px = (n: number) => (1000 * n) / duration
  const names = ko
    ? '평탄|점진 상승|점진 하강|물결|느림 빠름 느림|빠름 느림 빠름|다큐멘터리|순위|감성|사용자 설정'
    : 'Flat|Gradual increase|Gradual decrease|Wave|Slow fast slow|Fast slow fast|Documentary arc|Ranking arc|Emotional arc|Custom'
  return (
    <footer>
      <div className="rd-row">
        <b>{l(...ui55.rhythm.uiPacing)}</b>
        <select value={z.arc} onChange={(e) => adjust({ arc: +e.target.value })}>
          {names.split('|').map((n, i) => (
            <option key={n} value={i}>
              {n}
            </option>
          ))}
        </select>
        <button onClick={() => adjust({ arc: 9, points: z.points.slice(0, -1) })} disabled={!z.points.length}>
          {l(...ui55.rhythm.uiRemovePoint)}
        </button>
        <small>{l(...ui55.rhythm.uiShiftClickToShapeTheCurve)}</small>
        <small>{l(...ui55.rhythm.uiEnergyBeatsEditsProtectedDensity)}</small>
      </div>
      <svg
        viewBox="0 0 1000 100"
        preserveAspectRatio="none"
        onClick={(e) => {
          const b = e.currentTarget.getBoundingClientRect(),
            x = (e.clientX - b.x) / b.width
          if (e.shiftKey && z.points.length < 256)
            adjust({
              arc: 9,
              points: [...z.points, [x, Math.max(0, Math.min(1, 1 - (2 * (e.clientY - b.y)) / b.height))]]
            })
          else jump(Math.min(duration - 1, Math.round(x * duration)))
        }}
      >
        {x?.stats.density.map((n, i) => (
          <rect
            key={i}
            x={i * 12.5}
            y={86}
            width={12}
            height={14}
            fill="#4285ff"
            opacity={Math.min(0.95, 0.12 + n * 0.19)}
          />
        ))}
        {x?.regions.map((r, i) => (
          <rect
            key={i}
            x={px(r.start)}
            width={Math.max(0.8, px(r.end - r.start))}
            height={8}
            y={75}
            fill={r.locked ? '#ff8278' : '#f3bf64'}
            opacity=".6"
          />
        ))}
        {x?.signals.map((sig) => {
          const c = s.tracks.flatMap((t) => t.clips).find((c) => c.id === sig.id)
          return c ? (
            <g key={sig.id}>
              <polyline
                fill="none"
                stroke="#6984a8"
                points={sig.energy
                  .map((e, i) => [px(c.startFrame + i * 0.25 * rate(p)), 66 - 22 * e].join(','))
                  .join(' ')}
              />
              {sig.silence.map((r, i) => (
                <rect key={i} x={px(r.start)} width={px(r.end - r.start)} y={56} height={8} fill="#79b8f8" />
              ))}
            </g>
          ) : null
        })}
        {q?.beats.map((b, i) => (
          <path key={i} stroke="#65d6c6" d={'M' + px(b.at) + ' 67 v' + (b.strong ? -32 : -10)} />
        ))}
        {q?.decisions.map((d) => (
          <path
            key={d.id}
            stroke={d.state === 'Approved' ? '#5ee1aa' : d.state === 'Rejected' ? '#596070' : '#9ab9ff'}
            d={'M' + px(d.at) + ' 71 v-47'}
          />
        ))}
        <polyline
          fill="none"
          stroke="#619cff"
          strokeWidth="2"
          points={Array.from(
            { length: 101 },
            (_, i) => i * 10 + ',' + (51 - 47 * intensity(z, i / 100))
          ).join(' ')}
        />
        {z.arc === 9 &&
          z.points.map(([x, y], i) => <circle key={i} cx={x * 1000} cy={51 - y * 47} r="3" fill="#fff" />)}
        <path stroke="white" d={'M' + px(at) + ' 0v100'} />
      </svg>
    </footer>
  )
}
function Editor({ close }: { close: () => void }) {
  const v = useDirector(),
    { l, t, q, x, s, at, info, busy, preview, stale, ready } = v,
    ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  const exit = () => {
    if (!busy && (!v.dirty || confirm(l(...ui55.common.uiDiscardUnappliedChanges)))) close()
  }
  const n = contentLength(s),
    after = contentLength(active(preview.project)),
    m = x?.stats,
    changed = q && digest(q.settings) !== digest(v.opt)
  const metrics = [
    [l(...ui55.common.uiDuration), n + ' → ' + after + ' f'],
    [l(...ui55.rhythm.uiShots), m?.shots],
    [l(...ui55.rhythm.uiMeanMedian), m ? m.mean.toFixed(1) + ' / ' + m.median.toFixed(1) + ' s' : null],
    [l(...ui55.rhythm.uiCutsMin), m?.cpm.toFixed(1)],
    [l(...ui55.common.uiTransitions), active(preview.project).transitions?.length ?? 0],
    [l(...ui55.rhythm.uiRepeated), m?.repeated],
    [l(...ui55.rhythm.uiReadingAlerts), m?.reading],
    [l(...ui55.rhythm.uiProtected), x?.regions.length]
  ]
  return (
    <dialog
      ref={ref}
      className="rd"
      onCancel={(e) => {
        e.preventDefault()
        exit()
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <Activity size={18} />
        <strong>{l(...ui55.rhythm.uiEditingDirector)}</strong>
        <small>{l(...ui55.rhythm.uiLocalRuleBased)}</small>
        <span />
        {!busy ? (
          <button
            className="rd-primary"
            data-testid="rd-start"
            disabled={!n}
            onClick={() => void v.analyze()}
          >
            {l(...ui55.rhythm.uiAnalyzePlan)}
          </button>
        ) : (
          <>
            <button onClick={v.pause}>
              {v.paused ? l(...ui55.common.uiResume2) : l(...ui55.common.uiPause)}
            </button>
            <button onClick={v.cancel}>{l(...ui55.common.uiCancel)}</button>
          </>
        )}
        <button disabled={busy || !v.old} onClick={() => void v.analyze(true)}>
          {l(...ui55.rhythm.uiReanalyzeSavedPlan)}
        </button>
        <button disabled={busy || !q || stale || changed} onClick={() => v.commit(false)}>
          {l(...ui55.rhythm.uiCheckpoint)}
        </button>
        <button
          className="rd-primary"
          data-testid="rd-apply"
          disabled={busy || !q || !ready.length || stale || changed || !!preview.error}
          onClick={() => v.commit(true)}
        >
          {l(...ui55.rhythm.uiApplyApproved)} · {ready.length}
        </button>
        <button data-testid="rd-close" aria-label={l(...ui55.common.uiClose)} onClick={exit}>
          <X size={15} />
        </button>
      </header>
      <aside>
        <fieldset disabled={busy}>
          <Controls v={v} />
        </fieldset>
      </aside>
      <main>
        <div className="rd-metrics">
          {metrics.map(([title, value]) => (
            <div key={title}>
              <small>{title}</small>
              <b>{value ?? '—'}</b>
            </div>
          ))}
        </div>
        <Monitor v={v} />
        <div className="rd-status" data-testid="rd-status">
          {busy && info
            ? t(info.stage) + ' ' + info.done + '/' + info.total
            : t(stale ? 'Stale' : preview.error || v.message)}{' '}
          <small>
            {info && !busy
              ? Math.round(info.ms) +
                ' ms · ' +
                info.hits +
                '/' +
                info.total +
                ' ' +
                l(...ui55.rhythm.uiCache)
              : s.name}{' '}
            · {at} f
          </small>
        </div>
        {q && <small>{q.warnings.map(t).join(' · ')}</small>}
        <Timeline v={v} />
      </main>
      <aside>
        <fieldset disabled={busy}>
          <Review v={v} />
        </fieldset>
      </aside>
    </dialog>
  )
}
