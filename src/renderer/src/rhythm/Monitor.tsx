import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState } from 'react'
import { active, contentLength, sequenceSettings, type Project } from '../../../shared/project'
import { Transport } from '../preview/transport'
import { PreviewEngine } from '../preview/engine'
import { SequenceProvider } from '../preview/provider'
import { CanvasRenderer } from '../preview/render'
import { mapFrame } from './compile'
import type { Studio } from './session'

function Screen({ p, tr, offline }: { p: Project; tr: Transport; offline: string[] }) {
  const host = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const k = sequenceSettings(p)
    tr.configure(null, contentLength(active(p)), k.frameRate, k.width, k.height, false)
    const engine = new PreviewEngine(
      tr,
      new SequenceProvider(p, true),
      new CanvasRenderer(canvas.current!),
      host.current!,
      new Set(offline),
      k
    )
    return () => engine.dispose()
  }, [p, tr, offline])
  return (
    <div className="rd-screen">
      <canvas ref={canvas} />
      <div ref={host} hidden />
    </div>
  )
}
export function Monitor({ v }: { v: Studio }) {
  const uiText55 = useLocaleText()

  const { l, p, q, preview, offline, at, jump, d } = v
  const [a] = useState(() => new Transport('program')),
    [b] = useState(() => new Transport('program')),
    [mode, set] = useState(2),
    [loop, toggle] = useState(false)
  const booth = useRef<HTMLDivElement>(null),
    playing = b.use((s) => s.playing),
    count = contentLength(active(p)),
    rows = q?.decisions ?? []
  const after = mapFrame(at, rows)
  useEffect(() => {
    a.set({ muted: mode !== 0 })
    b.set({ muted: mode === 0 || mode === 5 })
    a.seek(at)
    b.seek(after)
  }, [a, b, at, after, mode, p, preview.project])
  useEffect(() => {
    const off = b.use.subscribe((n, last) => {
      if (n.frame === last.frame) return
      const time = mapFrame(n.frame, q?.decisions ?? [], true)
      if (n.playing) {
        if (loop && d && time > Math.max(d.at, d.to) + 30) {
          b.seek(mapFrame(Math.max(0, d.at - 30), q?.decisions ?? []), true)
          return
        }
        if (mode !== 1 && mode !== 4 && Math.abs(time - a.get().frame) > 2) a.seek(time, mode === 0)
      } else if (last.playing) {
        a.pause()
        jump(time)
      }
    })
    return off
  }, [a, b, q, mode, loop, d, jump])
  const frame = b.use((n) => n.frame),
    err = b.use((n) => n.error)
  return (
    <>
      <div className="rd-row">
        {[
          l(...ui55.common.uiOriginal),
          l(...ui55.rhythm.uiEdited),
          l(...ui55.rhythm.uiCompare),
          l(...ui55.common.uiSplit),
          l(...ui55.rhythm.uiAudio),
          l(...ui55.rhythm.uiVideo)
        ].map((n, i) => (
          <button key={n} aria-pressed={mode === i} onClick={() => set(i)}>
            {n}
          </button>
        ))}
        <button aria-label={uiText55('aFull')} onClick={() => void booth.current?.requestFullscreen()}>
          ⛶
        </button>
      </div>
      <div className={'rd-booth m' + mode} ref={booth}>
        <Screen p={p} tr={a} offline={offline} />
        <Screen p={preview.project} tr={b} offline={offline} />
        {mode === 4 && <span>{l(...ui55.rhythm.uiAudioOnly)}</span>}
      </div>
      <div className="rd-row">
        <button
          onClick={() => {
            if (playing) {
              a.pause()
              b.pause()
              jump(mapFrame(frame, rows, true))
            } else {
              if (!mode) a.play()
              b.play()
            }
          }}
          disabled={!count}
        >
          {playing ? 'Ⅱ' : '▶'}
        </button>
        <button
          aria-pressed={loop}
          disabled={!d}
          onClick={() => {
            toggle(!loop)
            if (d) jump(Math.max(0, d.at - 30))
          }}
        >
          {l(...ui55.common.uiLoop)}
        </button>
        <input
          aria-label={l(...ui55.common.uiFrame)}
          type="range"
          min={0}
          max={Math.max(0, count - 1)}
          value={playing ? mapFrame(frame, rows, true) : at}
          onChange={(e) => jump(+e.target.value)}
        />
        <code>
          {err
            ? l(...ui55.common.uiPreviewError)
            : (playing ? mapFrame(frame, rows, true) : at) + ' → ' + frame + ' f'}
        </code>
      </div>
    </>
  )
}
