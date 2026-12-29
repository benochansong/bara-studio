import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useRef } from 'react'
import { autoKeys, bell, latency, tail, delayMs } from '../../../shared/fx/model'
import { filters, slopes, isAdvanced, registry, ten, centers, fftSizes } from '../../../shared/fx/registry'
import { limits } from '../../../shared/mixer/schema'
import type { Channel } from '../../../shared/mixer/schema'
import { useLabel } from '../components/engine/state'
import { NumberField } from '../mixer/Strip'
import { useProjectStore } from '../stores/editor'
import { send } from '../audio/playback'
import { capture } from '../../../shared/fx/fft'
import type { AudioData, Result } from './listen'
import { type Editor, updateBand } from './Graphs'
import css from './FX.module.css'

type Props = Editor & {
  source?: AudioData
  result?: Result
  channel: Channel
  automate?: (k: string) => void
  fail: () => void
  solo: boolean
  toggle: () => void
}
type Control = {
  label: string
  unit: string
  value: number
  min: number
  max: number
  step: number
  initial: number
  set: (n: number, live?: boolean) => void
}
function Knob({ value, min, max, step, set, initial, label, unit }: Control) {
  const start = useRef([0, 0])
  function drag(e: React.PointerEvent<HTMLButtonElement>, live: boolean) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const n = start.current[1] + ((start.current[0] - e.clientY) * (max - min)) / (e.shiftKey ? 1800 : 180)
    set(Math.max(min, Math.min(max, Math.round(n / step) * step)), live)
  }
  return (
    <div className={css.knob}>
      <span>{label}</span>
      <button
        aria-label={label + ' ' + unit}
        onPointerDown={(e) => {
          start.current = [e.clientY, value]
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => drag(e, true)}
        onPointerUp={(e) => drag(e, false)}
        onDoubleClick={() => set(initial)}
        style={{ transform: 'rotate(' + (((value - min) * 280) / (max - min) - 140) + 'deg)' }}
      />
      <NumberField value={value} label={label} min={min} max={max} on={(v) => set(v)} />
      {unit}
    </div>
  )
}
function Slider({ label, value, min, max, step, initial, set, unit }: Control) {
  const start = useRef([0, 0])
  const change = (v: number, live = false) =>
    set(Math.min(max, Math.max(min, step === 1 ? Math.round(v) : v)), live)
  return (
    <div className={css.field} onDoubleClick={() => set(initial)}>
      <span>{label}</span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onPointerDown={(e) => {
          start.current = [e.clientX, value]
        }}
        onPointerMove={(e) => {
          if (e.buttons && e.shiftKey)
            change(start.current[1] + ((e.clientX - start.current[0]) * (max - min)) / 1500, true)
        }}
        onChange={(e) => change(+e.target.value, true)}
        onPointerUp={(e) => change(+e.currentTarget.value)}
        onKeyUp={(e) => change(+e.currentTarget.value)}
      />
      <NumberField value={value} min={min} max={max} on={(v) => change(v)} label={label} />
      <small>{unit}</small>
    </div>
  )
}
export function Graphic({ f, hz, change }: Editor) {
  const l = useLabel(),
    freq = f.type === 'graphic10' ? ten : centers
  return (
    <div className={css.graphic}>
      {freq.map((a, i) => {
        const v = f.params!['g' + i],
          set = (n: number, live = false) => change({ ...f, params: { ...f.params, ['g' + i]: n } }, live)
        return (
          <div
            key={a}
            title={a >= hz / 2 ? l(...ui55.fx.uiAboveNyquist) : a + ' Hz'}
            onDoubleClick={() => set(0)}
          >
            <small>{v.toFixed(1)}</small>
            <input
              type="range"
              aria-label={a + ' Hz'}
              min={-12}
              max={12}
              step={0.1}
              value={v}
              disabled={a >= hz / 2}
              onChange={(e) => set(+e.target.value, true)}
              onKeyUp={(e) => set(+e.currentTarget.value)}
              onPointerUp={(e) => set(+e.currentTarget.value)}
            />
            <span>{a >= 1000 ? a / 1000 + 'k' : a}</span>
          </div>
        )
      })}
    </div>
  )
}
export function Inspector({
  f,
  hz,
  band,
  select,
  change,
  source,
  result,
  automate,
  channel,
  fail,
  solo,
  toggle
}: Props) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    assets = useProjectStore((s) => s.project.mediaAssets)
  const b = f.bands?.[band],
    p = f.params,
    k = f.type
  const update = (key: string, n: number, live = false) => change({ ...f, params: { ...p, [key]: n } }, live)
  const keys = autoKeys(f),
    graph = k === 'graphic10' || k === 'graphic31'
  const label = (s: string) =>
    s.replace(/[A-Z]/g, (x) => ' ' + x.toLowerCase()).replace(/^./, (x) => x.toUpperCase())
  const [lo, hi] = limits('fx/' + f.id, channel)
  return (
    <>
      <div className={css.row}>
        <small>
          {latency(f, hz)} smp · {l(...ui55.fx.uiTail)} ≤ {(tail(f, hz) / hz).toFixed(2)} s
        </small>
        {automate && (
          <select aria-label={l(...ui55.fx.uiAutomate)} value="" onChange={(e) => automate(e.target.value)}>
            <option value="">{l(...ui55.fx.uiAutomate2)}</option>
            {(keys.length ? keys : ['value']).map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        )}
      </div>
      {isAdvanced(k) ? (
        <div className={css.knobs}>
          {(['inputGainDb', 'wet', 'outputGainDb'] as const).map((key, i) => (
            <Knob
              key={key}
              label={l(['Input', 'Wet', 'Output'][i], ['입력', '효과', '출력'][i])}
              value={f[key] ?? 0}
              min={i === 1 ? 0 : -60}
              max={i === 1 ? 100 : 24}
              step={0.1}
              initial={i === 1 ? 100 : 0}
              unit={i === 1 ? '%' : 'dB'}
              set={(v, live) => change({ ...f, [key]: v }, live)}
            />
          ))}
        </div>
      ) : (
        <>
          <Slider
            label={l(...ui55.common.uiValue)}
            value={f.value}
            set={(value, live) => change({ ...f, value }, live)}
            min={lo}
            max={hi}
            step={0.1}
            initial={0}
            unit={k === 'delay' ? 'ms' : k === 'gain' ? 'dB' : ''}
          />
          <Slider
            label={l(...ui55.common.uiWet)}
            value={f.wet}
            set={(wet, live) => change({ ...f, wet }, live)}
            min={0}
            max={100}
            step={1}
            initial={100}
            unit="%"
          />
        </>
      )}
      {b && f.bands && (
        <>
          <div className={css.row}>
            {f.bands.map((_, i) => (
              <button aria-pressed={i === band} key={i} onClick={() => select(i)}>
                {i + 1}
              </button>
            ))}
            <button
              aria-label={uiText55('aAdd')}
              disabled={f.bands.length >= 16}
              onClick={() => {
                change({ ...f, bands: [...f.bands!, bell(1000)] })
                select(f.bands!.length)
              }}
            >
              ＋
            </button>
            <button
              aria-label={uiText55('aRemove')}
              disabled={f.bands.length < 2}
              onClick={() => {
                change({ ...f, bands: f.bands!.filter((_, i) => i !== band) }, false, band)
                select(0)
              }}
            >
              −
            </button>
          </div>
          <div className={css.row}>
            <select
              value={b.type}
              onChange={(e) => change(updateBand(f, band, { type: e.target.value as typeof b.type }))}
            >
              {filters.map((x, i) => (
                <option key={x} value={x}>
                  {l(
                    x,
                    [
                      '벨',
                      '고역 통과',
                      '저역 통과',
                      '저역 셸프',
                      '고역 셸프',
                      '노치',
                      '대역 통과',
                      '전역 통과'
                    ][i]
                  )}
                </option>
              ))}
            </select>
            <button
              aria-pressed={b.enabled}
              onClick={() => change(updateBand(f, band, { enabled: !b.enabled }))}
            >
              ON
            </button>
            <button
              aria-pressed={b.bypass}
              onClick={() => change(updateBand(f, band, { bypass: !b.bypass }))}
            >
              {l(...ui55.common.uiBypass)}
            </button>
            <button onClick={toggle} aria-pressed={solo}>
              {l(...ui55.fx.uiSolo)}
            </button>
            <button
              aria-label={uiText55('aReset')}
              onClick={() => change(updateBand(f, band, bell(b.frequency)))}
            >
              ↺
            </button>
          </div>
          {(['frequency', 'gain', 'q'] as const).map((key, i) =>
            (key === 'gain' && !['bell', 'lowShelf', 'highShelf'].includes(b.type)) ||
            (key === 'q' &&
              b.slope === 6 &&
              b.type.endsWith('Pass') &&
              ['highPass', 'lowPass'].includes(b.type)) ? null : (
              <Slider
                key={key}
                label={l(['Frequency', 'Gain', 'Q'][i], ['주파수', '게인', 'Q'][i])}
                unit={['Hz', 'dB', ''][i]}
                min={[20, -24, 0.1][i]}
                max={[Math.min(20000, hz / 2 - 1), 24, 30][i]}
                initial={[1000, 0, 1][i]}
                step={[1, 0.1, 0.01][i]}
                value={b[key]}
                set={(v, live) => change(updateBand(f, band, { [key]: v }), live)}
              />
            )
          )}
          <small>
            {l(...ui55.fx.uiBandwidth)} ≈ {(b.frequency / b.q).toFixed(1)} Hz
          </small>
          {['highPass', 'lowPass'].includes(b.type) && (
            <select
              value={b.slope}
              onChange={(e) => change(updateBand(f, band, { slope: +e.target.value as typeof b.slope }))}
            >
              {slopes.map((v) => (
                <option key={v} value={v}>
                  {v} dB/oct
                </option>
              ))}
            </select>
          )}
        </>
      )}
      {isAdvanced(k) &&
        p &&
        Object.entries(registry[k]).map(([key, d], i) => {
          const name = graph ? d.ko : l(label(key), d.ko)
          if (graph && (k === 'graphic10' ? ten : centers)[i] >= hz / 2)
            return <small key={key}>{name} ≥ Nyquist</small>
          if (
            (key === 'q' && p.slope === 0) ||
            (p.sync && ['time', 'right'].includes(key)) ||
            (p.sync === 0 && key === 'rhythm')
          )
            return null
          return d.options ? (
            <label key={key}>
              {name}
              <select value={p[key]} onChange={(e) => update(key, +e.target.value)}>
                {d.options.map((x, i) => (
                  <option key={x} value={i}>
                    {x}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <Slider key={key} {...d} label={name} value={p[key]} set={(n, live) => update(key, n, live)} />
          )
        })}
      {p && 'sync' in p && (
        <small>
          L {(delayMs(p) / 1000).toFixed(3)} s · R {(delayMs(p, true) / 1000).toFixed(3)} s
        </small>
      )}
      {k === 'highPass' && (
        <div className={css.row}>
          {[60, 70, 80, 100, 120].map((n) => (
            <button key={n} onClick={() => update('frequency', n)}>
              {n}
            </button>
          ))}
        </div>
      )}
      {k === 'compressor' && (
        <Slider
          label={l(...ui55.fx.uiLookahead)}
          min={0}
          max={25}
          step={0.1}
          unit="ms"
          value={f.anticipationMs ?? 0}
          initial={0}
          set={(anticipationMs, live) => change({ ...f, anticipationMs }, live)}
        />
      )}
      {k === 'limiter' && (
        <>
          <button aria-pressed={!!f.truePeak} onClick={() => change({ ...f, truePeak: !f.truePeak })}>
            {f.truePeak ? l(...ui55.fx.uiTruePeak4FIR) : l(...ui55.fx.uiSamplePeak)}
          </button>
          <small>{l(...ui55.fx.uiCheckDBTPAfterEncoding)}</small>
          <div className={css.row}>
            {[-0.1, -0.5, -1, -1.5, -2, -3].map((v) => (
              <button key={v} onClick={() => update('ceiling', v)}>
                {v}
              </button>
            ))}
          </div>
        </>
      )}
      {k === 'deClick' && (
        <>
          <Slider
            label={l(...ui55.fx.uiRepairPadding)}
            min={0}
            max={48}
            step={1}
            unit="smp"
            value={f.padding ?? 0}
            initial={0}
            set={(padding, live) => change({ ...f, padding }, live)}
          />
          <small>{l(...ui55.fx.uiAmberMarksShowUpTo256)}</small>
        </>
      )}
      {k === 'deHum' && (
        <div className={css.row}>
          {[50, 60].map((n) => (
            <button key={n} onClick={() => update('frequency', n)}>
              {n} Hz
            </button>
          ))}
          {result && result.analysis.confidence < 0.6 && (
            <small>{l(...ui55.fx.uiLowConfidenceCheckByEar)}</small>
          )}
          {result && (
            <button onClick={() => update('frequency', result.analysis.hum)}>
              {l(...ui55.common.uiCandidate)} {result.analysis.hum} Hz ·{' '}
              {Math.round(result.analysis.confidence * 100)}%
            </button>
          )}
        </div>
      )}
      {k === 'reduce' && (
        <>
          <small>{l(...ui55.fx.uiUseOnlyNoiseSpeechInThe)}</small>
          <div className={css.row}>
            <button
              disabled={!source}
              onClick={() => source && change({ ...f, profile: capture(source.pcm, hz, fftSizes[p!.fft]) })}
            >
              {l(...ui55.fx.uiCaptureNoiseProfile)}
            </button>
            <button
              onClick={async () => {
                const r = await send({ op: 'noiseProfile' })
                if (r.error) fail()
                if (r.noiseProfile) change({ ...f, profile: r.noiseProfile })
              }}
            >
              {l(...ui55.fx.uiLoad)}
            </button>
            {f.profile && (
              <>
                <button
                  onClick={async () => {
                    if ((await send({ op: 'noiseProfile', value: f.profile })).error) fail()
                  }}
                >
                  {l(...ui55.common.uiSave)}
                </button>
                <button aria-label={uiText55('aRemove')} onClick={() => change({ ...f, profile: undefined })}>
                  ×
                </button>
                <small>
                  {f.profile.duration.toFixed(2)} s · {f.profile.hz} Hz · FFT {f.profile.size} ·{' '}
                  {Math.round(f.profile.confidence * 100)}%
                </small>
              </>
            )}
          </div>
        </>
      )}
      {k === 'convolution' && (
        <>
          <small>
            {f.ir?.name ?? l(...ui55.fx.uiGeneratedIR)} · {l(...ui55.fx.uiFirst2SMono)}
          </small>
          <select
            value=""
            onChange={async (e) => {
              const a = assets.find((a) => a.id === e.target.value)
              if (!a) return change({ ...f, ir: undefined })
              const q = await send({
                op: 'impulse',
                token: crypto.randomUUID(),
                id: a.id,
                stream: -1,
                hz: hz as 48000
              })
              if (!q.pcm) return fail()
              const x = q.pcm
              change({
                ...f,
                ir: {
                  name: a.name,
                  hz,
                  data: Array.from({ length: x.length / 2 }, (_, i) => (x[i * 2] + x[i * 2 + 1]) / 2)
                }
              })
            }}
          >
            <option value="" disabled>
              {l(...ui55.fx.uiIrFromLibrary)}
            </option>
            <option value="builtin">{l(...ui55.fx.uiGeneratedIR)}</option>
            {assets
              .filter((a) => a.type === 'audio')
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </>
      )}
      {['saturate', 'tube', 'tape', 'overdrive', 'distortion', 'hardClip', 'softClip'].includes(k) && (
        <button onClick={() => change({ ...f, quality: f.quality === 'high' ? 'standard' : 'high' })}>
          {l(...ui55.fx.uiOversampling)} {f.quality === 'high' ? 4 : 2}×
        </button>
      )}
      {source && isAdvanced(k) && (
        <div className={css.row}>
          <button
            aria-pressed={!!f.range}
            onClick={() =>
              change({
                ...f,
                range: f.range
                  ? undefined
                  : { start: source.at / hz, end: (source.at + source.pcm.length / 2) / hz }
              })
            }
          >
            {f.range
              ? f.range.start.toFixed(2) + ' – ' + f.range.end.toFixed(2) + ' s'
              : l(...ui55.fx.uiLimitToSelection)}
          </button>
        </div>
      )}
    </>
  )
}
