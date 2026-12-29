import { ProxyBadge } from '../../proxy/Controls'
import { Meter as PerformanceMeter } from '../../performance/Monitor'
import { useSync } from '../../sync/state'
import { useSub } from '../../subtitles/state'
import { Overlay as GradeOverlay } from '../../color/Scopes'
import { useColor } from '../../color/state'
import { Safe } from '../../subtitles/Safe'
import { TitleOverlay } from '../../titles/Overlay'
import { useTitles } from '../../titles/state'
import { useFX } from '../../transitions/state'
import { CameraOverlay } from '../../camera/Overlay'
import { useCamera } from '../../camera/state'
import { useRef, useState, useLayoutEffect, useEffect } from 'react'
import { CanvasTools, TransformBar } from '../../transform/Canvas'
import { execute } from '../../timeline/editActions'
import { Snowflake, Monitor as MonitorIcon, Film, Music, PanelsTopLeft } from 'lucide-react'
import { active, sequenceSettings } from '../../../../shared/project'
import { useLibrary, media, relink, selectAssets, showMediaDialog } from '../../features/media'
import { commands } from '../../features/commands'
import { clamp, fps, timecode } from '../../features/time'
import { useWorkspaceStore, useProjectStore, frameLimit } from '../../stores/editor'
import { useLayoutStore, usePreferencesStore } from '../../stores/preferences'
import { useT } from '../../i18n'
import { program, source } from '../../preview/transport'
import { usePanel } from '../../library/panel'
import { SequenceProvider, SourceProvider } from '../../preview/provider'
import { PreviewEngine, sourceInfo } from '../../preview/engine'
import { CanvasRenderer } from '../../preview/render'
import { anchored, defaults, engines, scaleFor, useGuides, useStats, views } from '../../preview/view'
import { addMedia } from '../../timeline/actions'
import { beginMedia } from '../../timeline/drag'
import { Video, AudioLines, Combine, ListPlus } from 'lucide-react'
import { Subtitles } from './Source'
import { Button, Empty } from '../common/UI'
import { Quality } from './Settings'
import { Controls, Scrubber, type Props } from './Controls'
import { Guides, Stats, Meter } from './Overlay'
import s from './Monitor.module.css'
export { Quality } from './Settings'

