import { ui55 } from '../i18n/labels'
import { useState, useEffect } from 'react'
import type { PerformanceSample } from '../../../shared/performance/profile'
import { usePreferencesStore } from '../stores/preferences'
import { useNative, useLabel } from '../components/engine/state'
import { engines } from '../preview/view'
import { program } from '../preview/transport'
import { session } from '../color/runtime'
import { frameCache } from '../preview/render'
import './hardware.css'
export function Meter() {
  const mode = usePreferencesStore((s) => s.perfMonitor)
  return mode === 'hidden' ? null : <Live mode={mode} />
}
function Live({ mode }: { mode: string }) {
  const period = usePreferencesStore((s) => s.samplePeriod)
  const l = useLabel()
  const { jobs } = useNative()
  const [values, set] = useState<PerformanceSample[]>([])
  useEffect(() => {
    let disposed = false,
      t: ReturnType<typeof setTimeout>
    async function refresh() {
      const s = await window.studio
        ?.engine({ op: mode === 'advanced' ? 'monitorGpu' : 'monitor' })
        .catch(() => undefined)
      if (disposed) return
      if (s?.sample) set((v) => [...v.slice(-39), s.sample!])
      t = setTimeout(() => void refresh(), period)
    }
    void refresh()
    return () => {
      disposed = true
      clearTimeout(t)
    }
  }, [period, mode])
  const s = values.at(-1)
  if (!s) return null
  const v = engines.get('program'),
    r = program.get().rate
  const live = jobs.filter((j) => j.status === 'running' || j.status === 'validating')
  const j = live.find((x) => x.kind === 'render')
  return (
    <aside data-testid="perf-live" className="perf-live">
      <div>
        {program.get().playing ? (v?.presentation.fps.toFixed(1) ?? '–') : '–'} / {(r.num / r.den).toFixed(1)}{' '}
        fps · {s.appMiB} MiB
      </div>
      {mode !== 'minimal' && (
        <>
          <div>
            CPU {s.cpu ?? '–'}% · {v?.presentation.drawMs.toFixed(1)} ms · {l(...ui55.performance.uiJobs)}{' '}
            {live.length} {j?.speed ? j.speed + '×' : ''}
          </div>
          <svg
            viewBox="0 0 160 25"
            width="160"
            height="25"
            aria-label={l(...ui55.performance.uiCpuAndUsedRAM)}
          >
            <polyline
              stroke="#75adff"
              fill="none"
              points={values.map((x, i) => i * 4 + ',' + (25 - (x.cpu ?? 0) / 4)).join(' ')}
            />
            <polyline
              stroke="#67e2c3"
              fill="none"
              points={values.map((x, i) => i * 4 + ',' + (25 * x.freeMiB) / x.profile.totalMiB).join(' ')}
            />
          </svg>
        </>
      )}
      {mode === 'advanced' && (
        <>
          <div>
            {l(...ui55.performance.uiFrameGaps)} {v?.presentation.gaps} ·{' '}
            {l(...ui55.performance.uiDecodeDrops)} {v?.stats.dropped ?? '–'}
          </div>
          <div>
            {l(...ui55.performance.uiCacheHits)} {frameCache.hits + session.hits} · {session.engine} ·{' '}
            {session.layerStatus}
          </div>
          <div>
            {l(...ui55.performance.uiGlEstimate)}{' '}
            {((session.textureBytes + session.layerBytes) / 1048576).toFixed(1)} MiB
          </div>
          {s.counters ? (
            <>
              <div>
                {l(...ui55.performance.uiSystemPeakEngine)} · {s.gpu ?? '–'}% ·{' '}
                {Math.round((s.time - s.counters.sampledAt) / 1000)}s
              </div>
              <div>
                VEnc {s.counters.videoEncode ?? '–'}% · VDec {s.counters.videoDecode ?? '–'}% · Compute{' '}
                {s.counters.compute ?? '–'}%
              </div>
              <div>
                {l(...ui55.performance.uiDedicatedShared)} {s.vramMiB ?? '–'} / {s.counters.sharedMiB ?? '–'}{' '}
                MiB
              </div>
            </>
          ) : (
            <div>GPU / VRAM · {l(...ui55.performance.uiUnavailable2)}</div>
          )}
          {j?.performance && (
            <div>
              {l(...ui55.performance.uiDecodeComposePipe)}{' '}
              {[j.performance.decodeMs, j.performance.composeMs, j.performance.pipeMs]
                .map((x) => (x / 1000).toFixed(1))
                .join(' / ')}{' '}
              s
            </div>
          )}
        </>
      )}
    </aside>
  )
}
