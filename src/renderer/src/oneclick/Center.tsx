import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { launchThumbnail } from '../thumbnail/session'
import { useState } from 'react'
import { templates, settingsOnly } from '../../../shared/oneclick/templates'
import { estimate } from '../../../shared/oneclick/model'
import { active, contentLength } from '../../../shared/project'
import { ready, planShots } from '../../../shared/oneclick/plan'
import { call } from './runner'
import { label } from './labels'
import type { Studio } from './session'
export function Library({ s }: { s: Studio }) {
  const { lib, tab, l, r, settings, go, store, fail } = s,
    channel = tab === 'Profiles'
  const [name, set] = useState(channel ? r.channel : r.topic.slice(0, 100))
  return (
    <>
      <h2>{channel ? l(...ui55.oneclick.uiChannelProfiles) : l(...ui55.oneclick.uiProductionTemplates)}</h2>
      <div className="oc-row">
        <input
          className="oc-grow"
          type="text"
          value={name}
          placeholder={l(...ui55.oneclick.uiPresetName)}
          maxLength={120}
          onChange={(e) => set(e.target.value)}
        />
        <button
          disabled={!name.trim() || lib.profiles.length >= 60}
          onClick={() => {
            const request = settingsOnly(r)
            if (channel) request.channel = name
            void store({
              ...lib,
              profiles: [...lib.profiles, { id: crypto.randomUUID(), name, channel, request }]
            }).catch(fail)
            set('')
          }}
        >
          {l(...ui55.oneclick.uiSaveCurrentSettings)}
        </button>
      </div>
      {lib.profiles
        .filter((p) => p.channel === channel)
        .map((x) => (
          <div className="oc-row" key={x.id}>
            <button
              className="oc-grow"
              onClick={() => {
                settings(
                  {
                    ...x.request,
                    topic: r.topic,
                    sourceId: s.p.id,
                    script: r.script,
                    original: r.original,
                    source: r.source,
                    data: r.data
                  },
                  true
                )
                go('Create')
              }}
            >
              {x.name} · {x.request.targetDuration}s
            </button>
            <button
              onClick={() =>
                void store({ ...lib, profiles: lib.profiles.filter((t) => t.id !== x.id) }).catch(fail)
              }
            >
              {l(...ui55.common.uiRemove2)}
            </button>
          </div>
        ))}
      {channel ? (
        <p>{l(...ui55.oneclick.uiEachProfileStoresTheFormatLanguage)}</p>
      ) : (
        <div className="oc-cards">
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                settings(t.settings, true)
                go('Create')
              }}
            >
              <small>
                {String(t.id).padStart(2, '0')}　 {t.settings.targetDuration} s
              </small>
              <b>{l(t.en, t.ko)}</b>
              <span>
                {t.settings.width} × {t.settings.height} · {t.settings.speed}×
              </span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
export function Queue({ s }: { s: Studio }) {
  const uiText55 = useLocaleText()

  const { lib, l, busy, execute, store, fail, update } = s
  const jobs = lib.jobs
  return (
    <>
      <div className="oc-row">
        <h2>
          {l(...ui55.common.uiProductionQueue)} · {jobs.length}
        </h2>
        <span className="oc-grow" />
        <button
          data-testid="oc-all"
          disabled={busy || !jobs.some((j) => j.state === 'Queued')}
          onClick={() => execute('all')}
        >
          {l(...ui55.oneclick.uiStartAll)}
        </button>
        {busy && (
          <button onClick={() => s.pause(true)}>
            {s.paused ? l(...ui55.oneclick.uiResumeAll) : l(...ui55.oneclick.uiPauseAll)}
          </button>
        )}
      </div>
      <p>{l(...ui55.oneclick.uiOneJobAtATimeFailed)}</p>
      {jobs.map((j, i) => {
        const move = (n: number) => {
          const list = [...jobs]
          list.splice(i, 1)
          list.splice(n, 0, j)
          void store({ ...lib, jobs: list }).catch(fail)
        }
        return (
          <article key={j.id} data-testid="oc-job">
            <div className="oc-row">
              <b>
                {i + 1}. {j.request.topic}
              </b>
              <span className="oc-grow" />
              {label(l, j.state)} {Math.floor(j.progress * 100)}%
            </div>
            {j.error && <p>{label(l, j.error)}</p>}
            <fieldset disabled={busy} className="oc-row">
              <button onClick={() => s.view(j).catch(fail)}>{l(...ui55.common.uiReview)}</button>
              {j.state !== 'Completed' && (
                <button onClick={() => execute('retry', j)}>
                  {j.state === 'Failed'
                    ? l(...ui55.common.uiRetry)
                    : j.state === 'Queued'
                      ? l(...ui55.common.uiStart)
                      : l(...ui55.common.uiResume)}
                </button>
              )}
              {j.state === 'Queued' && (
                <>
                  <button onClick={() => update(j, { state: 'Paused' }).catch(fail)}>
                    {l(...ui55.common.uiPause2)}
                  </button>
                  <button onClick={() => update(j, { state: 'Cancelled' }).catch(fail)}>
                    {l(...ui55.common.uiCancel)}
                  </button>
                </>
              )}
              <button
                onClick={() => {
                  s.settings({ ...j.request, approved: false }, true)
                  s.go('Create')
                }}
              >
                {l(...ui55.oneclick.uiEditCopy)}
              </button>
              <button onClick={() => s.add(false, true, j.request).catch(fail)}>
                {l(...ui55.common.uiDuplicate)}
              </button>
              <button aria-label={uiText55('aUp')} disabled={!i} onClick={() => move(i - 1)}>
                ↑
              </button>
              <button
                aria-label={uiText55('aDown')}
                disabled={i === jobs.length - 1}
                onClick={() => move(i + 1)}
              >
                ↓
              </button>
              <button onClick={() => update(j, { priority: (j.priority + 1) % 10 }).catch(fail)}>
                {l(...ui55.common.uiPriority)} {j.priority}
              </button>
              <button onClick={() => store({ ...lib, jobs: jobs.filter((x) => x.id !== j.id) }).catch(fail)}>
                {l(...ui55.common.uiRemove2)}
              </button>
            </fieldset>
          </article>
        )
      })}
    </>
  )
}
export function Summary({ s }: { s: Studio }) {
  const { r, l, current: j, caps, p, offline, draft } = s
  let count = 0
  try {
    count = draft?.ai?.production?.creator?.scenes.length ?? (r.topic ? planShots(p, r, offline).length : 0)
  } catch {
    count = 0
  }
  const invalid = ready(r, p, offline)
  const a = draft && active(draft),
    clips = a?.tracks.flatMap((t) => t.clips) ?? [],
    graphics = clips.flatMap((c) => (c.type === 'text' && c.text.motionGraphic ? [c.text.motionGraphic] : []))
  function item(k: string, v: string | number) {
    return (
      <div className="oc-pair">
        <span>{k}</span>
        <b>{v}</b>
      </div>
    )
  }
  return (
    <aside>
      <h3>{l(...ui55.oneclick.uiProductionCenter)}</h3>
      <div data-testid="oc-status">
        {j ? (
          <>
            <strong>
              {label(l, j.state)} · {Math.floor(j.progress * 100)}%
            </strong>
            <progress max="1" value={j.progress} />
            <p>
              {j.stage === 'render'
                ? l(...ui55.oneclick.uiVideoExport)
                : j.stage === 'voice'
                  ? l(...ui55.oneclick.uiGeneratingNarration)
                  : label(l, j.stage)}{' '}
              {j.total > 0 && j.done + ' / ' + j.total}
            </p>
            {j.error && <p>{label(l, j.error)}</p>}
          </>
        ) : (
          <p>{l(...ui55.oneclick.uiLocalProductionPrivate)}</p>
        )}
      </div>
      {j?.started
        ? item(
            l(...ui55.common.uiElapsed),
            Math.round(((j.completed || Date.now()) - j.started) / 1000) + ' s'
          )
        : null}
      {j?.state === 'Rendering' &&
        item(l(...ui55.common.uiRemaining), j.eta == null ? '…' : Math.round(j.eta) + ' s')}
      {item(l(...ui55.common.uiScenes), count)}
      {item(l(...ui55.common.uiDuration), a ? contentLength(a) + ' f' : r.targetDuration + ' s')}
      {item(l(...ui55.oneclick.uiSelectedMedia), r.assets.length)}
      {item(l(...ui55.oneclick.uiFrameSize), r.width + ' × ' + r.height)}
      {item(l(...ui55.common.uiExport2), 'MP4 · ' + r.frameRate + ' fps')}
      {item(l(...ui55.common.uiEncoding), 'H.264 / AAC')}
      {item(l(...ui55.oneclick.uiExternalFees), '₩0')}
      {item(l(...ui55.oneclick.uiEstimatedSize), Math.ceil(estimate(r) / 1e6) + ' MB')}
      {a && (
        <>
          {item(l(...ui55.common.uiCaptions), a.captions?.tracks.reduce((n, t) => n + t.cues.length, 0) ?? 0)}
          {item(
            l(...ui55.oneclick.uiGraphicsCharts),
            graphics.length + ' / ' + graphics.filter((x) => x.visualization).length
          )}
          {item(
            l(...ui55.oneclick.uiCameraAudio),
            clips.filter((c) => c.camera).length + ' / ' + clips.filter((c) => c.type === 'audio').length
          )}
        </>
      )}
      <h4>{l(...ui55.oneclick.uiPreflight)}</h4>
      {caps && (
        <>
          {item('CPU · RAM', caps.cores + ' · ' + (caps.ram / 1073741824).toFixed(1) + ' GB')}
          {item(l(...ui55.common.uiFreeDisk), (caps.disk / 1073741824).toFixed(1) + ' GB')}
          {item('FFmpeg · FFprobe', caps.ffmpeg && caps.ffprobe ? '✓' : '×')}
          {item('CPU H.264', caps.h264 ? '✓' : '×')}
          {item(l(...ui55.oneclick.uiLocalVoices), s.voices.length)}
          <details>
            <summary>
              {l(...ui55.oneclick.uiProviders)} · {s.providers.length}
            </summary>
            {s.providers.map((x) => (
              <p key={x}>{x}</p>
            ))}
          </details>
        </>
      )}
      <p>{l(...ui55.oneclick.uiUsesYourMediaAndLocalGraphics)}</p>
      {!!r.topic &&
        invalid.map((e) => (
          <p className="oc-warn" key={e}>
            {label(l, e)}
          </p>
        ))}
      <label>
        <input type="checkbox" checked={s.covers} onChange={() => s.autoCovers(!s.covers)} />
        {l(...ui55.oneclick.uiCreateThumbnailsAfterRender)}
      </label>
      {j?.state === 'Completed' && (
        <button
          disabled={!!s.busy}
          data-testid="oc-thumbnail"
          onClick={() => {
            s.close()
            launchThumbnail([j.id])
          }}
        >
          {l(...ui55.oneclick.uiCreateThumbnails)}
        </button>
      )}
      {j?.outputs.map((path) => (
        <p key={path} className="oc-path">
          {path}
        </p>
      ))}
      {j?.state === 'Completed' && (
        <button onClick={() => call({ op: 'reveal', id: j.id }).catch(s.fail)}>
          {l(...ui55.oneclick.uiOpenOutputFolder)}
        </button>
      )}
    </aside>
  )
}
