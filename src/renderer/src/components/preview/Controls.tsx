import { useState } from 'react'
import {
  SkipBack,
  StepBack,
  Play,
  Pause,
  Square,
  StepForward,
  SkipForward,
  Repeat,
  VolumeX,
  Volume2,
  Maximize,
  Minimize,
  Camera,
  Ellipsis,
  Brackets,
  RotateCcw
} from 'lucide-react'
import { useT } from '../../i18n'
import { clamp, timecode, timecodeToFrames } from '../../features/time'
import { commands } from '../../features/commands'
import { usePreferencesStore } from '../../stores/preferences'
import { openDialog, useWorkspaceStore } from '../../stores/editor'
import { speeds, type Transport } from '../../preview/transport'
import { Send as SendCanvas } from 'lucide-react'
import { openLinked } from '../../exchange/controller'
import { canSave } from '../../preview/view'
import { Button, Range } from '../common/UI'
import s from './Monitor.module.css'
export type Props = { p: Transport }
export function Readout({ p }: Props) {
  const frame = p.use((a) => a.frame),
    rate = p.use((a) => a.rate),
    drop = usePreferencesStore((a) => a.drop)
  return <time>{timecode(frame, rate, drop)}</time>
}
export function TimeInput({ p }: Props) {
  const [draft, change] = useState<string | null>(null),
    [error, fail] = useState(false),
    t = useT()
  const rate = p.use((a) => a.rate),
    drop = usePreferencesStore((a) => a.drop),
    count = p.use((a) => a.count)
  function cancel() {
    change(null)
    fail(false)
  }
  return (
    <div className={s.tc}>
      {draft === null ? (
        <button
          aria-label={t('now')}
          data-tip={t('now') + ' / ' + timecode(count, rate, drop)}
          onClick={() => {
            p.pause()
            change(timecode(p.get().frame, rate, drop))
          }}
        >
          <Readout p={p} />
        </button>
      ) : (
        <input
          autoFocus
          aria-label={t('now')}
          value={draft}
          aria-invalid={error}
          onFocus={(e) => e.target.select()}
          onBlur={cancel}
          onChange={(e) => {
            fail(false)
            change(e.target.value)
          }}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Escape') cancel()
            if (e.key === 'Enter') {
              const n = timecodeToFrames(draft, rate, drop)
              if (n === null) {
                fail(true)
                return
              }
              p.seek(n)
              cancel()
            }
          }}
        />
      )}
      {error && <em>{t('invalidTC')}</em>}
    </div>
  )
}
export function Scrubber({ p }: Props) {
  const [hover, show] = useState<number | null>(null),
    t = useT()
  const frame = p.use((a) => a.frame),
    count = p.use((a) => a.count),
    rate = p.use((a) => a.rate),
    start = p.use((a) => a.inFrame),
    end = p.use((a) => a.outFrame),
    drop = usePreferencesStore((a) => a.drop),
    loop = p.use((a) => (a.work?.repeat ? 'range' : a.loop))
  const pct = (n: number) => (100 * n) / Math.max(count - 1, 1) + '%'
  const tc = (n: number) => timecode(n, rate, drop)
  if (!count) return null
  return (
    <>
      {(start !== null || end !== null) && (
        <div className={s.marks}>
          <button onClick={() => p.seek(start ?? 0)}>I {tc(start ?? 0)}</button>
          <button onClick={() => p.seek((end ?? count) - 1)}>O {tc((end ?? count) - 1)}</button>
          <span>
            {tc((end ?? count) - (start ?? 0))} · {(end ?? count) - (start ?? 0)} {t('framesUnit')}
          </span>
          <Button label="clearIO" onClick={() => p.mark('clear')}>
            <RotateCcw size={12} />
          </Button>
        </div>
      )}
      <div
        className={s.seek}
        role="slider"
        aria-label={t('playhead')}
        aria-valuemin={0}
        aria-valuemax={count - 1}
        aria-valuenow={frame}
        tabIndex={0}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          const r = e.currentTarget.getBoundingClientRect()
          p.seek(((e.clientX - r.left) / r.width) * (count - 1))
        }}
        onPointerMove={(e) => {
          const el = e.currentTarget,
            r = el.getBoundingClientRect(),
            n = Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * (count - 1))
          show(n)
          if (el.hasPointerCapture(e.pointerId)) p.seek(n)
        }}
        onPointerLeave={() => show(null)}
      >
        <i style={{ width: pct(frame) }} />
        {(start !== null || end !== null) && (
          <b
            data-loop={loop === 'range'}
            style={{ left: pct(start ?? 0), right: 100 - ((end ?? count) * 100) / count + '%' }}
          />
        )}
        <strong style={{ left: pct(frame) }} />
        {hover !== null && (
          <em style={{ left: 'clamp(44px,' + pct(hover) + ',100% - 44px)' }}>{tc(hover)}</em>
        )}
      </div>
    </>
  )
}
export function Controls({ p }: Props) {
  const t = useT(),
    playing = p.use((a) => a.playing),
    muted = p.use((a) => a.muted),
    volume = p.use((a) => a.volume),
    loop = p.use((a) => a.loop),
    speed = p.use((a) => a.speed),
    save = p.use(canSave),
    hasAudio = p.use((a) => a.hasAudio),
    full = useWorkspaceStore((a) => a.fullscreenPreview)
  const playable = p.use((a) => !!a.count && !a.error && (p.id === 'program' || a.asset?.type !== 'image'))
  return (
    <div className={s.controls}>
      <TimeInput p={p} />
      <div className={s.transport}>
        <Button label="start" className={s.edge} disabled={!playable} onClick={() => p.seek(0)}>
          <SkipBack />
        </Button>
        <Button label="previous" disabled={!playable} onClick={() => p.step(-1)}>
          <StepBack />
        </Button>
        <Button
          label={playing ? 'pause' : 'play'}
          disabled={!playable}
          className={s.play}
          data-tip={t(playing ? 'pause' : 'play') + ' · Space'}
          onClick={() => p.toggle()}
        >
          {playing ? <Pause /> : <Play />}
        </Button>
        <Button label="stop" disabled={!playable} onClick={() => p.stop()}>
          <Square size={12} />
        </Button>
        <Button label="next" disabled={!playable} onClick={() => p.step(1)}>
          <StepForward />
        </Button>
        <Button label="end" className={s.edge} disabled={!playable} onClick={() => p.seek(Infinity)}>
          <SkipForward />
        </Button>
      </div>
      <Button
        label="loop"
        className={s.repeat}
        disabled={!playable}
        active={loop !== 'off'}
        data-tip={t('loop') + ' · ' + t(loop) + ' · Ctrl+L'}
        onClick={() => p.loop()}
      >
        <Repeat />
      </Button>
      <div className={s.io}>
        <Button label="markIn" disabled={!playable} onClick={() => p.mark('in')}>
          <b>[</b>
        </Button>
        <Button label="markOut" disabled={!playable} onClick={() => p.mark('out')}>
          <b>]</b>
        </Button>
        <Button label="clearIO" disabled={!playable} onClick={() => p.mark('clear')}>
          <Brackets />
        </Button>
      </div>
      <select
        className={s.speed}
        aria-label={t('speed')}
        data-tip={t('speed')}
        value={speed}
        disabled={!playable}
        onChange={(e) => {
          p.set({ speed: +e.target.value })
          e.currentTarget.blur()
        }}
      >
        {speeds.map((n) => (
          <option key={n} value={n}>
            {n}×
          </option>
        ))}
      </select>
      <div className={s.volume}>
        <Button label={muted ? 'unmute' : 'mute'} disabled={hasAudio === false} onClick={() => p.mute()}>
          {muted || !volume ? <VolumeX /> : <Volume2 />}
        </Button>
        <Range label="volume" min={0} max={100} value={muted ? 0 : volume} onChange={(v) => p.volume(v)} />
      </div>
      <Button label="snapshot" className={s.snapshot} disabled={!save} onClick={commands.snapshot}>
        <Camera />
      </Button>
      <Button label="bxFrame" disabled={!save} onClick={() => openLinked('frame', undefined, p.id)}>
        <SendCanvas size={14} />
      </Button>
      <Button label="monitorSettings" onClick={() => openDialog('monitorSettings')}>
        <Ellipsis />
      </Button>
      <Button label="fullscreenPreview" onClick={commands.fullscreenPreview}>
        {full ? <Minimize /> : <Maximize />}
      </Button>
    </div>
  )
}
