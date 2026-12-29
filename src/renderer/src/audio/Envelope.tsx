import { ui55 } from '../i18n/labels'
import { useLabel } from '../components/engine/state'
import { interpolations, type Point } from '../../../shared/audio/model'
import { bounds } from '../../../shared/audio/clock'
import { cursor, desk, useDesk, useFocus, update, sequence, attempt } from './state'
import { addPoint, points } from './Detail'
import { Num, Pick, Row, Toggle } from './controls'
export function Envelope() {
  const { clip: c, k, track: t, seq } = useFocus(),
    { pointIds, points: clipboard } = useDesk(),
    l = useLabel()
  if (!c || !t) return <p>{l(...ui55.audio.uiSelectAudio)}</p>
  const list = points(c, k.sampleRate),
    chosen = list.filter((v) => pointIds.includes(v.id)),
    pt = chosen[0],
    b = bounds(c, k)
  const put = (arr: Point[]) =>
    update(c, (v) => {
      v.audio.edit!.points = arr.sort((a, b) => a.sample - b.sample)
    })
  const patch = (p: Partial<Point>) => put(list.map((v) => (pointIds.includes(v.id) ? { ...v, ...p } : v)))
  const at = cursor(c)
  return (
    <>
      <h4>{l(...ui55.audio.uiVolumeEnvelope)}</h4>
      <p>{l(...ui55.audio.uiAltClickTheWaveformToAdd)}</p>
      <Toggle
        label={l(...ui55.audio.uiBypassEnvelope)}
        value={!!c.audio.edit?.bypass}
        on={(bypass) =>
          update(c, (v) => {
            v.audio.edit!.bypass = bypass
          })
        }
      />
      <Row>
        <button data-add-point onClick={() => addPoint(c, at)}>
          {l(...ui55.common.uiAddPoint)}
        </button>
        <button disabled={!pt} onClick={() => put(list.filter((v) => !pointIds.includes(v.id)))}>
          {l(...ui55.common.uiDelete)}
        </button>
        <button onClick={() => desk({ points: chosen.length ? chosen : list })}>
          {l(...ui55.common.uiCopy)}
        </button>
        <button
          disabled={!clipboard.length}
          onClick={() => {
            const merged = new Map(list.map((p) => [p.sample, p]))
            for (const q of clipboard) {
              const sample = q.sample - clipboard[0].sample + at
              if (sample < b.length) merged.set(sample, { ...q, id: crypto.randomUUID(), sample })
            }
            put([...merged.values()])
          }}
        >
          {l(...ui55.common.uiPaste)}
        </button>
        <button onClick={() => put([])}>{l(...ui55.common.uiReset)}</button>
      </Row>
      {pt && (
        <>
          {chosen.length === 1 && (
            <Num
              label={l(...ui55.common.uiSample)}
              value={pt.sample}
              min={0}
              max={b.length - 1}
              on={(sample) => patch({ sample: Math.round(sample) })}
            />
          )}
          <Num
            label={l(...ui55.audio.uiPointDB)}
            value={pt.valueDb}
            min={-60}
            max={24}
            on={(valueDb) => patch({ valueDb })}
          />
          <Pick
            label={l(...ui55.common.uiInterpolation)}
            value={pt.mode}
            list={interpolations}
            names={l(...ui55.audio.uiLinearHoldSmoothEaseInEase).split(',')}
            on={(mode) => patch({ mode })}
          />
          {(['handleIn', 'handleOut'] as const).map((x, i) => (
            <Num
              label={i ? l(...ui55.audio.uiHandleOut) : l(...ui55.audio.uiHandleIn)}
              key={x}
              value={pt[x] ?? (i ? 0.25 : 0.75)}
              min={0}
              max={1}
              step={0.05}
              on={(v) => patch({ [x]: v })}
            />
          ))}
        </>
      )}
      <h4>
        {l(...ui55.audio.uiTrackAutomation)} · {t.automation?.length ?? 0}
      </h4>
      <Row>
        {[0, -6, -12].map((valueDb) => (
          <button
            key={valueDb}
            disabled={t.locked}
            onClick={() =>
              attempt(() => {
                const sample = b.start + at
                const automation: Point[] = [
                  ...(t.automation ?? [])
                    .map((v) => ({
                      ...v,
                      sample: Math.round((v.sample * k.sampleRate) / (t.automationHz ?? k.sampleRate))
                    }))
                    .filter((q) => q.sample !== sample),
                  { id: crypto.randomUUID(), sample, valueDb, mode: 'linear' }
                ]
                sequence({
                  ...seq,
                  tracks: seq.tracks.map((v) =>
                    v !== t
                      ? v
                      : {
                          ...t,
                          automationHz: k.sampleRate,
                          automation: automation.sort((a, b) => a.sample - b.sample)
                        }
                  )
                })
              })
            }
          >
            {valueDb} dB
          </button>
        ))}
        <button
          disabled={t.locked}
          onClick={() =>
            sequence({ ...seq, tracks: seq.tracks.map((v) => (v !== t ? v : { ...t, automation: [] })) })
          }
        >
          {l(...ui55.common.uiReset)}
        </button>
      </Row>
      <h4>
        {l(...ui55.audio.uiClipPoints)} · {list.length}
      </h4>
      {list.map((v) => (
        <button
          key={v.id}
          aria-pressed={pointIds.includes(v.id)}
          onClick={(e) =>
            desk({ pointIds: e.ctrlKey ? [...pointIds, v.id] : [v.id], range: [v.sample, v.sample] })
          }
        >
          {v.sample}　{v.valueDb} dB
        </button>
      ))}
    </>
  )
}
