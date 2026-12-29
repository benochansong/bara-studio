import { format } from '../../i18n/runtime'
import { useT as useTranslation } from '../../i18n'
import { ui55 } from '../../i18n/labels'
import { Performance } from './Performance'
import { WorkList } from '../../audio/WorkList'
import { useWork, clearWork } from '../../audio/work'
import { MeterReport } from '../../audio/MeterReport'
import { useState } from 'react'
import { done, hw, type Job } from '../../../../shared/engine'
import { fileSize } from '../../../../shared/media'
import { openDialog, useProjectStore, modify } from '../../stores/editor'
import { media } from '../../features/media'
import { converter, ko, request, session, useLabel, useNative, useEngine, add } from './state'
import { remember, register } from './registration'
import { useProbe } from './Converter'
import { Pick, Num, Issue, useCaption, Streams } from './Common'
export function EnginePreferences() {
  const { caps: c, prefs: p, folder, temp, cache } = useNative(),
    l = useLabel(),
    t = useCaption()
  const copy = () => navigator.clipboard.writeText(JSON.stringify(c, null, 2))
  return (
    <div className="eng">
      <section>
        <h3>
          {l(...ui55.engine.uiMediaEngine)} · {t(c.status)}
        </h3>
        {(['ffmpeg', 'ffprobe'] as const).map((tool) => (
          <div key={tool}>
            <strong>
              {tool} · {c[tool]?.version ?? '—'}
            </strong>
            <small>{c[tool]?.path}</small>
            <button onClick={() => void request({ op: 'binary', tool, ko: ko() })}>
              {l(...ui55.engine.uiBrowseFallback)}…
            </button>
          </div>
        ))}
        <div className="engActions">
          <button onClick={() => void request({ op: 'detect' })}>{l(...ui55.engine.uiTestEngine)}</button>
          <button onClick={() => void copy()}>{l(...ui55.engine.uiCopyDiagnostics)}</button>
          <button onClick={() => void request({ op: 'logs' })}>{l(...ui55.engine.uiLogs)}</button>
        </div>
        <small>
          {c.encoders.length} enc · {c.decoders.length} dec · {c.filters.length} filters · {c.formats.length}{' '}
          formats
        </small>
        <h3>{l(...ui55.engine.uiHardwareAcceleration)}</h3>
        <Pick
          label={l(...ui55.common.uiEncoder)}
          value={p.device}
          list={hw}
          disable={(d) => !['cpu', 'auto'].includes(d) && c.runtime['h264_' + d] !== 'supported'}
          on={(device) => void request({ op: 'config', value: { ...p, device } })}
        />
        <button
          disabled={!c.ffprobe || !c.ffmpeg || !!c.runtime.test}
          onClick={() => void request({ op: 'hardware' })}
        >
          {l(...ui55.engine.uiTestHardwareSupport)}
        </button>
        <small>{c.accels.join(' · ')}</small>
        {Object.entries(c.runtime).map(([key, value]) => (
          <div className="engLine" key={key}>
            <span>{key}</span>
            <b data-ok={value === 'supported'}>{t(value)}</b>
          </div>
        ))}
        <Performance />
        <h3>{l(...ui55.engine.uiProcessingLimits)}</h3>
        {(['total', 'probes', 'thumbs', 'audio'] as const).map((k, i) => (
          <Num
            key={k}
            label={
              [
                l(...ui55.engine.uiTotal),
                'FFprobe',
                l(...ui55.engine.uiThumbnail),
                l(...ui55.common.uiAudio2)
              ][i]
            }
            value={p[k]}
            min={1}
            max={[6, 4, 3, 3][i]}
            on={(n) => void request({ op: 'config', value: { ...p, [k]: n } })}
          />
        ))}
        <label>
          <input
            type="checkbox"
            checked={p.decodeCheck}
            onChange={(e) => void request({ op: 'config', value: { ...p, decodeCheck: e.target.checked } })}
          />{' '}
          {l(...ui55.engine.uiCheckDecodingAfterEncoding)}
        </label>
        <button onClick={() => void request({ op: 'folder' })}>
          {l(...ui55.engine.uiDefaultOutputFolder)}…
        </button>
        <small>{folder}</small>
        <button onClick={() => void request({ op: 'temp' })}>
          {l(...ui55.engine.uiHardwareTestFolder)}…
        </button>
        <small>{temp}</small>
        <small>
          {Object.entries(cache)
            .map(([k, v]) => t(k) + ' ' + fileSize(v))
            .join(' · ')}
        </small>
        <div className="engActions">
          <button onClick={() => void request({ op: 'clean' })}>
            {l(...ui55.engine.uiClearUnusedCache)}
          </button>
          <button onClick={() => void request({ op: 'reset' })}>
            {l(...ui55.engine.uiResetEngineSettings)}
          </button>
        </div>
        <Issue />
      </section>
    </div>
  )
}
const time = (v?: number | null) =>
  v == null ? '—' : format().number(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' s'
export function JobDetails({ j }: { j: Job }) {
  const l = useLabel(),
    t = useCaption()
  const tr = useTranslation()
  const [png, status] = useState({ id: '', busy: false, text: '' })
  const out = j.output && j.status === 'completed'
  const copy = ['preview', 'proxy'].includes(j.kind)
  return (
    <section>
      <div className="engLine">
        <strong>
          {j.projectName && j.projectName + ' / '}
          {j.name}　·　{t(j.kind)}
        </strong>
        <b>
          {t(j.status)} {j.percent !== undefined ? format().percent(j.percent / 100) : ''}
        </b>
      </div>
      <progress aria-label={t(j.status)} max={100} value={j.percent} />
      {j.started && <small>{format().dateTime(j.started)}</small>}
      <small>
        {j.encoder ?? '—'}　/　{j.decoder ?? '—'}　·　{j.frame ?? '—'}
        {j.frames ? ' / ' + j.frames : ''} f　·　{time(j.seconds)} / {time(j.duration)}　·　{j.fps ?? '—'}{' '}
        fps　·　{j.speed ?? '—'}×　·　{fileSize(j.bytes ?? 0)}　·　
        {l(...ui55.common.uiElapsed)}{' '}
        {j.started ? time(((j.finished ?? Date.now()) - j.started) / 1000) : '—'}　·　
        {l(...ui55.common.uiRemaining)} {time(j.eta)}
      </small>
      {j.kind === 'render' && (
        <div className="engLine">
          <strong>
            {j.status === 'completed' ? l(...ui55.engine.uiExportComplete) : t(j.phase ?? j.status)}
          </strong>
          {!!j.segments && (
            <span>
              {j.status === 'running'
                ? tr('locSegment', { current: j.segment ?? 0, total: j.segments })
                : l(...ui55.engine.uiSegment) + ' ' + (j.segment ?? 0) + ' / ' + j.segments}
            </span>
          )}
        </div>
      )}
      {j.output && <small>{j.output}</small>}
      {j.result && (
        <small>
          {j.result.streams
            .map((s) => s.codec + ' ' + (s.width ? s.width + '×' + s.height : s.sample + ' Hz'))
            .join(' · ')}{' '}
          · {time(j.result.duration)}
        </small>
      )}
      {j.kind === 'render' && j.result && j.status === 'completed' && (
        <small>
          {l(...ui55.engine.uiValidated)} · {j.settings.format.toUpperCase()} ·{' '}
          {j.result.streams.some((s) => s.type === 'video') ? j.settings.fps + ' fps · ' : ''}
          {j.finished && j.started && j.duration
            ? l(...ui55.engine.uiAverageSpeed) +
              ' ' +
              ((j.duration * 1000) / Math.max(1, j.finished - j.started)).toFixed(2) +
              '×'
            : ''}
        </small>
      )}
      {j.kind === 'render' && j.report && (
        <details>
          <summary>{l(...ui55.engine.uiViewRenderReport)}</summary>
          <pre>{JSON.stringify(j.report, null, 2)}</pre>
        </details>
      )}
      {j.probe && (
        <small>
          FFprobe · {j.probe.format} · {t(j.probe.mode)} · {time(j.probe.duration)}
        </small>
      )}
      {['quick', 'verify'].includes(j.kind) && j.status === 'completed' && (
        <strong>
          {j.warnings.length ? l(...ui55.common.uiWarning) : l(...ui55.engine.uiPassed)} ·{' '}
          {j.kind === 'quick' ? l(...ui55.engine.uiMetadataOnly) : l(...ui55.engine.uiDecodeCheck)}
        </strong>
      )}
      {j.outputPeak !== undefined && (
        <small>
          {l(...ui55.engine.uiEncodedTruePeak)} · {j.outputPeak.toFixed(1)} dBTP
        </small>
      )}
      {j.outputLoudness && <MeterReport data={j.outputLoudness} />}
      <Issue job={j} />
      <div className="engActions">
        {j.kind === 'render' && (
          <>
            <button
              onClick={() =>
                void request({ op: 'duplicate', id: j.id }).then((r) => {
                  if (r.id) useEngine.setState({ selected: r.id })
                })
              }
            >
              {l(...ui55.engine.uiDuplicateInQueue)}
            </button>
            {j.report && (
              <>
                <button onClick={() => void request({ op: 'reportJSON', id: j.id })}>
                  {l(...ui55.engine.uiReport)} · JSON
                </button>
                <button onClick={() => void request({ op: 'reportText', id: j.id })}>TXT</button>
              </>
            )}
          </>
        )}
        {!done(j.status) && (
          <button onClick={() => void request({ op: 'cancel', id: j.id })}>
            {l(...ui55.engine.uiCancelJob)}
          </button>
        )}
        {['pending', 'queued'].includes(j.status) && (
          <button onClick={() => void request({ op: 'raise', id: j.id })}>
            {l(...ui55.engine.uiMoveToTop)}
          </button>
        )}
        {['failed', 'cancelled'].includes(j.status) && (
          <button onClick={() => void request({ op: 'retry', id: j.id })}>
            {l(...ui55.engine.uiRetryJob)}
          </button>
        )}
        {out && (
          <>
            {!!j.frames &&
              j.kind === 'render' &&
              ['mp4', 'mov', 'mkv', 'webm', 'avi'].includes(j.settings.format) && (
                <>
                  <button
                    data-testid="frames60"
                    disabled={png.busy && png.id !== j.id}
                    onClick={async () => {
                      if (png.busy) {
                        await request({ op: 'stopFrames60', id: j.id })
                        return
                      }
                      status({ id: j.id, busy: true, text: '' })
                      const r = await request({ op: 'frames60', id: j.id })
                      status({
                        id: j.id,
                        busy: false,
                        text: r.saved
                          ? l('PNG sequence verified', 'PNG 시퀀스 검증 완료')
                          : r.issue
                            ? l(
                                'Incomplete. Check free space and any partial frames.',
                                '완료하지 못했습니다. 남은 공간과 부분 출력을 확인하세요.'
                              )
                            : ''
                      })
                    }}
                  >
                    {png.busy
                      ? l('Cancel PNG export', 'PNG 출력 취소')
                      : l('Image sequence from video · PNG', '영상에서 이미지 시퀀스 출력 · PNG')}
                  </button>
                  {png.id === j.id && <small role="status">{png.text}</small>}
                </>
              )}
            <button onClick={() => void request({ op: 'reveal', id: j.id })}>
              {l(...ui55.engine.uiShowInExplorer)}
            </button>
            <button onClick={() => void request({ op: 'play', id: j.id })}>
              {l(...ui55.common.uiOpenFile)}
            </button>
            {copy ? (
              <button disabled={j.session !== session()} onClick={() => remember(j)}>
                {j.active ? l(...ui55.engine.uiUseOriginal) : l(...ui55.engine.uiUseForPreview)}
              </button>
            ) : (
              <button disabled={j.session !== session()} onClick={() => void register(j)}>
                {l(...ui55.engine.uiAddToMediaLibrary)}
              </button>
            )}
          </>
        )}
        {done(j.status) && !j.active && (
          <button onClick={() => void request({ op: 'drop', id: j.id })}>
            {l(...ui55.engine.uiRemoveJob)}
          </button>
        )}
      </div>
    </section>
  )
}
export function ProcessingQueue() {
  const { jobs, paused } = useNative(),
    l = useLabel(),
    t = useCaption()
  const audioCount = useWork((s) => s.rows.length)
  const selected = useEngine((s) => s.selected)
  const list = jobs.filter((j) => j.kind !== 'filmstrip')
  const current = list.find((j) => j.id === selected) ?? list.at(-1)
  return (
    <div className="eng">
      <div className="engActions">
        <button className="primary" onClick={() => converter()}>
          ＋ {l(...ui55.engine.uiAddJob)}
        </button>
        <button onClick={() => void request({ op: 'resume' })}>
          {paused ? l(...ui55.engine.uiResumeQueue) : l(...ui55.engine.uiStartQueue)}
        </button>
        <button disabled={paused} onClick={() => void request({ op: 'pause' })}>
          {l(...ui55.engine.uiPauseNewJobs)}
        </button>
        <button
          onClick={() => {
            for (const x of useWork.getState().rows) x.cancel?.()
            void request({ op: 'stop' })
          }}
        >
          {l(...ui55.engine.uiCancelAll)}
        </button>
        <i />
        <button
          onClick={() => {
            clearWork()
            void request({ op: 'clear' })
          }}
        >
          {l(...ui55.engine.uiClearFinished)}
        </button>
        <button onClick={() => openDialog('mediaEngine')}>{l(...ui55.engine.uiMediaEngine)}</button>
      </div>
      <WorkList />
      <div className="engList">
        {!list.length && !audioCount && <p>{l(...ui55.engine.uiNoJobsYetAddMediaTo)}</p>}
        {list.map((j) => (
          <button
            className="engRow"
            key={j.id}
            data-job={j.id}
            data-status={j.status}
            aria-pressed={j === current}
            onClick={() => useEngine.setState({ selected: j.id })}
          >
            <span>{j.name}</span>
            <span>{t(j.kind)}</span>
            <span>{j.encoder ?? j.settings.format}</span>
            <span>{t(j.status)}</span>
            <progress max={100} value={j.percent ?? 0} />
            <span>{j.speed ?? '—'}×</span>
            <span>{time(j.eta)}</span>
          </button>
        ))}
      </div>
      {current ? <JobDetails j={current} /> : <Issue />}
      <div className="engActions">
        <i />
        <button onClick={() => openDialog(null)}>{l(...ui55.engine.uiContinueEditing)}</button>
      </div>
    </div>
  )
}
export function EngineStatus() {
  const { jobs, paused } = useNative()
  const l = useLabel()
  const list = jobs.filter((j) => !['probe', 'filmstrip'].includes(j.kind))
  if (!list.length) return null
  const n = (...s: string[]) => list.filter((j) => s.includes(j.status)).length
  const active = list.find((x) => x.status === 'running')
  return (
    <button
      className="engStatus"
      onClick={() => openDialog('processingQueue')}
      title={l(...ui55.engine.uiRunningQueuedCompletedFailed)}
    >
      {paused ? 'Ⅱ' : '▷'} {active?.percent != null ? active.percent + '% · ' : ''}
      {n('running', 'preparing', 'validating')}　◷ {n('queued', 'pending')}　✓ {n('completed')}　!{' '}
      {n('failed')}
    </button>
  )
}
export function Information() {
  const l = useLabel(),
    t = useCaption(),
    asset = useEngine((s) => s.asset),
    a = useProjectStore((s) => s.project.mediaAssets.find((x) => x.id === asset))
  const j = useProbe(asset),
    p = j?.probe
  const [tab, select] = useState(0),
    [index, choose] = useState(-1)
  const available =
    p?.streams.filter((s) =>
      tab === 1 || tab === 4
        ? s.type === 'video'
        : tab === 2
          ? s.type === 'audio'
          : tab === 3
            ? s.type === 'subtitle'
            : true
    ) ?? []
  const info = available.find((s) => s.index === index) ?? available[0]
  if (!a) return null
  const streams = a.streams ?? { a: -1, v: -1 }
  const fields = !p
    ? {}
    : !tab
      ? { ...p, streams: p.streams.length }
      : info
        ? { ...info, ...info.details, details: undefined }
        : {}
  return (
    <div className="eng">
      <div className="engActions">
        {[
          l(...ui55.engine.uiGeneral),
          l(...ui55.common.uiVideo),
          l(...ui55.common.uiAudio),
          l(...ui55.common.uiSubtitles),
          l(...ui55.common.uiColor),
          l(...ui55.engine.uiStreams),
          l(...ui55.engine.uiTechnical)
        ].map((name, i) => (
          <button key={i} aria-pressed={tab === i} onClick={() => select(i)}>
            {name}
          </button>
        ))}
      </div>
      <section>
        <strong>
          {a.originalName} · FFprobe {t(j?.status ?? 'checking')}
        </strong>
        {tab > 0 && available.length > 0 && (
          <Pick
            label={l(...ui55.engine.uiStreamIndex)}
            value={info.index}
            list={available.map((s) => s.index)}
            show={(v) => {
              const s = available.find((x) => x.index === v)!
              return '#' + v + ' ' + s.codec + ' ' + s.language + ' ' + s.title
            }}
            on={choose}
          />
        )}
        <Streams
          p={p}
          o={streams}
          set={(s) =>
            modify(
              (pr) => ({
                mediaAssets: pr.mediaAssets.map((x) =>
                  x.id === asset ? { ...x, streams: { ...streams, ...s } } : x
                )
              }),
              { type: 'asset', label: 'engStreams', name: a.name }
            )
          }
        />
        <small>{l(...ui55.engine.uiStreamChoicesApplyToNewClips)}</small>
        <div className="engInfo">
          {Object.entries(fields)
            .filter(([k, v]) => v !== undefined && (tab !== 4 || /color|bits|HDR|pix_fmt/.test(k)))
            .map(([k, v]) => (
              <div className="engLine" key={k}>
                <span>{k}</span>
                <b>{k === 'mode' ? t(String(v)) : String(v ?? '—')}</b>
              </div>
            ))}
        </div>
        <Issue job={j} />
      </section>
      <div className="engActions">
        <button onClick={() => void add('probe', asset)}>{l(...ui55.engine.uiRefreshMetadata)}</button>
        <button onClick={() => void add('deep', asset, { ...defaults(), ...streams })}>{t('deep')}</button>
        <button disabled={!p} onClick={() => void navigator.clipboard.writeText(JSON.stringify(p, null, 2))}>
          {l(...ui55.engine.uiCopyMediaInformation)}
        </button>
        <button disabled={!j || !p} onClick={() => j && void request({ op: 'json', id: j.id, ko: ko() })}>
          {l(...ui55.common.uiExportJSON2)}
        </button>
        <button onClick={() => void media({ op: 'reveal', id: asset })}>
          {l(...ui55.engine.uiShowInExplorer)}
        </button>
        <button className="primary" onClick={() => converter('conversion', asset)}>
          {l(...ui55.engine.uiConvertMedia)}
        </button>
      </div>
    </div>
  )
}
import { defaultsFor } from '../../../../shared/engine'
const defaults = () => defaultsFor('deep')
