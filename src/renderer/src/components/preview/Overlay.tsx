import { sequenceSettings } from '../../../../shared/project'
import { useEffect, useState } from 'react'
import { useT, type Key } from '../../i18n'
import { useProjectStore } from '../../stores/editor'
import { fps, clamp } from '../../features/time'
import { engines, safeArea, useGuides } from '../../preview/view'
import { frameCache } from '../../preview/render'
import { Readout, type Props } from './Controls'
import s from './Monitor.module.css'
export function Guides({ p }: Props) {
  const g = useGuides()
  return (
    <div className={s.guides} style={{ color: g.guideColor, border: g.frameBorder ? '1px solid' : '' }}>
      {g.actionSafe && <i style={safeArea(g.action, g.right, g.bottom)} />}
      {g.titleSafe && <i style={{ ...safeArea(g.title, g.right, g.bottom), borderStyle: 'dashed' }} />}
      {g.cross && <b />}
      {[g.thirds ? 3 : 0, g.gridLines ? 10 : 0].map(
        (n, i) => n > 0 && <div key={i} style={{ backgroundSize: 100 / n + '% ' + 100 / n + '%' }} />
      )}
      {g.tcOverlay && <Readout p={p} />}
    </div>
  )
}
export function Stats({ p }: Props) {
  const t = useT(),
    project = useProjectStore((a) => sequenceSettings(a.project).frameRate)
  const [, update] = useState(0)
  useEffect(() => {
    const timer = window.setInterval(() => update((v) => v + 1), 350)
    return () => clearInterval(timer)
  }, [])
  const engine = engines.get(p.id),
    stats = engine?.stats,
    a = p.get(),
    m = a.asset?.metadata
  const fmt = (n?: number | null) => (n == null ? 'N/A' : +n.toFixed(3))
  const lines: [Key, string | number][] = [
    ['projectFps', fmt(fps(project))],
    ['sourceFps', fmt(m?.frameRate)],
    ['presented', fmt(stats?.presented)],
    ['currentPreview', engine ? engine.canvas.width + ' × ' + engine.canvas.height : 'N/A'],
    ['decoded', m?.width ? m.width + ' × ' + m.height : 'N/A'],
    ['dropped', fmt(stats?.dropped) + ' / ' + fmt(stats?.total)],
    ['frameCache', (frameCache.used / 1024 ** 2).toFixed(1) + ' MiB'],
    ['cacheHits', frameCache.hits],
    ['audioSync', stats?.sync == null ? 'N/A' : fmt(stats.sync) + ' ms'],
    ['decoder', a.asset ? 'Chromium · ' + (m?.codec ?? m?.format ?? 'N/A') : 'N/A'],
    ['stateLabel', t(a.phase === 'loading' ? 'loadingFrame' : a.phase)]
  ]
  return (
    <div className={s.stats} data-testid="stats">
      {lines.map(([key, value]) => (
        <div key={key} data-metric={key}>
          {t(key)}
          <b>{value}</b>
        </div>
      ))}
      <Readout p={p} />
    </div>
  )
}
export function Meter({ p }: Props) {
  const [db, show] = useState<number[]>([]),
    t = useT()
  const playing = p.use((a) => a.playing)
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => show(engines.get(p.id)?.levels() ?? []), 75)
    return () => clearInterval(timer)
  }, [p, playing])
  return (
    <div className={s.meter} aria-label={t('audioPeak')}>
      {['L', 'R'].map((k, i) => {
        const level = playing ? db[i] : undefined
        return (
          <div key={k}>
            {k}
            <span>
              <b style={{ left: (clamp((level ?? -60) + 60, 0, 60) * 100) / 60 + '%' }} />
            </span>
            <i data-clipping={level !== undefined && level >= 0}>
              {level === undefined ? '—' : Number.isFinite(level) ? level.toFixed(1) : '−∞'} dB
            </i>
          </div>
        )
      })}
    </div>
  )
}
