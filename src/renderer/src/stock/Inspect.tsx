import { format as format55 } from '../i18n/runtime'
import { ui55 } from '../i18n/labels'
import { useRef, useState } from 'react'
import {
  type Candidate,
  type License,
  type Selection,
  clean,
  modes,
  roles,
  rights,
  statuses
} from '../../../shared/stock/model'
import { link, segment, canDownload, authorized } from '../../../shared/stock/plan'
import { videoOf, best, segments, isExternal, remember, usage } from '../../../shared/stock/search'
import { useWorkspaceStore } from '../stores/editor'
import { openSource, relink } from '../features/media'
import { Page, Credit, preview, word, Num, Pick, size } from './ui'
import {
  data,
  project,
  t as l,
  set,
  ui,
  safe,
  write,
  save,
  scene,
  store,
  enqueue,
  analyze,
  timeline,
  favorite
} from './state'
export function Inspect({ item: x }: { item: Candidate }) {
  const v = scene(),
    p = project(),
    u = ui(),
    b = p.ai?.storyboard,
    media = p.mediaAssets.find((a) => a.id === x.media),
    video = videoOf(x),
    uns = x.provider === 'Unsplash'
  const length = v && b ? (v.h.frames * b.rate.den) / b.rate.num : 0,
    prior = data().links.find((r) => r.shot === v?.h.id && r.media === x.media)
  const player = useRef<HTMLVideoElement>(null)
  const [range, adjust] = useState({
    start: prior?.start ?? 0,
    end: prior?.end ?? (length || x.duration || 0)
  })
  const [file, choose] = useState(best(x.files, p.settings.width, p.settings.height)?.id ?? ''),
    [custom, destination] = useState(false)
  const [role, mark] = useState<Selection['role']>(
    prior?.role ??
      (x.origin?.startsWith('AI ')
        ? 'AI Generated Illustration'
        : x.provider === 'Local'
          ? 'Generic Reference Footage'
          : 'Illustrative Stock Footage')
  )
  const [sound, audio] = useState<Selection['audio']>(prior?.audio ?? 'Mute'),
    [volume, gain] = useState(prior?.volume ?? 1)
  const [swap, replace] = useState(false),
    [repeat, intent] = useState(false),
    [expanded, zoom] = useState(false),
    [loop, play] = useState(false)
  const [license, revise] = useState(x.license),
    [memo, note] = useState(x.memo),
    [tags, label] = useState(x.tags.join(', '))
  const [mode, route] = useState<
      'Add Selection' | 'B-Roll' | 'New Sequence' | 'Update Linked' | 'Replace Range'
    >('Add Selection'),
    [all, every] = useState(false)
  const value = {
    ...clean(x),
    license,
    memo,
    tags: tags
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean)
      .slice(0, 100)
  }
  const used = usage(p).get(x.media) ?? []
  const fileInfo = x.files.find((r) => r.id === file),
    src = preview(x)
  function change(z: Partial<License>) {
    revise({ ...license, ...z, checked: 0 })
  }
  function seek(n: number) {
    const el = player.current
    if (el) el.currentTime = Math.max(0, Math.min(el.duration || 0, n))
  }
  function approve() {
    if (!v) throw Error('board')
    const selection: Selection = { ...segment(p, x, v), ...range, role, audio: sound, volume, repeat }
    save(link(p, v, value, selection, store().offline, swap))
    set({ msg: l(...ui55.stock.uiLinkedToShot) })
  }
  return (
    <>
      <h3>{x.title || x.externalId}</h3>
      <Credit x={x} />
      <div className="st-row">
        <button onClick={() => safe(() => favorite(x))}>{data().favorites.includes(x.id) ? '★' : '☆'}</button>
        {media && (
          <button
            onClick={() => {
              useWorkspaceStore.setState({ space: 'edit' })
              openSource(media.id)
            }}
          >
            {l(...ui55.stock.uiSourceMonitor)}
          </button>
        )}
        {media && x.offline && (
          <button onClick={() => safe(() => relink(media))}>{l(...ui55.common.uiRelink)}</button>
        )}
      </div>
      {src ? (
        video ? (
          <>
            <video
              ref={player}
              data-testid="st-video"
              key={src}
              src={src}
              controls
              muted
              preload="metadata"
              onTimeUpdate={(e) => {
                if (loop && e.currentTarget.currentTime >= range.end) seek(range.start)
              }}
              onError={() => set({ error: 'unsupported' })}
            />
            <div className="st-row">
              {[-1, 1].map((n) => (
                <button
                  key={n}
                  onClick={() => seek((player.current?.currentTime ?? 0) + n / (fileInfo?.fps || 30))}
                >
                  {n}f
                </button>
              ))}
              <select
                defaultValue="1"
                onChange={(e) => {
                  if (player.current) player.current.playbackRate = +e.target.value
                }}
              >
                {[0.25, 0.5, 1, 1.5, 2].map((n) => (
                  <option value={n} key={n}>
                    {n}×
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  seek(range.start)
                  play(true)
                  safe(() => player.current?.play())
                }}
              >
                {l(...ui55.stock.uiLoopRange)}
              </button>
              {loop && <button onClick={() => play(false)}>{l(...ui55.stock.uiStopLoop)}</button>}
            </div>
          </>
        ) : (
          <div className={expanded ? 'st-full' : ''} onClick={() => zoom(!expanded)}>
            <img src={src} referrerPolicy="no-referrer" alt={x.title} />
          </div>
        )
      ) : (
        <p>{x.offline ? word('offline') : l(...ui55.stock.uiRefreshSearchForOnlinePreview)}</p>
      )}
      <small>
        {x.width ?? '—'} × {x.height ?? '—'} · {size(fileInfo?.bytes)} · {x.duration ?? '—'} s ·{' '}
        {fileInfo?.fps ?? '—'} fps
      </small>
      {video && (
        <>
          <small>{l(...ui55.stock.uiApproximatePreviewVerifyFramesInSource)}</small>
          <div className="st-row">
            {(['start', 'end'] as const).map((k, i) => (
              <div key={k}>
                <Num
                  label={i ? 'Out' : 'In'}
                  n={range[k]}
                  step={0.01}
                  max={x.duration || 86400}
                  on={(n) => {
                    adjust({ ...range, [k]: n })
                    seek(n)
                  }}
                />
                <button onClick={() => adjust({ ...range, [k]: player.current?.currentTime ?? 0 })}>
                  {l(...ui55.stock.uiSet)}
                </button>
              </div>
            ))}
          </div>
          {length > 0 && (
            <>
              <button onClick={() => adjust({ ...range, end: range.start + length })}>
                {l(...ui55.stock.uiFitToShot)} · {length.toFixed(2)}s
              </button>
              <button disabled={!media || !!u.busy} onClick={() => safe(() => analyze(x, length))}>
                {l(...ui55.stock.uiAnalyzeLocalFrames)}
              </button>
              <div className="st-row">
                {(u.ranges.length ? u.ranges : segments(x.duration ?? 0, length, used))
                  .slice(0, 4)
                  .map((r) => (
                    <button
                      key={r.start}
                      onClick={() => {
                        adjust({ start: r.start, end: r.end })
                        seek(r.start)
                      }}
                    >
                      {r.start.toFixed(1)}–{r.end.toFixed(1)}s ·{' '}
                      {r.repeat ? l(...ui55.stock.uiUsed) : l(...ui55.stock.uiFree)}
                      {r.dark !== undefined &&
                        ' · ' +
                          l(...ui55.stock.uiDarkSamples) +
                          ' ' +
                          r.dark +
                          ' · Δ ' +
                          r.change?.toFixed(1)}
                    </button>
                  ))}
              </div>
            </>
          )}
          <label>
            <input type="checkbox" checked={repeat} onChange={() => intent(!repeat)} />
            {l(...ui55.stock.uiIntentionalRepeat)} ·{' '}
            {used.map((r) => r.map((n) => n.toFixed(1)).join('–')).join(', ')}
          </label>
          <Pick value={sound} label={l(...ui55.stock.uiSourceAudio)} items={modes} on={audio} />
          {sound === 'Volume' && (
            <Num label={l(...ui55.stock.uiVolume)} n={volume} max={1} step={0.05} on={gain} />
          )}
          <small>{l(...ui55.stock.uiAmbientRequiresIsolatedAmbienceCheckVoices)}</small>
        </>
      )}
      <h3>{l(...ui55.stock.uiUsageReview)}</h3>
      {v?.s.footage === 'Required' && (
        <p className="st-warn">{l(...ui55.stock.uiVerifyTheActualLocationAndOriginal)}</p>
      )}
      <Pick label={l(...ui55.stock.uiRole)} items={roles} value={role} on={mark} />
      {license.url && (
        <Page provider={x.provider} url={license.url} label={l(...ui55.stock.uiReviewOriginalTerms)} />
      )}
      <details>
        <summary>{l(...ui55.stock.uiRightsEvidenceAndNotes)}</summary>
        {(['name', 'version', 'evidence', 'notes'] as const).map((k, i) => (
          <label key={k}>
            {l(
              ['License', 'Version', 'Verification evidence', 'Restrictions, logos, sensitive context'][i],
              ['라이선스', '버전', '확인 근거', '제한·로고·민감한 맥락'][i]
            )}
            <input value={license[k]} onChange={(e) => change({ [k]: e.target.value })} />
          </label>
        ))}
        {rights.map((k) => (
          <Pick
            label={word(k)}
            value={license.rights[k] ?? 'Unknown'}
            key={k}
            items={['Unknown', 'Allowed', 'Restricted', 'Not applicable'] as const}
            on={(val) => change({ rights: { ...license.rights, [k]: val } })}
          />
        ))}
        <label>
          <input
            type="checkbox"
            disabled={isExternal(x.provider)}
            checked={license.attribute}
            onChange={() => change({ attribute: !license.attribute })}
          />
          {l(...ui55.stock.uiCreditRequired)}
        </label>
        <label>
          {l(...ui55.common.uiTags)}
          <input value={tags} onChange={(e) => label(e.target.value)} />
        </label>
        <label>
          {l(...ui55.stock.uiNotes)}
          <input value={memo} onChange={(e) => note(e.target.value)} />
        </label>
      </details>
      <label>
        {l(...ui55.stock.uiDecision)}
        <select
          data-testid="st-decision"
          value={license.state}
          onChange={(e) => change({ state: e.target.value as License['state'] })}
        >
          {statuses.map((k) => (
            <option value={k} key={k}>
              {word(k)}
            </option>
          ))}
        </select>
      </label>
      <small>
        {license.checked ? format55().dateTime(license.checked) : l(...ui55.stock.uiCheckRightsBeforeUse)}
      </small>
      <button
        data-testid="st-review"
        onClick={() =>
          safe(() => {
            const next = { ...license, checked: Date.now() }
            write(remember(data(), { ...value, license: next }))
            revise(next)
          })
        }
      >
        {l(...ui55.stock.uiSaveReview)}
      </button>
      {!media && isExternal(x.provider) && (
        <>
          {!uns && (
            <>
              <select value={file} onChange={(e) => choose(e.target.value)}>
                {x.files.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.quality} · {r.width ?? '?'}×{r.height ?? '?'} · {r.format} · {size(r.bytes)}
                  </option>
                ))}
              </select>
              <label>
                <input type="checkbox" checked={custom} onChange={() => destination(!custom)} />
                {l(...ui55.stock.uiChooseStorageFolder)}
              </label>
              <small>{l(...ui55.stock.uiAllowLocalStorageInRightsBefore)}</small>
            </>
          )}
          <button
            disabled={!x.token || (!uns && (!file || !canDownload(license))) || !authorized(license)}
            onClick={() => safe(() => enqueue({ ...x, ...value }, file, custom))}
          >
            {uns
              ? l(...ui55.stock.uiSelectOnlineReferenceNotifyUnsplash)
              : l(...ui55.stock.uiRequestThisFile)}
          </button>
        </>
      )}
      {v && media && (
        <section>
          {v.h.asset && v.h.asset !== x.media && (
            <label>
              <input type="checkbox" checked={swap} onChange={() => replace(!swap)} />
              {l(...ui55.stock.uiReplaceAssignedMedia)}
            </label>
          )}
          <button
            className="st-main"
            data-testid="st-link"
            disabled={!authorized(license) || x.offline}
            onClick={() => safe(approve)}
          >
            {l(...ui55.stock.uiApproveAndLink)}
          </button>
          {v.h.asset === x.media && (
            <>
              <Pick
                items={['Add Selection', 'B-Roll', 'New Sequence', 'Update Linked', 'Replace Range'] as const}
                value={mode}
                on={route}
              />
              <label>
                <input type="checkbox" checked={all} onChange={() => every(!all)} />
                {l(...ui55.stock.uiAllApprovedShots)}
              </label>
              <button data-testid="st-plan" onClick={() => safe(() => timeline(mode, all))}>
                {l(...ui55.stock.uiPreviewPlacement)}
              </button>
            </>
          )}
        </section>
      )}
    </>
  )
}
