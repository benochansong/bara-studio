import { ui55 } from '../i18n/labels'
import { useEffect, useState } from 'react'
import { useLabel, useNative, request } from '../components/engine/state'
import { Pick, Num, Issue } from '../components/engine/Common'
import { Quality } from '../components/preview/Settings'
import { usePreferencesStore, type Preferences } from '../stores/preferences'
import { prefs as defaults, hw, type Prefs } from '../../../shared/engine'
import { profiles, type Profile } from '../../../shared/performance/policy'
import type { PerformanceSample } from '../../../shared/performance/profile'
import { program } from '../preview/transport'
import './hardware.css'
const titles = [
  ['Automatic', '자동'],
  ['Low resource', '저사양'],
  ['Balanced', '균형'],
  ['High performance', '고성능'],
  ['Maximum quality', '최고 품질'],
  ['4K editing', '4K 편집'],
  ['Long form', '장편'],
  ['Shorts batch', '쇼츠 일괄 제작'],
  ['Motion graphics', '모션그래픽'],
  ['AI production', 'AI 제작'],
  ['AMD AMF', 'AMD AMF'],
  ['NVIDIA NVENC', 'NVIDIA NVENC'],
  ['Intel QSV', '인텔 QSV'],
  ['CPU only', 'CPU 전용'],
  ['Custom', '사용자 지정']
]
export function HardwareSettings() {
  const l = useLabel(),
    { caps, prefs: p } = useNative(),
    local = usePreferencesStore()
  const [sample, set] = useState<PerformanceSample>(),
    [saved, done] = useState(false)
  const refresh = async () => set((await request({ op: 'refreshHardware' })).sample)
  useEffect(() => {
    void refresh()
  }, [])
  const setLocal = (v: Partial<Preferences>) => {
    program.pause()
    usePreferencesStore.setState(v)
  }
  const apply = (value: Partial<Prefs>) =>
    request({ op: 'config', value: { ...p, profile51: 'custom', ...value } })
  const device = (k: string) => ['amf', 'qsv', 'nvenc'].includes(k)
  const supported = (v: string) => !device(v) || caps.runtime['h264_' + v] === 'supported'
  const data = sample?.profile
  const [gl] = useState(() => {
    const context = document
      .createElement('canvas')
      .getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!context
  })
  const preset = async (k: Profile) => {
    if (!supported(k)) return
    if (k === 'custom') {
      await apply({})
      return
    }
    const low = k === 'low' || (k === 'automatic' && (sample?.freeMiB ?? 0) < 4096)
    const high = ['4k', 'quality', 'motion'].includes(k)
    const cpu = k === 'cpu' || k === 'quality' || low
    const vendor = hw.find((x) => x === k)
    const r = await apply({
      profile51: k,
      device: vendor ?? (cpu ? 'cpu' : 'auto'),
      decodeMode: cpu ? 'cpu' : 'auto',
      gpuLayers: !cpu && p.gpuLayers,
      gpuColor: !cpu && gl && ['motion', 'fast', '4k'].includes(k),
      stillMB: low ? 16 : k === 'long' ? 192 : k === 'ai' ? 32 : 96,
      previewMB: low ? 48 : high ? 384 : k === 'ai' ? 64 : 128,
      probes: low ? 1 : high || k === 'fast' ? 4 : 3,
      total: low || k === 'ai' || k === 'shorts' ? 1 : 2
    })
    if (!r.issue)
      setLocal({
        quality: k === 'quality' ? 'full' : low ? 'quarter' : k === '4k' ? 'half' : 'auto',
        frameMB: low ? 32 : high ? 256 : k === 'ai' ? 48 : 96,
        audioMB: low ? 16 : k === 'long' ? 128 : 64,
        skipEffects: false
      })
  }
  const status = caps.runtime.test === 'running'
  return (
    <div className="hardware-settings" data-testid="hardware-settings">
      <section>
        <h3>{l(...ui55.performance.uiHardwareDrivers)}</h3>
        {data && (
          <>
            <b>
              {data.cpuModel} · {data.logicalProcessors} {l(...ui55.performance.uiThreads)}
            </b>
            <small>
              {data.platform} {data.osVersion} {data.architecture} · RAM {sample?.freeMiB} / {data.totalMiB}{' '}
              MiB · {l(...ui55.performance.uiFreeDisk)} {sample?.diskMiB ?? '–'} MiB
            </small>
            {data.adapters.map((a) => (
              <div key={a.id}>
                {a.name} {a.active ? ' · UI' : ''}
                <br />
                <small>
                  {a.id} · {a.driver}
                </small>
              </div>
            ))}
            <small>
              WebGL 2 · {gl ? l(...ui55.performance.uiAvailable) : l(...ui55.performance.uiUnavailable)} ·
              WebGPU · {data.graphics.webgpu}
              <br />
              FFmpeg · {caps.ffmpeg?.version ?? '–'}
            </small>
          </>
        )}
        <small>{l(...ui55.performance.uiDriverChoosesTheAdapterForEach)}</small>
        <div className="hw-grid">
          <button onClick={() => void refresh()}>{l(...ui55.performance.uiDetectHardware)}</button>
          <button
            className="primary"
            disabled={status || caps.status !== 'ready'}
            onClick={() => void request({ op: 'hardware' })}
          >
            {status ? l(...ui55.performance.uiTesting) : l(...ui55.performance.uiTestEncodeDecode)}
          </button>
          <button onClick={async () => done((await request({ op: 'savePerformance' })).saved === true)}>
            {l(...ui55.performance.uiExportReport)}
          </button>
        </div>
        {saved && <small>{l(...ui55.performance.uiReportSaved)}</small>}
        <Issue />
      </section>
      <section>
        <h3>{l(...ui55.performance.uiAcceleration)}</h3>
        <Pick
          label={l(...ui55.performance.uiProfile)}
          value={p.profile51}
          list={profiles}
          disable={(k) => !supported(k)}
          show={(k) => {
            const t = titles[profiles.indexOf(k)]
            return l(t[0], t[1])
          }}
          on={(k) => void preset(k)}
        />
        <Pick
          label={l(...ui55.performance.uiDefaultEncoder)}
          value={p.device}
          list={hw}
          disable={(k) => !supported(k)}
          show={(v) => v.toUpperCase()}
          on={(device) => void apply({ device })}
        />
        <Pick
          label={l(...ui55.performance.uiH264TimelineDecoder)}
          value={p.decodeMode}
          list={['cpu', 'auto', 'cuda', 'qsv', 'd3d11va'] as const}
          disable={(k) => !['cpu', 'auto'].includes(k) && caps.runtime['decode_' + k] !== 'supported'}
          show={(v) => v.toUpperCase()}
          on={(decodeMode) => void apply({ decodeMode })}
        />
        <label>
          {l(...ui55.performance.uiCpuRetryOnFailure)}
          <input
            type="checkbox"
            checked={p.cpuFallback}
            onChange={(e) => void apply({ cpuFallback: e.target.checked })}
          />
        </label>
        <label>
          {l(...ui55.performance.uiWebgl2LayerPreviewExperimental)}
          <input
            type="checkbox"
            disabled={!gl && !p.gpuLayers}
            checked={p.gpuLayers}
            onChange={(e) => void apply({ gpuLayers: e.target.checked })}
          />
        </label>
        <small>{l(...ui55.performance.uiAppliesOnTheNextRedrawTo)}</small>
        <label>
          {l(...ui55.performance.uiWebgl2ColorPreview)}
          <input
            type="checkbox"
            disabled={!gl && !p.gpuColor}
            checked={p.gpuColor}
            onChange={(e) => void apply({ gpuColor: e.target.checked })}
          />
        </label>
        {!supported(p.device) && (
          <small role="status">{l(...ui55.performance.uiTheSavedEncoderNeedsASuccessful)}</small>
        )}
        <small>{l(...ui55.performance.uiTestAfterChangingHardwareDefaultsApply)}</small>
      </section>
      <section>
        <h3>{l(...ui55.performance.uiPlaybackMemory)}</h3>
        <label>
          {l(...ui55.performance.uiPreviewResolution)}
          <Quality />
        </label>
        <Pick
          label={l(...ui55.performance.uiMonitor)}
          value={local.perfMonitor}
          list={['hidden', 'minimal', 'standard', 'advanced'] as const}
          show={(v) => l(v, { hidden: '숨김', minimal: '최소', standard: '표준', advanced: '상세' }[v])}
          on={(perfMonitor) => setLocal({ perfMonitor })}
        />
        <Num
          label={l(...ui55.performance.uiSamplePeriodMs)}
          min={500}
          max={5000}
          value={local.samplePeriod}
          on={(samplePeriod) => setLocal({ samplePeriod })}
        />
        <Num
          label={l(...ui55.performance.uiPreviewTexturesMiB)}
          min={32}
          max={1024}
          value={p.previewMB}
          on={(previewMB) => void apply({ previewMB })}
        />
        <Num
          label={l(...ui55.performance.uiStillCacheMiB)}
          min={8}
          max={512}
          value={p.stillMB}
          on={(stillMB) => void apply({ stillMB })}
        />
        <Num
          label={l(...ui55.performance.uiProbeWorkers)}
          min={1}
          max={4}
          value={p.probes}
          on={(probes) => void apply({ probes })}
        />
        <button
          onClick={async () => {
            const d = defaults.parse({})
            await apply({
              previewMB: d.previewMB,
              stillMB: d.stillMB,
              probes: d.probes,
              total: d.total,
              gpuColor: false,
              gpuLayers: false,
              decodeMode: 'cpu',
              cpuFallback: true,
              device: 'cpu'
            })
            setLocal({
              quality: 'full',
              perfMonitor: 'hidden',
              samplePeriod: 1500,
              frameMB: 128,
              audioMB: 64
            })
          }}
        >
          {l(...ui55.performance.uiResetPerformanceSettings)}
        </button>
      </section>
      <section>
        <h3>{l(...ui55.performance.uiLocalVerification)}</h3>
        <table>
          <tbody>
            {Object.entries(caps.runtime).map(([k, state]) => {
              const r = caps.tests?.[k]
              return (
                <tr key={k}>
                  <td>{k}</td>
                  <td>
                    {l(
                      state,
                      (
                        {
                          supported: '통과',
                          failed: '실패',
                          absent: '없음',
                          driver: '드라이버',
                          running: '검사 중'
                        } as Record<string, string>
                      )[state] ?? '미확인'
                    )}
                  </td>
                  <td>
                    {r?.verified
                      ? r.width + '×' + r.height + ' · ' + Math.round(r.elapsedMs) + ' ms'
                      : (r?.reason ?? '–')}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <small>{l(...ui55.performance.uiFourFrameTestsIncludeStartupActual)}</small>
      </section>
    </div>
  )
}