function Zoom({ p }: Props) {
  const t = useT(),
    store = views[p.id],
    zoom = store((a) => a.zoom)
  return (
    <select
      aria-label={t('zoom')}
      value={zoom}
      data-tip={t('zoom')}
      onChange={(e) => {
        store.setState({ ...defaults, zoom: +e.target.value })
        e.currentTarget.blur()
      }}
    >
      {[...new Set([0, -1, 10, 25, 50, 75, 100, 150, 200, 300, 400, 800, zoom])].map((n) => (
        <option key={n} value={n}>
          {n === 0 ? t('fit') : n < 0 ? t('fillView') : n + '%'}
        </option>
      ))}
    </select>
  )
}
function Info({ p }: Props) {
  const t = useT(),
    sound = p.use((x) => x.hasAudio),
    a = p.use((x) => x.asset),
    count = p.use((x) => x.count),
    rate = p.use((x) => x.rate),
    drop = usePreferencesStore((x) => x.drop)
  const w = p.use((x) => x.width),
    h = p.use((x) => x.height),
    d = p.use((x) => x.divisor)
  const phase = p.use((x) => x.phase),
    notice = p.use((x) => x.notice),
    speed = p.use((x) => x.speed),
    reverse = p.use((x) => x.reverse)
  const warn =
    notice ??
    (reverse
      ? 'reverseHint'
      : phase === 'buffering'
        ? 'buffering'
        : phase === 'loading'
          ? 'loadingFrame'
          : phase === 'seeking'
            ? 'seeking'
            : speed === 4
              ? 'fastAudio'
              : a?.type === 'video'
                ? a.metadata.variableFrameRate
                  ? 'vfr'
                  : !a.metadata.frameRate
                    ? 'uncertainFPS'
                    : a.metadata.hasAudio === false && !sound
                      ? 'noSound'
                      : 'approx'
                : null)
  useEffect(() => {
    if (notice) {
      const id = window.setTimeout(() => p.set({ notice: null }), 3500)
      return () => clearTimeout(id)
    }
  }, [notice, p])
  const info = [
    a?.name,
    a ? t(a.type) : '',
    w ? w + ' × ' + h : '',
    +fps(rate).toFixed(3) + ' fps',
    timecode(count, rate, drop),
    d > 1 ? '1/' + d : '',
    a?.metadata.hasAudio === false && !sound ? t('noSound') : ''
  ]
    .filter(Boolean)
    .join('  ·  ')
  return (
    <div
      className={s.info}
      data-tip={[a?.absolutePath, info, a?.type === 'video' ? t('approx') : null]
        .filter(Boolean)
        .join('  ·  ')}
    >
      <span>{info}</span>
      {warn && <small>{t(warn)}</small>}
    </div>
  )
}
function Failure({ p }: Props) {
  const a = p.use((x) => x.asset),
    error = p.use((x) => x.error)
  if (!error) return null
  return (
    <div className={s.message}>
      <Empty icon={null} title={error}>
        {a && <p>{a.absolutePath}</p>}
        <div className="inline">
          <Button
            label="retryPreview"
            onClick={() => {
              p.set((x) => ({ retry: x.retry + 1 }))
              if (a)
                void media({ op: 'check', id: a.id }).then((r) => {
                  if (!r.issue)
                    useProjectStore.setState((x) => ({ offline: x.offline.filter((id) => id !== a.id) }))
                })
            }}
          />
          {a && (
            <>
              <Button label="relink" onClick={() => relink(a)} />
              <Button label="reveal" onClick={() => media({ op: 'reveal', id: a.id })} />
              <Button
                label="properties"
                onClick={() => {
                  selectAssets([a.id])
                  showMediaDialog('properties')
                }}
              />
            </>
          )}
        </div>
      </Empty>
    </div>
  )
}
export function Stage({ p }: Props) {
  const isSource = p === source,
    t = useT(),
    store = views[p.id],
    view = store()
  const id = useLibrary((a) => (isSource ? a.sourceId : null))
  const asset = useProjectStore((a) => (id ? (a.project.mediaAssets.find((m) => m.id === id) ?? null) : null))
  const projectId = useProjectStore((a) => a.project.id)
  const settings = useProjectStore((a) => (isSource ? a.project.settings : sequenceSettings(a.project)))
  const seq = useProjectStore((a) => (isSource ? null : active(a.project)))
  const assets = useProjectStore((a) =>
    isSource || !seq?.tracks.some((t) => t.clips.length) ? null : a.project.mediaAssets
  )
  const offline = useProjectStore((a) => a.offline)
  const canvas = useRef<HTMLCanvasElement>(null),
    host = useRef<HTMLDivElement>(null),
    box = useRef<HTMLDivElement>(null)
  const [size, measure] = useState([1, 1])
  const width = p.use((a) => a.width) || settings.width,
    height = p.use((a) => a.height) || settings.height
  const error = p.use((a) => a.error),
    stats = useStats((a) => a.shown),
    g = useGuides()
  const playingAudio = p.use(
    (a) => a.hasAudio !== false && !!a.asset && ['video', 'audio'].includes(a.asset.type)
  )
  const dpr = devicePixelRatio * (Number(document.getElementById('studio')?.style.zoom) || 1)
  const scale = scaleFor(view.zoom, size[0], size[1], width, height, dpr)
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width && height) measure([width, height])
    })
    ob.observe(box.current!)
    return () => ob.disconnect()
  }, [])
  const fxPreview = useFX((s) => (isSource || s.compare ? undefined : s.preview))
  const cameraDraft = useCamera((s) => (isSource ? undefined : s.preview))
  const titlePreview = useTitles((s) => (isSource ? undefined : s.preview))
  const subtitlePreview = useSub((s) => (isSource ? undefined : s.preview))
  const audioSpace = useWorkspaceStore((s) => s.space === 'audio') && !isSource
  const grading = useWorkspaceStore((s) => s.space === 'grading') && !isSource
  const colorPreview = useColor((s) => (grading ? s.preview : undefined))
  const colors = useProjectStore((s) => (isSource ? undefined : s.project.colors?.luts))
  const audioDraft = usePanel((s) => (audioSpace ? s.draft : undefined))
  const syncPreview = useSync((s) => (isSource ? undefined : s.preview))
  const cameraPreview =
    syncPreview ?? audioDraft ?? colorPreview ?? subtitlePreview ?? fxPreview ?? titlePreview ?? cameraDraft
  const seqId = seq?.id
  const last = useRef<{ tracks: unknown; assets: unknown; preview?: unknown } | null>(null)
  useLayoutEffect(() => {
    const project = useProjectStore.getState().project
    last.current = { tracks: active(project), assets: project.mediaAssets }
    const changed = isSource ? p.get().asset?.id !== asset?.id : !p.get().count
    if (changed) store.setState(defaults)
    if (isSource) {
      const info = sourceInfo(asset, project)
      p.configure(
        asset,
        info.count,
        info.rate,
        asset?.metadata.width ?? 0,
        asset?.metadata.height ?? 0,
        changed
      )
    } else
      p.configure(null, frameLimit(project), settings.frameRate, settings.width, settings.height, changed)
    const engine = new PreviewEngine(
      p,
      isSource ? new SourceProvider(asset) : new SequenceProvider(project, audioSpace),
      new CanvasRenderer(canvas.current!, grading),
      host.current!,
      new Set(offline),
      settings
    )
    engines.set(p.id, engine)
    return () => {
      engine.dispose()
      engines.delete(p.id)
    }
  }, [p, store, asset, offline, projectId, settings, seqId, isSource, grading, colors, audioSpace])
  useLayoutEffect(() => {
    if (
      isSource ||
      !seq ||
      (last.current?.tracks === seq &&
        last.current.preview === cameraPreview &&
        (!assets || last.current.assets === assets))
    )
      return
    last.current = { tracks: seq, assets, preview: cameraPreview }
    const project = useProjectStore.getState().project
    engines
      .get(p.id)
      ?.update(
        new SequenceProvider(cameraPreview ?? project, audioSpace),
        frameLimit(cameraPreview ?? project)
      )
  }, [seq, assets, isSource, p, cameraPreview, audioSpace])
  const audio = isSource && asset?.type === 'audio',
    sub = asset?.type === 'subtitle'
  return (
    <div
      className={s.view}
      ref={box}
      onDoubleClick={(e) => {
        if (!(e.target as Element).closest('input,button,select')) commands.fullscreenPreview?.()
      }}
      onWheel={(e) => {
        if (sub || audio || !scale) return
        const el = e.currentTarget,
          r = el.getBoundingClientRect(),
          z = r.width / el.offsetWidth
        store.setState(
          anchored(
            scale,
            dpr,
            e.deltaY,
            view.x,
            view.y,
            (e.clientX - r.left - r.width / 2) / z,
            (e.clientY - r.top - r.height / 2) / z
          )
        )
      }}
      onPointerDown={(e) => {
        if (!sub && !error && (e.button === 1 || e.button === 0))
          e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId))
          store.setState((a) => ({ x: a.x + e.movementX / dpr, y: a.y + e.movementY / dpr }))
      }}
    >
      <div
        className={s.canvas}
        data-testid={isSource ? 'source-canvas' : 'canvas'}
        data-grid={isSource && g.checker}
        style={{
          width: width * scale,
          height: height * scale,
          transform: 'translate(' + view.x + 'px,' + view.y + 'px)',
          backgroundColor: g.monitorBg
        }}
      >
        <div ref={host} className={s.decode} />
        <canvas ref={canvas} />
        {!sub && !audio && !error && (!isSource || asset) && <Guides p={p} />}
      </div>
      {!isSource && <PerformanceMeter />}
      {!isSource && <ProxyBadge />}
      {grading && !error && <GradeOverlay scale={scale} x={view.x} y={view.y} />}
      {!isSource && !error && <Safe scale={scale} x={view.x} y={view.y} />}
      {!isSource && !error && <TitleOverlay scale={scale} x={view.x} y={view.y} />}
      {!isSource && !error && seq?.tracks.some((t) => t.kind === 'video' && t.clips.length > 0) && (
        <>
          <CanvasTools scale={scale} x={view.x} y={view.y} />
          <CameraOverlay scale={scale} x={view.x} y={view.y} />
        </>
      )}
      {!error && isSource && !asset && <Empty icon={<Film />} title="noSource" />}
      {!error && asset && sub && <Subtitles asset={asset} key={asset.id} />}
      {audio && !error && (
        <div className={s.music}>
          <Music size={42} />
          <strong>{asset.name}</strong>
          <span>
            {asset.metadata.codec} · {asset.metadata.sampleRate ?? '—'} Hz
          </span>
        </div>
      )}
      {!isSource && !titlePreview && seq && !seq.tracks.some((track) => track.clips.length) && (
        <div className={s.empty}>
          <Film size={24} />
          {t('noMedia')}
        </div>
      )}

      {error && <Failure p={p} />}
      {stats && <Stats p={p} />}
      {playingAudio && !error && <Meter p={p} />}
    </div>
  )
}
function Pane({ p, visible, activePane }: { p: Props['p']; visible: boolean; activePane: boolean }) {
  const t = useT(),
    scrub = p.use((a) => !!a.count && !a.error && (p === program || a.asset?.type !== 'image'))
  const activate = () => {
    if (!activePane) useLibrary.setState({ source: p === source })
  }
  return (
    <div
      id={p.id + '-monitor'}
      aria-label={t(p === source ? 'sourceMonitor' : 'programMonitor')}
      className={s.pane}
      data-active={activePane}
      style={{ display: visible ? 'flex' : 'none' }}
      tabIndex={0}
      onPointerDownCapture={activate}
      onFocusCapture={activate}
    >
      <Stage p={p} />
      <div className={s.bottom}>
        <Info p={p} />
        {scrub && <Scrubber p={p} />}
        <Controls p={p} />
      </div>
    </div>
  )
}
export function Monitor() {
  const t = useT(),
    isSource = useLibrary((x) => x.source),
    full = useWorkspaceStore((x) => x.fullscreenPreview),
    edit = useWorkspaceStore((x) => x.space === 'edit')
  const { monitorMode, split } = useLayoutStore(),
    mode = full || !edit ? 'single' : monitorMode
  const [hide, setHide] = useState(false),
    timer = useRef(0)
  const player = isSource ? source : program
  const add = source.use((a) => (a.count && !a.error ? a.asset?.id : null))
  const asset = source.use((s) => s.asset)
  const stacked = mode === 'stacked',
    dual = mode !== 'single'
  function wake() {
    clearTimeout(timer.current)
    setHide(false)
    if (full) timer.current = window.setTimeout(() => setHide(true), 2400)
  }
  useEffect(() => {
    wake()
    return () => clearTimeout(timer.current)
  }, [full])
  return (
    <section
      className={s.monitor}
      data-full={full}
      data-hide={hide && full}
      data-mode={mode}
      onPointerMove={wake}
      onPointerDown={wake}
    >
      <div className={'panelHeading ' + s.heading}>
        <MonitorIcon />
        <Button label="source" active={isSource} onClick={() => useLibrary.setState({ source: true })} />
        <Button label="program" active={!isSource} onClick={() => useLibrary.setState({ source: false })} />
        {edit && !isSource && !full && <TransformBar />}
        {isSource && add && !full && (
          <Button label="addTimeline" onClick={() => addMedia([add])}>
            <ListPlus />
          </Button>
        )}
        {isSource &&
          add &&
          !full &&
          asset &&
          asset.type !== 'subtitle' &&
          (['bothAV', 'videoOnly', 'audioOnly'] as const).map((mode, i) => {
            if (
              (mode === 'audioOnly' && asset.type !== 'audio' && asset.metadata.hasAudio !== true) ||
              (mode === 'videoOnly' && asset.type === 'audio') ||
              (mode === 'bothAV' && (asset.type !== 'video' || asset.metadata.hasAudio !== true))
            )
              return null
            const Icon = [Combine, Video, AudioLines][i],
              label = t((['dragAV', 'dragVideo', 'dragAudio'] as const)[i])
            return (
              <button
                draggable
                key={mode}
                data-source={mode}
                aria-label={label}
                data-tip={label}
                style={{ cursor: 'grab', padding: 4 }}
                onDragStart={(e) => beginMedia(e, [add], mode, true)}
                onClick={() => addMedia([add], mode)}
              >
                <Icon size={15} />
              </button>
            )
          })}
        <span className="spacer" />
        {edit && !full && (
          <label data-tip={t('monitorMode')} className={s.mode}>
            <PanelsTopLeft />
            <select
              aria-label={t('monitorMode')}
              value={mode}
              onChange={(e) => {
                useLayoutStore.setState({ monitorMode: e.target.value as typeof mode })
                e.currentTarget.blur()
              }}
            >
              {(['single', 'dual', 'stacked'] as const).map((k) => (
                <option value={k} key={k}>
                  {t(k)}
                </option>
              ))}
            </select>
          </label>
        )}
        {!isSource && edit && !full && (
          <Button label="freeze" onClick={() => execute('hold')}>
            <Snowflake />
          </Button>
        )}
        <Quality />
        <Zoom p={player} />
      </div>
      <div
        className={s.panes}
        style={{
          gridTemplateColumns: mode === 'dual' ? split + 'fr 5px ' + (100 - split) + 'fr' : 'minmax(0,1fr)',
          gridTemplateRows: stacked ? split + 'fr 5px ' + (100 - split) + 'fr' : 'minmax(0,1fr)'
        }}
      >
        <Pane p={source} visible={dual || isSource} activePane={isSource} />
        {dual && (
          <div
            role="separator"
            aria-label={t('resize')}
            className={'split ' + (stacked ? 'row' : '')}
            onDoubleClick={() => useLayoutStore.setState({ split: 50 })}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
              const r = e.currentTarget.parentElement!.getBoundingClientRect()
              useLayoutStore.setState({
                split: clamp(
                  Math.round(
                    100 * (stacked ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width)
                  ),
                  25,
                  75
                )
              })
            }}
          />
        )}
        <Pane p={program} visible={dual || !isSource} activePane={!isSource} />
      </div>
    </section>
  )
}
