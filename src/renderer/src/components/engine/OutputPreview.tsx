import { ui55 } from '../../i18n/labels'
import { useEffect, useRef } from 'react'
import { Play, Pause, SkipBack, SkipForward } from 'lucide-react'
import { program } from '../../preview/transport'
import { timecode } from '../../features/time'
import type { FrameRate } from '../../../../shared/project'
import type { Options } from '../../../../shared/engine'
import { useLibrary } from '../../features/media'
import { Stage } from '../preview/Monitor'
import { useLabel } from './state'
export function OutputPreview({
  width,
  height,
  o,
  rate,
  start,
  end,
  mark
}: {
  width: number
  height: number
  o: Options
  rate: FrameRate
  start: number
  end: number
  mark: (a: number, b: number) => void
}) {
  const l = useLabel(),
    ref = useRef<HTMLDivElement>(null),
    target = useRef<HTMLCanvasElement>(null),
    frame = program.use((s) => s.frame),
    playing = program.use((s) => s.playing)
  useEffect(() => {
    useLibrary.setState({ source: false })
    return () => program.pause()
  }, [])
  useEffect(() => {
    const canvas = target.current!,
      ctx = canvas.getContext('2d')!
    const cap = Math.min(1, 1280 / Math.max(width, height, 1))
    canvas.width = Math.max(1, Math.round(width * cap))
    canvas.height = Math.max(1, Math.round(height * cap))
    let id = 0
    function draw() {
      const input = ref.current?.querySelector('canvas')
      if (input?.width && input.height) {
        const w = canvas.width,
          h = canvas.height,
          k = (o.fit === 'fill' ? Math.max : Math.min)(w / input.width, h / input.height),
          a = o.fit === 'stretch' ? w : input.width * k,
          b = o.fit === 'stretch' ? h : input.height * k
        ctx.fillStyle = 'black'
        ctx.fillRect(0, 0, w, h)
        ctx.drawImage(input, (w - a) / 2, (h - b) / 2, a, b)
      }
      id = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [width, height, o.fit])
  useEffect(() => {
    if (playing && frame >= end) {
      program.pause()
      program.seek(end - 1)
    }
  }, [playing, end, frame])
  return (
    <div className="outputMonitor" id="program-monitor">
      <div className="engLine">
        <strong>{l(...ui55.engine.uiOutputPreview)}</strong>
        <span>
          {width} × {height} · {o.fps} fps
        </span>
      </div>
      <div className="offMonitor" ref={ref}>
        <Stage p={program} />
      </div>
      <div className="outputScreen">
        <canvas ref={target} />
      </div>
      <input
        type="range"
        aria-label={l(...ui55.common.uiPreviewFrame)}
        value={frame}
        min={0}
        max={Math.max(0, program.get().count - 1)}
        onChange={(e) => program.seek(+e.target.value)}
      />
      <div className="engActions">
        <code>{timecode(frame, rate)}</code>
        <i />
        <button onClick={() => mark(frame, end)}>I</button>
        <button title={l(...ui55.engine.uiGoToIn)} onClick={() => program.seek(start)}>
          <SkipBack size={13} />
        </button>
        <button
          title={l(...ui55.common.uiPlayPause)}
          onClick={() => {
            if (!playing && (frame < start || frame >= end - 1)) program.seek(start)
            program.toggle()
          }}
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button title={l(...ui55.engine.uiGoToOut)} onClick={() => program.seek(end - 1)}>
          <SkipForward size={13} />
        </button>
        <button onClick={() => mark(start, frame + 1)}>O</button>
        <i />
        <code>{timecode(Math.max(0, end - start), rate)}</code>
      </div>
    </div>
  )
}
