import { ui55 } from '../i18n/labels'
import { useMemo, useRef, useState } from 'react'
import { active, sequenceSettings } from '../../../shared/project'
import { envelope } from '../../../shared/audio/dsp'
import { limits, type Dot } from '../../../shared/mixer/schema'
import { dot, putLane, simplify, valueOf } from '../../../shared/mixer/automation'
import { boardFor } from '../../../shared/mixer/board'
import { useProjectStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { program } from '../preview/transport'
import { useMixer } from './session'
import { patch } from './actions'
import css from './Mixer.module.css'
export function DockedLane({
  px,
  header,
  width,
  scroll,
  end
}: {
  px: number
  header: number
  width: number
  scroll: number
  end: number
}) {
  const { ids, path, armed, plan, preview } = useMixer()
  const p = useProjectStore((s) => s.project),
    seq = active(p),
    settings = sequenceSettings(p)
  const board = useMemo(() => boardFor(seq), [seq])
  const c = (preview ?? board).channels.find((x) => x.id === ids[0]) ?? board.channels[0]
  const l = useLabel(),
    frame = program.use((s) => s.frame)
  const lane = c.lanes.find((x) => x.path === path)
  const [low, high] = limits(path, c)
  const hz = lane?.hz ?? settings.sampleRate
  const per = (hz * settings.frameRate.den) / settings.frameRate.num
  const samples = (x: number) => Math.round(Math.min(end, Math.max(0, (scroll + x) / px)) * per)
  const xpos = (sample: number) => (sample * px) / per - scroll
  const ypos = (n: number) => 5 + (49 * (high - n)) / (high - low)
  const [ghost, draw] = useState<Dot[]>()
  const [pencil, enable] = useState(false)
  const ref = useRef<Dot[]>([])
  const points = lane?.points ?? []
  const all = ghost
    ? [...points.filter((x) => x.id !== ghost[0].id), ...ghost].sort((a, b) => a.sample - b.sample)
    : points
  const line = Array.from({ length: Math.ceil(width / 2) + 1 }, (_, i) => {
    const n = samples(i * 2)
    return i * 2 + ',' + ypos(all.length ? envelope(all, n) : valueOf(c, path))
  }).join(' ')
  const disabled = c.locked || !!plan || armed
  function read(e: React.PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect()
    const at = samples(((e.clientX - box.left) * width) / box.width)
    const value = high - ((((e.clientY - box.top) * 60) / box.height - 5) * (high - low)) / 49
    const d = dot(at, Math.max(low, Math.min(high, Math.round(value * 100) / 100)))
    if (pencil) ref.current.push(d)
    else ref.current = [{ ...(ref.current[0] ?? d), sample: at, valueDb: d.valueDb }]
    draw([...ref.current])
  }
  return (
    <div className={css.docked} data-mix-lane={path}>
      <div style={{ width: header }}>
        <b>
          {c.name} · {path.split('/')[0]}
        </b>
        <button aria-pressed={pencil} onClick={() => enable(!pencil)}>
          {l(...ui55.mixer.uiDrawAutomation)}
        </button>
      </div>
      <svg
        width={width}
        height="60"
        viewBox={'0 0 ' + width + ' 60'}
        preserveAspectRatio="none"
        onPointerDown={(e) => {
          if (disabled) return
          const target = points.find((p) => p.id === (e.target as SVGElement).dataset.dot)
          e.currentTarget.setPointerCapture(e.pointerId)
          ref.current = target && !pencil ? [target] : []
          if (!target || pencil) read(e)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) read(e)
        }}
        onPointerCancel={() => draw(undefined)}
        onPointerUp={() => {
          if (ghost && !disabled) patch(c, putLane(c, path, hz, pencil ? simplify(all) : all))
          draw(undefined)
        }}
        onDoubleClick={(e) => {
          const id = (e.target as SVGElement).dataset.dot
          if (id && !disabled)
            patch(
              c,
              putLane(
                c,
                path,
                hz,
                points.filter((p) => p.id !== id)
              )
            )
        }}
      >
        <polyline points={line} stroke="#22c55e" strokeWidth="2" fill="none" />
        {all
          .filter((x) => xpos(x.sample) >= -6 && xpos(x.sample) <= width + 6)
          .slice(0, 4000)
          .map((x) => (
            <circle
              key={x.id}
              data-dot={x.id}
              r="4"
              cx={xpos(x.sample)}
              cy={ypos(x.valueDb)}
              fill="#8be9b0"
            />
          ))}
        <path d={'M' + (frame * px - scroll) + ' 0v60'} stroke="#4285ff" strokeWidth="2" />
      </svg>
    </div>
  )
}
