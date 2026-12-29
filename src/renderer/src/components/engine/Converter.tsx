import { ui55 } from '../../i18n/labels'
import { useEffect, useState } from 'react'
import {
  presets,
  operations,
  type Options,
  options,
  type Operation,
  defaultsFor,
  ratio
} from '../../../../shared/engine'
import { fileSize } from '../../../../shared/media'
import { source } from '../../preview/transport'
import { framesToSeconds } from '../../features/time'
import { openDialog, useProjectStore } from '../../stores/editor'
import { add, converter, make, request, useEngine, useNative, useLabel, session } from './state'
import { Num, Pick, Field, SourceCard, Issue, Streams, internal, useCaption } from './Common'
import { Encoding, estimate } from './Encoding'
export function Destination({ o, set }: { o: Options; set: (s: Partial<Options>) => void }) {
  const l = useLabel(),
    { folder } = useNative()
  return (
    <>
      <Field label={l(...ui55.common.uiOutputName)}>
        <input value={o.name} maxLength={150} onChange={(e) => set({ name: e.target.value })} />
      </Field>
      <small>
        {o.name}.{o.format}
      </small>
      <button onClick={() => void request({ op: 'folder' })}>{l(...ui55.engine.uiOutputFolder)}…</button>
      <small>{folder || l(...ui55.engine.uiChooseAFolderFirst)}</small>
      <Pick
        label={l(...ui55.engine.uiNameConflict)}
        value={o.collision}
        list={['rename', 'stop', 'replace'] as const}
        on={(collision) => set({ collision })}
      />
    </>
  )
}
export function useProbe(asset: string) {
  const { caps, jobs } = useNative()
  const current = session()
  const j = jobs.findLast(
    (x) => x.asset === asset && x.session === current && ['probe', 'deep'].includes(x.kind)
  )
  useEffect(() => {
    if (asset && caps.ffprobe && !j) void add('probe', asset)
  }, [asset, caps.ffprobe?.path, j?.id, current])
  return j
}
export function Converter() {
  const l = useLabel(),
    msg = useCaption()
  const { asset, kind } = useEngine()
  const assets = useProjectStore((s) => s.project.mediaAssets)
  const a = assets.find((x) => x.id === asset)
  const { caps: c, folder, paused } = useNative()
  const [o, change] = useState(() => make(kind, a?.originalName ?? 'BARA', a?.streams))
  const [preset, choose] = useState<keyof typeof presets>('full')
  const [busy, wait] = useState(false)
  const set = (s: Partial<Options>) => change((o) => ({ ...o, ...s }))
  const job = useProbe(asset),
    p = job?.probe
  const data = source.get(),
    marks = data.asset?.id === asset
  const switchTo = (k: Operation, id = asset) => {
    const x = assets.find((x) => x.id === id)
    if (x?.type === 'audio' && k === 'conversion') k = 'audio'
    converter(k, id)
    choose('full')
    change(make(k, x?.originalName ?? '', x?.streams))
  }
  if (!a) return <p>{l(...ui55.engine.uiImportMediaToStart)}</p>
  const still = ['frame', 'thumbnail', 'sequence'].includes(kind),
    check = ['deep', 'quick', 'verify'].includes(kind)
  const length = (o.end || p?.duration || a.metadata.duration || 0) - o.start
  const number = Math.min(
    o.count,
    Math.ceil(
      length *
        (o.interval ? 1 / o.interval : ratio(p?.streams.find((x) => x.type === 'video')?.average ?? '') || 30)
    )
  )
  const warn =
    !c.ffmpeg || !c.ffprobe
      ? msg(c.status)
      : !options.safeParse(o).success
        ? msg('invalid')
        : !internal(kind) && !folder
          ? msg('folder')
          : kind === 'sequence' && (!o.end || length <= 0 || o.collision === 'replace')
            ? l(...ui55.engine.uiSetAnEndTimeAndUse)
            : kind === 'audio' && p && !p.streams.some((s) => s.type === 'audio')
              ? msg('noAudio')
              : ''
  async function start(now: boolean) {
    if (!a || busy || warn) return
    wait(true)
    const r = await add(kind, a.id, o, now)
    wait(false)
    if (r.id) {
      useEngine.setState({ selected: r.id })
      openDialog('processingQueue')
    }
  }
  return (
    <div className="eng">
      <div className="engCols">
        <section>
          <h3>{l(...ui55.engine.uiSourceMedia)}</h3>
          <select
            aria-label={l(...ui55.engine.uiSourceMedia)}
            value={asset}
            onChange={(e) => switchTo(kind, e.target.value)}
          >
            {assets.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
          <SourceCard a={a} p={p} />
          <Streams p={p} o={o} set={set} />
          <button onClick={() => converter('probe', a.id)}>{l(...ui55.engine.uiMediaInformation)}</button>
        </section>
        <section>
          <Pick
            label={l(...ui55.common.uiOperation)}
            value={kind}
            list={operations.filter((k) => !['filmstrip', 'probe'].includes(k))}
            on={(k) => switchTo(k)}
          />
          {kind === 'conversion' && (
            <Pick
              label={l(...ui55.common.uiPreset)}
              value={preset}
              list={Object.keys(presets) as (keyof typeof presets)[]}
              show={(v) =>
                ({
                  full: 'YouTube Full HD',
                  uhd: 'YouTube 4K',
                  shorts: 'YouTube Shorts',
                  web: l(...ui55.engine.uiWebOptimized),
                  webm: 'WebM',
                  master: l(...ui55.engine.uiHighQualityEditing),
                  small: l(...ui55.engine.uiSmallFileSize),
                  compatible: l(...ui55.engine.uiPreviewCompatible),
                  original: l(...ui55.engine.uiOriginalResolution),
                  custom: l(...ui55.engine.uiCustom)
                })[v]
              }
              disable={(v) => !c.encoders.includes({ ...defaultsFor('conversion'), ...presets[v] }.video)}
              on={(v) => {
                choose(v)
                if (v !== 'custom') change({ ...make(kind, a.originalName, a.streams), ...presets[v] })
              }}
            />
          )}
          {kind === 'remux' && (
            <Pick
              label={l(...ui55.engine.uiStreams)}
              value={o.incompatible}
              list={['stop', 'exclude', 'convert'] as const}
              on={(incompatible) => set({ incompatible })}
            />
          )}
          {kind === 'audio' && (
            <button onClick={() => set({ format: 'wav', audio: 'pcm_s16le', channels: 1, sample: 16000 })}>
              Whisper · 16 kHz Mono WAV
            </button>
          )}
          {!check && (
            <Encoding
              o={o}
              set={set}
              sound={kind === 'audio'}
              still={still}
              remux={kind === 'remux'}
              proxy={['preview', 'proxy'].includes(kind)}
            />
          )}
          {(still || kind === 'audio' || kind === 'conversion') && (
            <>
              <Num
                label={l(...ui55.engine.uiStartS)}
                value={o.start}
                step={0.001}
                on={(start) => set({ start })}
              />
              {(!still || kind === 'sequence') && (
                <Num
                  label={l(...ui55.engine.uiEndS0Full)}
                  value={o.end}
                  step={0.001}
                  on={(end) => set({ end })}
                />
              )}
              {marks && (
                <div className="engActions">
                  <button onClick={() => set({ start: framesToSeconds(data.frame, data.rate) })}>
                    {l(...ui55.engine.uiCurrentFrame)}
                  </button>
                  <button
                    onClick={() =>
                      set({
                        start: framesToSeconds(data.inFrame ?? 0, data.rate),
                        end:
                          !still || kind === 'sequence'
                            ? framesToSeconds(data.outFrame ?? data.count, data.rate)
                            : 0
                      })
                    }
                  >
                    {still && kind !== 'sequence' ? 'In' : 'In / Out'}
                  </button>
                  {still && (
                    <button
                      onClick={() =>
                        set({ start: framesToSeconds((data.outFrame ?? data.count) - 1, data.rate) })
                      }
                    >
                      Out − 1
                    </button>
                  )}
                </div>
              )}
              {still && (
                <label>
                  <input type="checkbox" checked={o.fast} onChange={(e) => set({ fast: e.target.checked })} />{' '}
                  {l(...ui55.engine.uiFastKeyframeSeekApproximate)}
                </label>
              )}
              {kind === 'sequence' && (
                <>
                  <Num
                    label={l(...ui55.engine.uiIntervalS0EveryFrame)}
                    value={o.interval}
                    step={0.001}
                    on={(interval) => set({ interval })}
                  />
                  <Num
                    label={l(...ui55.engine.uiMaximumImages)}
                    min={1}
                    max={10000}
                    value={o.count}
                    on={(count) => set({ count })}
                  />
                </>
              )}
            </>
          )}
          {check && (
            <p>
              {kind === 'quick'
                ? l(...ui55.engine.uiChecksMetadataOnly)
                : l(...ui55.engine.uiReadsTheFullSourceAndMay)}
            </p>
          )}
        </section>
        <section>
          <h3>{l(...ui55.common.uiOutput)}</h3>
          {internal(kind) ? (
            !check && <small>{l(...ui55.engine.uiManagedCacheOriginalTiming)}</small>
          ) : (
            <Destination o={o} set={set} />
          )}
          {kind === 'conversion' && (
            <>
              <small>
                {l(...ui55.engine.uiEstimatedFileSize)} {estimate(o, length)}
              </small>
              <small>{l(...ui55.engine.uiCfrMayDuplicateOrDropFrames)}</small>
            </>
          )}
          {kind === 'sequence' && (
            <p>
              ≈ {number} {l(...ui55.engine.uiFramesRaw)}{' '}
              {fileSize(
                number *
                  (o.fit === 'original' ? (a.metadata.width ?? o.width) : o.width) *
                  (o.fit === 'original' ? (a.metadata.height ?? o.height) : o.height) *
                  4
              )}
            </p>
          )}
          {kind === 'thumbnail' && (
            <>
              <small>{l(...ui55.engine.uiAtZeroChooseARepresentativeFrame)}</small>
              <div className="engActions">
                {[0, 0.25, 0.5, 0.75, 1].map((n) => (
                  <button
                    key={n}
                    onClick={() =>
                      set({
                        start: Math.max(
                          0,
                          (p?.duration ?? 0) * n - (n === 1 ? 1 / (a.metadata.frameRate ?? 24) : 0)
                        ),
                        fast: n === 0
                      })
                    }
                  >
                    {n * 100}%
                  </button>
                ))}
              </div>
            </>
          )}
          <small>{l(...ui55.engine.uiOriginalMediaStaysUnchanged)}</small>
          {warn && <p className="warn">{warn}</p>}
          <Issue />
        </section>
      </div>
      <div className="engActions">
        <button onClick={() => switchTo(kind)}>{l(...ui55.common.uiReset)}</button>
        <button onClick={() => openDialog(null)}>{l(...ui55.common.uiCancel)}</button>
        <i />
        <button onClick={() => openDialog('processingQueue')}>{l(...ui55.engine.uiProcessingQueue)}</button>
        <button disabled={!!warn || busy} onClick={() => void start(false)}>
          {l(...ui55.engine.uiAddToQueue)}
        </button>
        <button className="primary" disabled={!!warn || busy || paused} onClick={() => void start(true)}>
          {check ? msg(kind) : l(...ui55.engine.uiStartConversion)}
        </button>
      </div>
    </div>
  )
}
