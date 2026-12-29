import { useT as useLocaleText } from '../../i18n'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  active,
  sequenceSettings,
  type FrameRate,
  type TimelineClip as Clip
} from '../../../../shared/project'
import { assetUrl } from '../../../../shared/media'
import {
  useSelectionStore,
  useProjectStore as store,
  useTimelineStore,
  openDialog
} from '../../stores/editor'
import { useT, type Key } from '../../i18n'
import { timecode, clamp } from '../../features/time'
import { useDrag } from '../../timeline/drag'
import { useEdit, pickPoint, execute, edit } from '../../timeline/editActions'
import { indexFor } from '../../timeline/placement'
import { edgeFrame } from '../../timeline/trim'
import { bounds, endOf } from '../../timeline/ranges'
import { linkSelection, markDialog, openTimeline, select } from '../../timeline/actions'
import { program } from '../../preview/transport'
import type { Row } from '../../timeline/viewport'
import s from './Edit.module.css'
type Props = { rows: Row[]; px: number; header: number; rate: FrameRate }
export function GapTools() {
  const wide = useEdit((s) => s.wide),
    t = useT()
  return (
    <select
      aria-label={t('gapScope')}
      value={+wide}
      className={s.gapTools}
      onChange={(e) => {
        useEdit.setState({ wide: !!+e.target.value, gap: null })
        e.target.blur()
      }}
    >
      <option value={0}>{t('trackGaps')}</option>
      <option value={1}>{t('commonGaps')}</option>
    </select>
  )
}
function Still({ clip, last = false }: { clip?: Clip; last?: boolean }) {
  const uiText55 = useLocaleText()

  const p = store((s) => s.project),
    t = useT(),
    ref = useRef<HTMLVideoElement>(null)
  const a = p.mediaAssets.find((a) => a.id === clip?.assetId),
    range = clip ? bounds(p, clip) : null
  const seconds =
    clip && range ? (clip.holdSeconds ?? range.start + (last ? clip.durationFrames - 1 : 0) * range.step) : 0
  const url = a ? assetUrl(a.id, a.thumbnailKey) : ''
  const [ready, set] = useState('')
  const key = url + '-' + seconds
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let live = true
    const update = () => {
      if (!live || !el.readyState) return
      const target = Math.min(seconds + 0.0001, el.duration - 0.0001)
      if (Math.abs(el.currentTime - target) > 0.0002) el.currentTime = target
      else if (!el.seeking && el.readyState >= 2) set(key)
    }
    const timer = setTimeout(update, 25)
    el.onloadedmetadata = update
    el.onseeked = update
    el.onloadeddata = update
    return () => {
      live = false
      clearTimeout(timer)
      el.onloadedmetadata = el.onseeked = el.onloadeddata = null
    }
  }, [key, seconds])
  return (
    <div className={s.still}>
      {clip?.type === 'video' && a ? (
        <video
          ref={ref}
          muted
          preload="auto"
          src={url}
          data-ready={ready === key}
          style={{ visibility: ready === key ? 'visible' : 'hidden' }}
        />
      ) : clip?.type === 'image' && a ? (
        <img alt={uiText55('aPreview')} src={url} />
      ) : (
        <span>{clip ? t(clip.type) : '—'}</span>
      )}
      <small>{clip ? clip.name + ' · ' + seconds.toFixed(3) + ' s' : '—'}</small>
    </div>
  )
}
export function EditOverlay({ rows, px, header, rate }: Props) {
  const { points, gap, razor, pointTool } = useEdit(),
    v = useDrag((a) => a.preview)
  const p = store((a) => a.project),
    seq = active(p),
    t = useT()
  if (!points.length && !gap && !razor && !v?.adjust) return null
  const row = (id: string) => rows.find((r) => r.track.id === id)
  const index = indexFor(seq)
  const tc = (n: number) => timecode(n, rate)
  const adj = v?.adjust,
    preview = v?.trim,
    pt = adj?.points[0]
  const c = pt && preview?.changes.get(pt.id)
  const line = razor?.frame ?? (adj ? v?.frame : undefined)
  const replacements = preview?.changes
  const pair: (Clip | undefined)[] = []
  if (c && pt && adj) {
    const original = index.clips.get(c.id)!,
      lane = index.lanes.get(c.trackId)!.items,
      i = lane.indexOf(original)
    const next = (x?: Clip) => (x ? (replacements?.get(x.id) ?? x) : undefined)
    const a = next(lane[i - 1]),
      b = next(lane[i + 1])
    if (adj.kind === 'slip' || adj.kind === 'slide') pair.push(a, c, c, b)
    else if (pt.edge === 'start')
      pair.push(a && (endOf(a) === c.startFrame || adj.kind === 'ripple') ? a : undefined, c)
    else pair.push(c, b && (b.startFrame === endOf(c) || adj.kind === 'ripple') ? b : undefined)
  }
  const mode = adj?.kind ?? pointTool
  const color = v?.error
    ? '#ef5350'
    : razor
      ? '#ff5252'
      : v?.snap
        ? '#39d5f6'
        : { roll: '#39C987', ripple: '#f5ad42', slip: '#A678F0', slide: '#38BCC9', trim: '#f3f4f6' }[mode]
  return (
    <>
      <div className={s.overlay} style={{ left: header, color }}>
        {gap && (
          <div
            data-testid="gap"
            className={s.gap}
            style={{
              left: gap.range[0] * px,
              width: (gap.range[1] - gap.range[0]) * px,
              top: gap.track ? row(gap.track)?.top : 0,
              height: gap.track ? row(gap.track)?.height : '100%'
            }}
          >
            {tc(gap.range[1] - gap.range[0])}
          </div>
        )}
        {points.map((a) => {
          const c = index.clips.get(a.id)
          if (!c) return null
          const r = row(c.trackId)!
          return (
            <b
              data-testid="edit-point"
              key={c.id + a.edge}
              data-edge={a.edge}
              data-roll={pointTool === 'roll'}
              className={s.bracket}
              style={{ left: edgeFrame(c, a.edge) * px, top: r.top + 2, height: r.height - 4 }}
            />
          )
        })}
        {replacements &&
          Array.from(replacements.values()).map((c) => {
            const r = row(c.trackId)!
            return (
              <div
                key={c.id}
                className={s.trim}
                style={{
                  left: c.startFrame * px,
                  top: r.top + 2,
                  height: r.height - 4,
                  width: c.durationFrames * px
                }}
              >
                {mode === 'ripple' ? '↦ ' : ''}
                {c.name} · {tc(c.durationFrames)}
              </div>
            )
          })}
        {line !== undefined && (
          <div className={s.guide} data-testid="edit-guide" style={{ left: line * px }}>
            {razor && (
              <span
                style={{
                  top: row(razor.clip.trackId)?.top,
                  transform: line * px > innerWidth - header - 310 ? 'translateX(-100%)' : ''
                }}
              >
                ✂ {tc(line)} · {tc(line - razor.clip.startFrame)} / {tc(endOf(razor.clip) - line)}
              </span>
            )}
          </div>
        )}
      </div>
      {adj &&
        createPortal(
          <aside className={s.preview} data-testid="trim-preview" style={{ borderColor: color }}>
            <header style={{ color }}>
              {t('trimPreview')} · {t(mode)}{' '}
              {v?.affectedCount !== undefined && ' · ' + t('affectedClips') + ' ' + v.affectedCount}{' '}
              {v?.snap && ' · ' + t(v.snap.kind)} {preview?.limited && ' · ' + t('limitHint')}
            </header>
            {v?.error && <div>{t(v.error)}</div>}
            {c && preview && (
              <>
                <div className={s.pair}>
                  {pair.map((a, i) => (
                    <Still key={i} clip={a} last={i % 2 === 0} />
                  ))}
                </div>
                <div>
                  {tc(preview.pivot)} → {tc(preview.pivot + preview.delta)}　{preview.delta > 0 ? '+' : ''}
                  {preview.delta} f　·　{tc(c.startFrame)} – {tc(endOf(c))}　·　{t('length')}{' '}
                  {tc(c.durationFrames)}
                </div>
                <div>
                  {t('sourceRange')} {c.sourceInFrame} – {c.sourceOutFrame}　·　{t('sourceHandles')}{' '}
                  {preview.handles.left} / {preview.handles.right} f　·　{t('approx')}
                </div>
              </>
            )}
          </aside>,
          document.body
        )}
    </>
  )
}
export function EditMenu() {
  const menu = useEdit((a) => a.menu),
    gap = useEdit((s) => s.gap),
    p = store((s) => s.project),
    t = useT()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menu) return
    function close(e: Event) {
      if (!ref.current?.contains(e.target as Node)) useEdit.setState({ menu: null })
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('blur', close)
    }
  }, [menu])
  if (!menu) return null
  const { edge, clip: c, track, frame, x, y } = menu
  const selected = useSelectionStore.getState().clipIds
  const locked = active(p).tracks.some(
    (a) => a.locked && (a.id === track || a.clips.some((clip) => selected.includes(clip.id)))
  )
  const items: Key[] = edge
    ? ['editPoint', 'roll', 'ripple', 'extendPoint', 'around', 'aroundLoop', 'previewBefore', 'previewAfter']
    : c
      ? [
          'selectClip',
          'rename',
          'clipProperties',
          'revealLibrary',
          'reveal',
          'toggleEnabled',
          'splitHead',
          'trimStart',
          'trimEnd',
          'rippleStart',
          'rippleEnd',
          'clipDuration',
          'hold',
          'removeHold',
          'linkClips',
          'unlinkClips',
          'selectLinked',
          'duplicate',
          'removeClips',
          'rippleDelete',
          'labelColor'
        ]
      : [
          'selectGap',
          'closeGap',
          'closeAllGaps',
          'nextGap',
          'prevGap',
          'addMarker',
          'addVideo',
          'addAudio',
          'timelineSettings'
        ]
  function action(key: Key) {
    useEdit.setState({ menu: null })
    if (key === 'selectClip' && c) return select([c.id])
    if (key === 'rename' || key === 'labelColor') return execute('clipProperties')
    if (key === 'addMarker') {
      program.seek(frame)
      return markDialog()
    }
    if (key === 'addVideo' || key === 'addAudio')
      return openTimeline('addTracks', '', key === 'addAudio' ? 'audio' : 'video')
    if (key === 'timelineSettings') return openDialog(key)
    if (key === 'selectGap' || key === 'editPoint') return
    if (key === 'roll' || key === 'ripple') {
      useTimelineStore.setState({ tool: key })
      if (c && edge) pickPoint({ id: c.id, edge }, false, key)
      return
    }
    if (key === 'linkClips' || key === 'unlinkClips' || key === 'selectLinked') return linkSelection(key)
    if (key === 'splitHead' && c)
      return edit({
        kind: 'split',
        frame: program.get().frame,
        linked: useTimelineStore.getState().linked,
        ids: [c.id]
      })
    execute(key)
  }
  return createPortal(
    <div
      ref={ref}
      className={s.menu}
      role="menu"
      style={{
        left: clamp(x, 5, innerWidth - 247),
        top: clamp(y, 4, Math.max(4, innerHeight - Math.min(innerHeight - 12, items.length * 27 + 22)))
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {gap && !c && <small>{timecode(gap.range[1] - gap.range[0], sequenceSettings(p).frameRate)}</small>}
      {items.map((key) => {
        const blocked =
          locked &&
          ![
            'selectClip',
            'selectLinked',
            'revealLibrary',
            'reveal',
            'editPoint',
            'around',
            'aroundLoop',
            'previewBefore',
            'previewAfter',
            'selectGap',
            'nextGap',
            'prevGap',
            'addMarker',
            'addVideo',
            'addAudio',
            'timelineSettings'
          ].includes(key)
        const disabled =
          blocked ||
          (key === 'linkClips' && selected.length < 2) ||
          (key === 'hold' && (c?.type !== 'video' || !!c.holdMode)) ||
          (key === 'removeHold' && !c?.holdMode) ||
          (['unlinkClips', 'selectLinked'].includes(key) && !c?.linkedGroupId) ||
          (['reveal', 'revealLibrary'].includes(key) && !c?.assetId) ||
          (['selectGap', 'closeGap'].includes(key) && !gap)
        return (
          <button
            role="menuitem"
            key={key}
            title={blocked ? t('trackLocked') : undefined}
            disabled={disabled}
            onClick={() => action(key)}
          >
            {key === 'toggleEnabled' ? (c?.enabled ? '✓ ' : '○ ') + t('enabled') : t(key)}
          </button>
        )
      })}
    </div>,
    document.body
  )
}
