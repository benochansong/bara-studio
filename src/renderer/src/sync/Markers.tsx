import { ui55 } from '../i18n/labels'
import { useEffect, useRef } from 'react'
import type { Issue } from '../../../shared/sync/model'
import type { analyze } from '../../../shared/sync/engine'
import { program } from '../preview/transport'
import { useLabel } from '../components/engine/state'
import type { Project } from '../../../shared/project'
import { active, sequenceSettings } from '../../../shared/project'
import { fps } from '../../../shared/subtitles/timing'
import { current } from '../../../shared/tts/model'
export type Analysis = ReturnType<typeof analyze>
export function Markers({ data, p, issues }: { data: Analysis; p: Project; issues: Issue[] }) {
  const el = useRef<HTMLCanvasElement>(null),
    l = useLabel(),
    n = program.use((s) => s.frame)
  useEffect(() => {
    const canvas = el.current!,
      g = canvas.getContext('2d')!,
      clock = sequenceSettings(p),
      factor = fps(clock.frameRate) / clock.sampleRate,
      px = canvas.width / data.total
    const segments = new Map(active(p).narration?.segments.map((a) => [a.id, a]))
    g.clearRect(0, 0, canvas.width, 64)
    for (const [i, b] of data.blocks.entries()) {
      g.fillStyle = i % 2 ? '#346ebd' : '#254977'
      g.fillRect(b.scene.start * px, 0, (b.scene.end - b.scene.start) * px - 1, 13)
      for (const a of b.lines) {
        const seg = segments.get(a.id),
          peaks = seg && current(seg)?.quality.peaks
        if (peaks) {
          const w = ((a.end - a.start) * factor * px) / peaks.length
          g.fillStyle = '#467e79'
          peaks.forEach((v, j) =>
            g.fillRect(a.start * factor * px + w * j, 33 - v * 19, Math.max(1, w), 2 + v * 38)
          )
        }
        g.fillStyle = '#9fcddc'
        for (const w of a.words) g.fillRect(w.start * factor * px, 45, 1, 7)
      }
    }
    g.fillStyle = '#42b883'
    for (const b of data.beats) g.fillRect(px * b.at, 54, b.strong ? 3 : 1, 8)
    for (const x of issues.filter((x) => x.level !== 'info')) {
      g.fillStyle = x.level === 'critical' ? '#e05252' : '#f5b942'
      g.fillRect(x.at * px, 0, 4, 22)
    }
  }, [data, p, issues])
  return (
    <div className="sy-marks" title={l(...ui55.sync.uiScenesTTSWaveformWordsBeats)}>
      <canvas
        width={2500}
        height={64}
        ref={el}
        onClick={(e) =>
          program.seek(Math.floor((data.total * e.nativeEvent.offsetX) / e.currentTarget.clientWidth))
        }
      />
      <i style={{ left: (n / data.total) * 100 + '%' }} />
    </div>
  )
}
