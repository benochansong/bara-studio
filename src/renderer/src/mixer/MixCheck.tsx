import { ui55 } from '../i18n/labels'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { active, sequenceSettings } from '../../../shared/project'
import { boardFor } from '../../../shared/mixer/board'
import { frameToSample, bounds } from '../../../shared/audio/clock'
import { gainToDb } from '../../../shared/audio/dsp'
import type { RenderInput } from '../../../shared/render'
import type { Loudness } from '../../../shared/audio/ipc'
import { send } from '../audio/playback'
import { useLabel, useEngine } from '../components/engine/state'
import { patch } from './actions'
import { program } from '../preview/transport'
import { useWorkspaceStore } from '../stores/editor'

export type PeakStatus = 'idle' | 'running' | 'warning' | 'ready'
export function MixCheck({
  items,
  request,
  report
}: {
  items: RenderInput[]
  request: string
  report: (p: PeakStatus) => void
}) {
  const [results, show] = useState<Loudness[]>([])
  const [busy, work] = useState(false),
    [failed, fail] = useState(false)
  const token = useRef('')
  const l = useLabel()
  const cancel = () => {
    if (token.current) void send({ op: 'cancel', token: token.current })
    token.current = ''
  }
  const startCheck = useEffectEvent(() => void analyze(true))
  const consumed = () => useEngine.setState({ validation: '' })
  useEffect(() => {
    report('idle')
    show([])
    fail(false)
    work(false)
    return cancel
  }, [items, report])
  useEffect(() => {
    if (!request) return
    const timer = setTimeout(() => startCheck(), 600)
    return () => clearTimeout(timer)
  }, [items, request])
  async function analyze(auto = false) {
    if (auto && token.current) return
    if (busy && !auto) {
      cancel()
      report('warning')
      consumed()
      work(false)
      return
    }
    const id = crypto.randomUUID()
    token.current = id
    report('running')
    work(true)
    fail(false)
    show([])
    const list: Loudness[] = []
    for (const item of items) {
      const {
        project,
        range,
        output,
        ignoreSolo,
        includeMuted,
        mixerTap,
        raw,
        clipGain,
        trackGain,
        preFader,
        clipEffects,
        trackAutomation
      } = item
      const s = active(project)
      const settings = sequenceSettings(project)
      const start = frameToSample(range.start, settings.frameRate, output.sample)
      const count = frameToSample(range.end - range.start, settings.frameRate, output.sample)
      const sources = s.tracks
        .filter((t) => t.kind === 'audio' && (!item.tracks.length || item.tracks.includes(t.id)))
        .flatMap(({ clips, ...t }) =>
          clips
            .filter((c) => {
              if (c.type !== 'audio' || (item.clips.length && !item.clips.includes(c.id))) return false
              const b = bounds(c, settings, output.sample)
              return b.start < start + count && b.end > start - 8 * output.sample
            })
            .map((clip) => ({ clip, track: { ...t, kind: 'audio' as const } }))
        )
      const r = await send({
        op: 'loudness',
        board: boardFor(s),
        items: sources,
        token: id,
        settings,
        hz: output.sample,
        start,
        count,
        options: {
          ignoreSolo,
          includeMuted,
          mixerTap,
          raw,
          clipGain,
          trackGain,
          preFader,
          clipEffects,
          trackAutomation
        }
      })
      if (id !== token.current) return
      if (!r.loud) {
        fail(true)
        break
      }
      list.push(r.loud)
      show([...list])
    }
    token.current = ''
    report(
      list.length !== items.length ||
        list.some(
          (x) =>
            !x.peak ||
            x.peak >= 1 ||
            (x.truePeak ?? -120) > 0 ||
            x.integrated == null ||
            x.integrated < -28 ||
            x.integrated > -9
        )
        ? 'warning'
        : 'ready'
    )
    consumed()
    work(false)
  }
  const main = boardFor(active(items[0].project)).channels.find((x) => x.type === 'master')!
  return (
    <>
      <button onClick={() => void analyze()}>
        {busy
          ? l(...ui55.mixer.uiCancelCheck) + ' ' + results.length + '/' + items.length
          : l(...ui55.mixer.uiCheckMixPeaks)}
      </button>
      <small>{l(...ui55.mixer.uiStereoPCMBeforeEncodingOrDownmix)}</small>
      {failed && <small role="alert">{l(...ui55.mixer.uiCheckMediaAndRouting)}</small>}
      {results.slice(0, items.length).map((v, i) => {
        const overload = (v.peak ?? 0) >= 1 || (v.truePeak ?? -120) > 0
        return (
          <div key={i}>
            <small>
              {items[i]?.output.name} · {overload ? '⚠ ' : ''}
              {!v.peak
                ? l(...ui55.mixer.uiSilent)
                : gainToDb(v.peak).toFixed(2) +
                  ' dBFS · ' +
                  (v.truePeak ?? '—') +
                  ' dBTP · ' +
                  (v.integrated ?? '—') +
                  ' LUFS'}
            </small>
            {v.integrated != null && v.peak && v.integrated < -28 ? (
              <small>⚠ {l(...ui55.mixer.uiLowProgramLoudness)}</small>
            ) : null}
            {v.integrated != null && v.integrated > -9 && (
              <small>⚠ {l(...ui55.mixer.uiHighProgramLoudness)}</small>
            )}
            {v.clipTimes?.slice(0, 8).map((at) => (
              <button
                key={at}
                onClick={() => {
                  const r = sequenceSettings(items[i].project).frameRate
                  program.seek(items[i].range.start + Math.floor((at * r.num) / r.den))
                  useWorkspaceStore.setState({ space: 'edit' })
                }}
              >
                {l(...ui55.mixer.uiClipping)} +{at.toFixed(2)} s
              </button>
            ))}
            {overload &&
              items.length === 1 &&
              !items[0].mixerTap &&
              !items[0].raw &&
              !main.locked &&
              !main.lanes.some((x) => x.path === 'fader') && (
                <button
                  onClick={() =>
                    patch(main, {
                      faderDb: Math.max(
                        -120,
                        main.faderDb - 1 - Math.max(gainToDb(v.peak ?? 0), v.truePeak ?? 0)
                      )
                    })
                  }
                >
                  {l(...ui55.mixer.uiLowerMasterFor1DBHeadroom)}
                </button>
              )}
          </div>
        )
      })}
    </>
  )
}
