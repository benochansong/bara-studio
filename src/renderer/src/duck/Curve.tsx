import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { isSpeech, uid, interval } from '../../../shared/duck/detect'
import {
  curves,
  type AudioAutomationPlan as Plan,
  type SpeechRegion as Region,
  type DuckingPoint as Point
} from '../../../shared/duck/model'
import { dot, simplify, value } from '../../../shared/duck/envelope'
import { regenerateAudioAutomationPlan } from '../../../shared/duck/plan'
import { useLabel } from '../components/engine/state'
import { curveNames } from './Controls'
type Props = {
  p: Plan
  set: (v: Plan) => void
  n: number
  jump: (n: number) => void
  focus: string
  choose: (x: string) => void
  scan: (range: [number, number]) => void
}
export function Curve({ p, set, n, jump, focus, choose, scan }: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    [zoom, scale] = useState(1),
    [src, select] = useState(''),
    [rid, pick] = useState(''),
    [pid, mark] = useState(''),
    [copy, save] = useState<Point[]>([])
  const source = p.sourceTrackIds.includes(src) ? src : p.sourceTrackIds[0]
  const e = p.generatedEnvelopes.find((a) => a.targetTrackId === focus) ?? p.generatedEnvelopes[0]
  const width = p.length / zoom,
    start = Math.max(0, Math.min(p.length - width, n - width / 2)),
    end = start + width
  const x = (t: number) => ((t - start) * 1000) / width,
    y = (v: number) => 116 + v * 2
  const h = p.hz,
    sec = (t: number) => +(t / h).toFixed(4)
  const regions = p.voiceRegions.filter((r) => r.sourceTrackId === source)
  const r =
    regions.find((r) => r.id === rid) ??
    regions.find((r) => r.startSample <= n && r.endSample > n) ??
    regions.find(isSpeech)
  const points = e?.points ?? [],
    pt = points.find((x) => x.id === pid) ?? points.find((x) => x.timeSample >= n)
  const wave = p.analysisResults.find((a) => a.id === source),
    target = p.analysisResults.find((a) => a.id === e?.targetTrackId)
  const path = (a: typeof wave, base: number, duck = false) =>
    a?.wave
      .map((v, i) => {
        const t = (i * p.length) / a.wave.length
        if (t < start || t > end) return ''
        const m = Math.min(26, Math.sqrt(v) * 44) * (duck ? 10 ** (-value(points, t) / 20) : 1)
        return 'M' + x(t).toFixed(1) + ' ' + (base - m).toFixed(1) + 'v' + (2 * m).toFixed(1)
      })
      .join(' ')
  const visible = regions.filter((r) => r.endSample >= start && r.startSample <= end)
  const names = {
    speech: l(...ui55.duck.uiSpeech),
    manual: l(...ui55.duck.uiManual),
    silence: l(...ui55.common.uiSilence),
    excluded: l(...ui55.common.uiExcluded),
    noise: l(...ui55.common.uiNoise),
    review: l(...ui55.common.uiReview),
    possible: l(...ui55.duck.uiPossible)
  }
  function update(rows: Region[]) {
    const voiceRegions = rows.sort((a, b) => a.startSample - b.startSample)
    set(regenerateAudioAutomationPlan({ ...p, voiceRegions, loudnessResults: [] }))
  }
  function revise(v: Partial<Region>) {
    if (!r || (r.locked && v.locked !== false)) return
    const a = { ...r, ...v, manuallyEdited: true }
    if (a.startSample >= 0 && a.endSample <= p.length && a.startSample < a.endSample) {
      pick(r.id)
      update(p.voiceRegions.map((b) => (b === r ? a : b)))
    }
  }
  function edit(list: Point[], lock = e.locked) {
    const rows = list.slice().sort((a, b) => a.timeSample - b.timeSample)
    if (
      rows.some(
        (x, i) =>
          x.timeSample < 0 || x.timeSample > p.length || (i && rows[i - 1].timeSample === x.timeSample)
      )
    )
      return
    set({
      ...p,
      loudnessResults: [],
      generatedEnvelopes: p.generatedEnvelopes.map((a) =>
        a === e ? { ...a, points: rows, locked: lock } : a
      )
    })
  }
  function move(v: Partial<Point>) {
    if (pt && !e.locked && (!pt.locked || v.locked === false))
      edit(points.map((a) => (a === pt ? { ...a, ...v, manual: true } : a)))
  }
  const next = r && regions.find((a) => a.startSample >= r.endSample && !a.locked && isSpeech(a))
  return (
    <>
      <div data-line="">
        <select value={source} onChange={(a) => select(a.target.value)}>
          {p.sourceTrackIds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        →
        <select value={e?.targetTrackId} onChange={(a) => choose(a.target.value)}>
          {p.targetTrackIds.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
        <button aria-label={uiText55('aZoomIn')} onClick={() => scale(Math.min(512, zoom * 2))}>
          ＋
        </button>
        <button aria-label={uiText55('aZoomOut')} onClick={() => scale(Math.max(1, zoom / 2))}>
          −
        </button>
        <button onClick={() => scale(1)}>{l(...ui55.common.uiFit)}</button>
        <output>
          {sec(n)} s · {e?.enabled ? value(points, n).toFixed(2) : '0'} dB
        </output>
      </div>
      <svg
        data-testid="duck-curve"
        viewBox="0 0 1000 208"
        preserveAspectRatio="none"
        onPointerDown={(event) => {
          const b = event.currentTarget.getBoundingClientRect()
          jump(Math.round(start + ((event.clientX - b.left) * width) / b.width))
        }}
      >
        <path stroke="#34373f" d="M0 60H1000 M0 116H1000 M0 140H1000 M0 164H1000 M0 188H1000" />
        {visible.map((a) => (
          <rect
            key={a.id}
            x={x(a.startSample)}
            y={1}
            width={Math.max(0.5, x(a.endSample) - x(a.startSample))}
            height={56}
            fill={
              {
                manual: '#4285ff',
                speech: '#38bdf8',
                excluded: '#ef4444',
                possible: '#f59e0b',
                silence: '#111216',
                review: '#d946ef',
                noise: '#94a3b8'
              }[a.status]
            }
            opacity={a === r ? 0.65 : 0.24}
            onPointerDown={(ev) => {
              ev.stopPropagation()
              pick(a.id)
              jump(a.startSample)
            }}
          >
            <title>
              {names[a.status]} · {sec(a.startSample)} s
            </title>
          </rect>
        ))}
        <path stroke="#38bdf8" d={path(wave, 30)} pointerEvents="none" />
        <path stroke="#53605d" d={path(target, 87)} />
        <path stroke="#22c55e" d={path(target, 87, true)} />
        <polyline
          stroke="#facc15"
          strokeWidth="2"
          fill="none"
          points={Array.from(
            { length: 1001 },
            (_, i) => i + ',' + y(value(points, start + (i * width) / 1000))
          ).join(' ')}
        />
        {points
          .filter((a) => a.timeSample >= start && a.timeSample <= end)
          .slice(0, 2000)
          .map((a) => (
            <circle
              key={a.id}
              r={a === pt ? 6 : 3}
              fill={a.locked ? '#f97316' : '#facc15'}
              cx={x(a.timeSample)}
              cy={y(a.gainReductionDb)}
              onPointerDown={(ev) => {
                ev.stopPropagation()
                mark(a.id)
                jump(a.timeSample)
              }}
            />
          ))}
        <path d={'M' + x(n) + ' 0v208'} stroke="#fff" strokeWidth="1.5" pointerEvents="none" />
      </svg>
      <small>
        {sec(start)}s · {l(...ui55.duck.uiVoiceOriginalGainPreviewCurve)} · {sec(end)}s
      </small>
      <details open>
        <summary>
          {l(...ui55.duck.uiSpeechRegions)} · {regions.filter(isSpeech).length}
        </summary>
        <div data-line="">
          <button
            disabled={!source || n >= p.length}
            onClick={() => {
              const a = interval(source, n, Math.min(n + h, p.length))
              pick(a.id)
              update([...p.voiceRegions, a])
            }}
          >
            ＋ {l(...ui55.duck.uiManual)}
          </button>
          {r && (
            <>
              <select
                value={r.id}
                onChange={(a) => {
                  pick(a.target.value)
                  jump(regions.find((b) => b.id === a.target.value)!.startSample)
                }}
              >
                {regions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {sec(a.startSample)} · {names[a.status]}
                  </option>
                ))}
              </select>
              <span>
                {r.speaker}{' '}
                {r.detectionSource.startsWith('subtitle')
                  ? l(...ui55.duck.uiEstimatedCue)
                  : r.detectionSource === 'manual'
                    ? l(...ui55.duck.uiManual)
                    : r.detectionSource}{' '}
                · {r.averageLevel.toFixed(1)} dB · {Math.round(r.confidence * 100)}%
              </span>
              <button onClick={() => revise({ locked: !r.locked })}>
                {r.locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
              </button>
              <button onClick={() => scan([r.startSample, r.endSample])}>
                {l(...ui55.duck.uiRescanRange)}
              </button>
            </>
          )}
        </div>
        {r && (
          <fieldset disabled={r.locked}>
            <label>
              {l(...ui55.common.uiStart)}
              <input
                type="number"
                step=".01"
                value={sec(r.startSample)}
                onChange={(a) => revise({ startSample: Math.round(+a.target.value * h) })}
              />
            </label>
            <label>
              {l(...ui55.common.uiEnd2)}
              <input
                type="number"
                step=".01"
                value={sec(r.endSample)}
                onChange={(a) => revise({ endSample: Math.round(+a.target.value * h) })}
              />
            </label>
            <button onClick={() => revise({ startSample: n, endSample: n + r.endSample - r.startSample })}>
              {l(...ui55.duck.uiMoveToCursor)}
            </button>
            <button
              disabled={n <= r.startSample || n >= r.endSample}
              onClick={() =>
                update([
                  ...p.voiceRegions.filter((a) => a !== r),
                  { ...r, manuallyEdited: true, endSample: n },
                  { ...r, id: uid(), startSample: n, manuallyEdited: true }
                ])
              }
            >
              {l(...ui55.common.uiSplit)}
            </button>
            <button
              disabled={
                !next ||
                regions.some(
                  (a) => a.locked && a.startSample > r.startSample && next && a.startSample < next.startSample
                )
              }
              onClick={() =>
                next &&
                update([
                  ...p.voiceRegions.filter(
                    (a) =>
                      a.sourceTrackId !== source ||
                      a.endSample <= r.startSample ||
                      a.startSample >= next.endSample
                  ),
                  { ...r, endSample: next.endSample, status: 'manual', manuallyEdited: true }
                ])
              }
            >
              {l(...ui55.common.uiMergeNext)}
            </button>
            <button onClick={() => revise({ status: isSpeech(r) ? 'excluded' : 'manual' })}>
              {isSpeech(r) ? l(...ui55.common.uiExclude) : l(...ui55.duck.uiMarkSpeech)}
            </button>
            <button onClick={() => update(p.voiceRegions.filter((a) => a !== r))}>
              {l(...ui55.common.uiDelete)}
            </button>
          </fieldset>
        )}
      </details>
      {e && (
        <details open>
          <summary>
            {l(...ui55.duck.uiEnvelope)} · {points.length}
          </summary>
          <button onClick={() => edit(points, !e.locked)}>
            {e.locked ? l(...ui55.common.uiUnlock) : l(...ui55.duck.uiFreeze)}
          </button>
          <button onClick={() => save(points)}>{l(...ui55.common.uiCopy)}</button>
          <button
            disabled={e.locked || !copy.length || points.some((a) => a.locked)}
            onClick={() => edit(copy.map((a) => ({ ...a, id: uid(), manual: true })))}
          >
            {l(...ui55.common.uiPaste)}
          </button>
          <button
            disabled={e.locked}
            onClick={() => {
              const a = { ...dot(n, value(points, n)), manual: true }
              mark(a.id)
              edit([...points, a])
            }}
          >
            {l(...ui55.common.uiAddPoint)}
          </button>
          <button disabled={e.locked} onClick={() => edit(simplify(points))}>
            {l(...ui55.duck.uiSimplify)}
          </button>
          <button
            disabled={e.locked}
            onClick={() => edit(points.map((a) => (a.locked ? a : { ...a, interpolation: 'smooth' })))}
          >
            {l(...ui55.common.uiSmooth)}
          </button>
          <button
            disabled={e.locked}
            onClick={() =>
              set(
                regenerateAudioAutomationPlan({
                  ...p,
                  config: { ...p.config, automationPolicy: 'regenerate' },
                  generatedEnvelopes: p.generatedEnvelopes.map((a) =>
                    a === e ? { ...a, points: a.points.filter((v) => v.locked) } : a
                  )
                })
              )
            }
          >
            {l(...ui55.duck.uiResetCurve)}
          </button>
          {pt && (
            <fieldset disabled={e.locked}>
              <label>
                s
                <input
                  type="number"
                  disabled={pt.locked}
                  step=".01"
                  value={sec(pt.timeSample)}
                  onChange={(a) => move({ timeSample: Math.round(h * +a.target.value) })}
                />
              </label>
              <label>
                dB
                <input
                  disabled={pt.locked}
                  type="number"
                  min={0}
                  max={40}
                  step=".5"
                  value={+pt.gainReductionDb.toFixed(3)}
                  onChange={(a) => move({ gainReductionDb: Math.max(0, Math.min(40, +a.target.value)) })}
                />
              </label>
              <select
                value={pt.interpolation}
                onChange={(a) => move({ interpolation: a.target.value as Point['interpolation'] })}
              >
                {curves.map((k, i) => (
                  <option key={k} value={k}>
                    {l(k, curveNames[i])}
                  </option>
                ))}
              </select>
              {(['handleIn', 'handleOut'] as const).map((k) => (
                <label key={k}>
                  {l(k, k === 'handleIn' ? '들어옴' : '나감')}
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={pt[k]}
                    onChange={(a) => move({ [k]: +a.target.value })}
                  />
                </label>
              ))}
              <button onClick={() => move({ locked: !pt.locked })}>
                {pt.locked ? l(...ui55.common.uiUnlock) : l(...ui55.common.uiLock)}
              </button>
              <button disabled={pt.locked} onClick={() => edit(points.filter((a) => a !== pt))}>
                {l(...ui55.common.uiDelete)}
              </button>
            </fieldset>
          )}
        </details>
      )}
    </>
  )
}
