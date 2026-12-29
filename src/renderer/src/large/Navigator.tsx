import { useMemo, type RefObject } from 'react'
import { usePlaybackStore, useTimelineStore, seek } from '../stores/editor'
import { usePreferencesStore } from '../stores/preferences'
import { type Sequence } from '../../../shared/project'
import { ko } from '../components/engine/state'
import { directory } from '../timeline/viewport'
import './studio.css'
export function Navigator({
  s,
  end,
  scroll,
  px,
  width,
  x
}: {
  s: Sequence
  end: number
  scroll: RefObject<HTMLDivElement | null>
  px: number
  width: number
  x: number
}) {
  const frame = usePlaybackStore((a) => a.frame)
  const path = useMemo(() => {
    const delta = new Int32Array(257)
    for (const c of directory(s).items) {
      const a = Math.floor((c.startFrame * 256) / end)
      delta[a]++
      delta[Math.min(256, Math.max(a + 1, Math.ceil(((c.startFrame + c.durationFrames) * 256) / end)))]--
    }
    for (let i = 1; i < 256; i++) delta[i] += delta[i - 1]
    const max = Math.max(1, ...delta)
    return Array.from(delta.subarray(0, 256), (v, i) => 'M' + i + ' 19v-' + Math.round((v * 16) / max)).join(
      ''
    )
  }, [s, end])
  const label = ko() ? '타임라인 개요' : 'Timeline Navigator'
  const go = (clientX: number, el: HTMLElement) => {
    const r = el.getBoundingClientRect(),
      n = Math.max(0, Math.min(end - 1, Math.round(((clientX - r.left) / r.width) * end)))
    if (scroll.current) scroll.current.scrollLeft = n * px - width / 2
    seek(n)
  }
  return (
    <div className="overview53">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={end - 1}
        aria-valuenow={frame}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          go(e.clientX, e.currentTarget)
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) go(e.clientX, e.currentTarget)
        }}
        onKeyDown={(e) => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
            e.preventDefault()
            e.stopPropagation()
            seek(e.key === 'Home' ? 0 : e.key === 'End' ? end - 1 : frame + (e.key === 'ArrowLeft' ? -1 : 1))
          }
        }}
      >
        <svg viewBox="0 0 256 20" preserveAspectRatio="none">
          <path d={path} stroke="#557cba" strokeWidth=".85" />
        </svg>
        <b
          style={{ left: (100 * x) / px / end + '%', width: Math.min(100, (width / px / end) * 100) + '%' }}
        />
        {s.chapters?.slice(0, 256).map((c) => (
          <i
            key={c.id}
            title={c.name}
            style={{ left: (100 * c.frame) / end + '%', background: c.color ?? '#ffcf85' }}
          />
        ))}
        <i style={{ left: (100 * frame) / end + '%', background: '#ff586a', width: 2 }} />
      </div>
      <button
        title={ko() ? '전체 보기' : 'Zoom to fit'}
        onClick={() => useTimelineStore.setState({ zoom: 100 })}
      >
        ↔
      </button>
      <button
        title={ko() ? '개요 닫기' : 'Hide navigator'}
        onClick={() => usePreferencesStore.setState({ overview53: false })}
      >
        ×
      </button>
    </div>
  )
}
