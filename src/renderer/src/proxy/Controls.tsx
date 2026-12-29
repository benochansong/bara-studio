import { ui55 } from '../i18n/labels'
import { frameCache } from '../preview/render'
import { useEffect, useState } from 'react'
import { active } from '../../../shared/project'
import { fileSize } from '../../../shared/media'
import { modes, sizes, type Dashboard, type SmartRequest } from '../../../shared/proxy/model'
import { useProjectStore, useSelectionStore, openDialog } from '../stores/editor'
import { useLabel, useNative, request } from '../components/engine/state'
import { Pick, Num, Issue, useCaption } from '../components/engine/Common'
import { connect, refreshPlayers, useProxy } from './state'
import { create, advice, setPrefs } from './controller'
import '../performance/hardware.css'
import './style.css'
export const openProxy = { current: false }
export function ProxyToggle() {
  const mode = useProxy((s) => s.settings.mode),
    l = useLabel()
  return (
    <div className="px-switch">
      <button
        type="button"
        aria-pressed={mode !== 'original' && mode !== 'inspect'}
        title={l(...ui55.proxy.uiToggleProxies)}
        onClick={() =>
          void setPrefs({ mode: mode === 'original' || mode === 'inspect' ? 'prefer' : 'original' })
        }
      >
        {l(...ui55.proxy.uiProxy)}
      </button>
      <button
        aria-label={l(...ui55.proxy.uiProxySettings)}
        onClick={() => {
          openProxy.current = true
          openDialog('preferences')
        }}
      >
        ▾
      </button>
    </div>
  )
}
export function ProxyBadge() {
  const p = useProxy((s) => s.show),
    has = useProxy((s) => s.links.size > 0),
    l = useLabel()
  if (!has) return null
  return (
    <aside className="px-label" data-testid="proxy-badge">
      {p
        ? (p.offline ? l(...ui55.proxy.uiOfflineProxy) : l(...ui55.proxy.uiProxy)) +
          ' · ' +
          p.width +
          '×' +
          p.height
        : l(...ui55.common.uiOriginal)}
    </aside>
  )
}
export function ProxyMark({ id }: { id: string }) {
  const group = useProxy((s) => s.links.get(id)),
    l = useLabel()
  const r = group?.find((x) => x.status === 'ready')
  return group ? (
    <small title={r ? l(...ui55.proxy.uiProxyReady) : l(...ui55.proxy.uiProxyUnavailable)}>
      {r ? (r.offline ? 'P ◌' : 'P ✓') : 'P !'}
    </small>
  ) : null
}
export function ProxySettings() {
  const l = useLabel(),
    msg = useCaption(),
    s = useProxy(),
    p = s.settings,
    f = p.profile
  const project = useProjectStore((x) => x.project),
    offline = useProjectStore((x) => x.offline)
  const sel = useSelectionStore()
  const assets = project.mediaAssets.filter((a) => a.type === 'image' || a.type === 'video')
  const clip = active(project)
    .tracks.flatMap((t) => t.clips)
    .find((c) => c.id === sel.clipId)
  const [id, set] = useState(clip?.assetId ?? sel.mediaId ?? '')
  const a = assets.find((a) => a.id === id) ?? assets[0]
  const [info, show] = useState<Dashboard>()
  const [filter, select] = useState('all'),
    [confirm, ask] = useState(''),
    [busy, wait] = useState(false)
  const native = useNative()
  const jobs = native.jobs.filter((j) => j.proxyProfile)
  const completed = jobs.filter((j) => j.status === 'completed').length
  const cache = async (r: SmartRequest) => {
    const reply = await request(r)
    if (reply.proxyInfo) show(reply.proxyInfo)
    if (reply.proxyLinks) connect(reply.proxyLinks)
    ask('')
  }
  useEffect(() => {
    void cache({ op: 'proxyCache', action: 'list' })
  }, [completed])
  const rec = a && advice(a, info ? info.available - p.reserve * 1048576 : Infinity)
  const supported = a && !offline.includes(a.id) && rec?.status !== 'space' && rec?.status !== 'unsupported'
  const toggle = (
    key: 'offline' | 'autoClean' | 'autoRepair' | 'pausePlayback' | 'originalPaused',
    label: string
  ) => (
    <label>
      {label}
      <input type="checkbox" checked={p[key]} onChange={(e) => void setPrefs({ [key]: e.target.checked })} />
    </label>
  )
  const run = async (all: boolean) => {
    wait(true)
    try {
      for (const item of all
        ? assets.filter((x) => !offline.includes(x.id) && advice(x).context.proxyRecommended)
        : [a]) {
        if (item && (await create(item)).issue) break
      }
    } finally {
      wait(false)
    }
  }
  return (
    <div className="hardware-settings proxy-settings" data-testid="proxy-settings">
      <section>
        <h3>{l(...ui55.proxy.uiEditingMedia)}</h3>
        <Pick
          label={l(...ui55.proxy.uiPreviewSource)}
          value={p.mode}
          list={modes}
          on={(mode) => void setPrefs({ mode })}
          show={(v) =>
            l(
              {
                auto: 'Automatic',
                prefer: 'Prefer proxy',
                original: 'Original only',
                only: 'Proxy only',
                inspect: 'Inspect original'
              }[v],
              {
                auto: '자동',
                prefer: '프록시 우선',
                original: '원본만',
                only: '프록시만',
                inspect: '원본 정밀 확인'
              }[v]
            )
          }
        />
        <small>{l(...ui55.proxy.uiFinalExportRequiresOriginalsColorInspection)}</small>
        {a ? (
          <>
            <label>
              {l(...ui55.common.uiMedia)}
              <select
                aria-label={l(...ui55.proxy.uiProxyMedia)}
                value={a.id}
                onChange={(e) => set(e.target.value)}
              >
                {assets.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <b>
              {a.metadata.width} × {a.metadata.height} ·{' '}
              {offline.includes(a.id)
                ? l(...ui55.proxy.uiOriginalOffline)
                : rec &&
                  l(
                    {
                      original: 'Original recommended',
                      recommended: 'Proxy recommended',
                      strong: 'Strongly recommended',
                      optional: 'Optional',
                      space: 'Insufficient space',
                      unsupported: 'Unsupported'
                    }[rec.status],
                    {
                      original: '원본 권장',
                      recommended: '프록시 권장',
                      strong: '프록시 적극 권장',
                      optional: '선택 사항',
                      space: '공간 부족',
                      unsupported: '지원 불가'
                    }[rec.status]
                  )}
            </b>
            {rec && (
              <small>
                {l(
                  {
                    smooth: 'Smooth playback',
                    cost: 'Decode or layer cost',
                    delay: 'Slow seek or playback',
                    light: 'Light source',
                    size: 'Large frame or high FPS'
                  }[rec.reason],
                  {
                    smooth: '원활한 재생',
                    cost: '디코딩 또는 레이어 부하',
                    delay: '탐색 또는 재생 지연',
                    light: '낮은 부하',
                    size: '큰 화면 또는 높은 FPS'
                  }[rec.reason]
                )}{' '}
                · {l(...ui55.common.uiSeek)} {rec.context.averageSeekLatency?.toFixed(1) ?? '–'} ms
              </small>
            )}
            {(s.links.get(a.id) ?? []).map((x) => (
              <div key={x.key}>
                {x.width}×{x.height} · {x.codec} · {fileSize(x.bytes)} ·{' '}
                {l(
                  x.status,
                  { missing: '누락', ready: '준비됨', damaged: '손상', changed: '변경됨' }[x.status]
                )}
              </div>
            ))}
            <button
              onClick={() => {
                const exceptions = new Set(s.exceptions)
                if (exceptions.has(a.id)) exceptions.delete(a.id)
                else exceptions.add(a.id)
                useProxy.setState({ exceptions })
                refreshPlayers()
              }}
            >
              {s.exceptions.has(a.id)
                ? l(...ui55.proxy.uiResumeAutomaticSelection)
                : l(...ui55.proxy.uiUseOriginalForThisMedia)}
            </button>
          </>
        ) : (
          <small>{l(...ui55.proxy.uiImportAVideoOrImage)}</small>
        )}
        <Pick
          label={l(...ui55.proxy.uiProxySize)}
          value={f.size}
          list={sizes}
          on={(size) => void setPrefs({}, { size })}
          show={(v) =>
            /^\d/.test(v)
              ? v + 'p'
              : l(
                  v,
                  (
                    {
                      automatic: '자동',
                      half: '절반',
                      quarter: '1/4',
                      eighth: '1/8',
                      custom: '사용자 지정'
                    } as Record<string, string>
                  )[v]
                )
          }
        />
        {f.size === 'custom' && (
          <>
            <Num
              label={l(...ui55.common.uiWidth)}
              value={f.width}
              min={16}
              max={4096}
              on={(width) => void setPrefs({}, { width })}
            />
            <Num
              label={l(...ui55.common.uiHeight)}
              value={f.height}
              min={16}
              max={4096}
              on={(height) => void setPrefs({}, { height })}
            />
          </>
        )}
        {a?.type !== 'image' && (
          <>
            <Pick
              label={l(...ui55.proxy.uiVideoFormat)}
              list={['h264', 'intra', 'hevc'] as const}
              value={f.codec}
              on={(codec) => void setPrefs({}, { codec })}
              show={(k) => (k === 'intra' ? 'H.264 All-I' : k === 'h264' ? 'H.264' : 'HEVC')}
              disable={(k) =>
                k === 'hevc' &&
                (!native.caps.encoders.includes('libx265') ||
                  !document.createElement('video').canPlayType('video/mp4; codecs="hvc1.1.6.L93.B0"'))
              }
            />
            <Num
              label={l(...ui55.proxy.uiQualityQP)}
              value={f.quality}
              min={10}
              max={38}
              on={(quality) => void setPrefs({}, { quality })}
            />
            <Num
              label={l(...ui55.proxy.uiKbps0Quality)}
              value={f.kb}
              min={0}
              max={80000}
              on={(kb) => void setPrefs({}, { kb: kb ? Math.max(64, kb) : 0 })}
            />
            <Num label="GOP" value={f.gop} min={1} max={120} on={(gop) => void setPrefs({}, { gop })} />
            <label>
              {l(...ui55.proxy.uiIncludeOfflineAudio)}
              <input
                type="checkbox"
                checked={f.audio}
                onChange={(e) => void setPrefs({}, { audio: e.target.checked })}
              />
            </label>
            <label>
              {l(...ui55.proxy.uiUseTestedEncoder)}
              <input
                type="checkbox"
                checked={f.hardware}
                onChange={(e) => void setPrefs({}, { hardware: e.target.checked })}
              />
            </label>
          </>
        )}
        <div className="hw-grid">
          <button className="primary" disabled={!supported || busy} onClick={() => void run(false)}>
            {l(...ui55.proxy.uiCreateProxy)}
          </button>
          <button disabled={busy || !assets.length} onClick={() => void run(true)}>
            {l(...ui55.proxy.uiCreateRecommended)}
          </button>
        </div>
        <Issue />
      </section>
      <section>
        <h3>{l(...ui55.proxy.uiBackgroundJobs)}</h3>
        <Pick
          label={l(...ui55.proxy.uiAutomaticGeneration)}
          list={['off', 'import', 'timeline'] as const}
          value={p.auto}
          on={(auto) => void setPrefs({ auto })}
          show={(k) => l(k, { off: '끔', import: '가져올 때', timeline: '타임라인에 배치할 때' }[k])}
        />
        {toggle('pausePlayback', l(...ui55.proxy.uiHoldQueuedProxiesDuringPlayback))}
        {toggle('originalPaused', l(...ui55.proxy.uiAutomaticModeUsesOriginalOnPause))}
        {toggle('offline', l(...ui55.proxy.uiAllowVerifiedOfflineProxies))}
        {toggle('autoRepair', l(...ui55.proxy.uiRebuildMissingOrDamagedProxies))}
        <div className="px-list">
          {jobs
            .slice()
            .reverse()
            .map((j) => (
              <div key={j.id} data-status={j.status}>
                <b>{j.name}</b> · {msg(j.status)} {j.percent ?? '–'}% · {j.encoder}{' '}
                {j.bytes ? fileSize(j.bytes) : ''}
                {j.error && <Issue job={j} />}
                {['failed', 'cancelled'].includes(j.status) ? (
                  <button onClick={() => void request({ op: 'retry', id: j.id })}>
                    {l(...ui55.common.uiRetry)}
                  </button>
                ) : (
                  j.status !== 'completed' && (
                    <button onClick={() => void request({ op: 'cancel', id: j.id })}>
                      {l(...ui55.proxy.uiCancelJob)}
                    </button>
                  )
                )}
              </div>
            ))}
        </div>
        <button onClick={() => openDialog('processingQueue')}>{l(...ui55.proxy.uiOpenFullQueue)}</button>
      </section>
      <section>
        <h3>{l(...ui55.proxy.uiManagedProxyStorage)}</h3>
        <Num
          label={l(...ui55.proxy.uiBudgetMiB)}
          min={64}
          max={1048576}
          value={p.budget}
          on={(budget) => void setPrefs({ budget })}
        />
        <Num
          label={l(...ui55.proxy.uiKeepFreeMiB)}
          min={64}
          max={1048576}
          value={p.reserve}
          on={(reserve) => void setPrefs({ reserve })}
        />
        {toggle('autoClean', l(...ui55.proxy.uiCleanEligibleProxiesBeforeGeneration))}
        <Num
          label={l(...ui55.proxy.uiRetentionDays)}
          min={1}
          max={3650}
          value={p.retention}
          on={(retention) => void setPrefs({ retention })}
        />
        {info && (
          <>
            <small>{info.directory}</small>
            <div>
              {l(...ui55.proxy.uiPausedFrames)} · {frameCache.size} · {fileSize(frameCache.used)} /{' '}
              {fileSize(frameCache.maxBytes)} · {l(...ui55.proxy.uiHitsMisses)} {frameCache.hits} /{' '}
              {frameCache.misses}
            </div>
            <progress value={info.bytes} max={p.budget * 1048576} />
            <div>
              {fileSize(info.bytes)} · {l(...ui55.proxy.uiFree)} {fileSize(info.available)} ·{' '}
              {l(...ui55.proxy.uiHitsMisses)} {info.hits} / {info.misses} · {l(...ui55.proxy.uiInvalid)}{' '}
              {info.invalid}
            </div>
            <div className="hw-grid">
              {(['verify', 'open', 'move'] as const).map((action) => (
                <button key={action} onClick={() => void cache({ op: 'proxyCache', action })}>
                  {l(
                    { verify: 'Verify', open: 'Open folder', move: 'Copy & switch' }[action],
                    { verify: '무결성 검사', open: '폴더 열기', move: '복사 후 위치 전환' }[action]
                  )}
                </button>
              ))}
            </div>
            <small>{l(...ui55.proxy.uiCopySwitchKeepsThePreviousFolder)}</small>
            <Pick
              label={l(...ui55.common.uiFilter)}
              value={filter}
              list={['all', 'pinned', 'active', 'eligible', 'offline']}
              on={select}
              show={(v) =>
                l(
                  v,
                  (
                    {
                      all: '전체',
                      pinned: '고정',
                      active: '사용 중',
                      eligible: '정리 가능',
                      offline: '오프라인'
                    } as Record<string, string>
                  )[v]
                )
              }
            />
            <div className="px-list">
              {info.entries
                .filter((r) => filter === 'all' || r[filter as 'pinned'])
                .sort((a, b) => b.size - a.size)
                .map((r) => (
                  <div key={r.key}>
                    <b>{r.source}</b> · {r.profile} · {fileSize(r.size)} ·{' '}
                    {r.eligible ? l(...ui55.proxy.uiUnused) : l(...ui55.proxy.uiProtected)}
                    <div className="hw-grid">
                      <button onClick={() => void cache({ op: 'proxyPin', key: r.key, value: !r.pinned })}>
                        {r.pinned ? l(...ui55.proxy.uiUnpin) : l(...ui55.proxy.uiPin)}
                      </button>
                      <button
                        disabled={!r.eligible}
                        onClick={() =>
                          confirm === r.key ? void cache({ op: 'proxyDelete', keys: [r.key] }) : ask(r.key)
                        }
                      >
                        {confirm === r.key
                          ? l(...ui55.proxy.uiConfirmDeletion)
                          : l(...ui55.proxy.uiDeleteProxy)}
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </>
        )}
      </section>
    </div>
  )
}
