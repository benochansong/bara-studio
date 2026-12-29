import { useT as useLocaleText } from '../../i18n'
import { format as format55 } from '../../i18n/runtime'
import {
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  type ReactNode,
  type MouseEvent,
  type KeyboardEvent
} from 'react'
import { Image, FileVideo, AudioLines, Captions, Star, AlertTriangle } from 'lucide-react'
import { assetUrl, duration, fileSize } from '../../../../shared/media'
import type { MediaAsset } from '../../../../shared/project'
import { useT } from '../../i18n'
import { useProjectStore } from '../../stores/editor'
import { columns, selectIds, visibleRange, type Column } from '../../features/library'
import { openSource, prioritize, selectAssets, useLibrary, useProcessing } from '../../features/media'
import { beginMedia, libraryOrder } from '../../timeline/drag'
import s from './Media.module.css'
const icons = { video: FileVideo, image: Image, audio: AudioLines, subtitle: Captions }
function Thumb({ a, offline }: { a: MediaAsset; offline: boolean }) {
  const uiText55 = useLocaleText()

  const Icon = icons[a.type]
  const fit = useLibrary((s) => s.fit)
  const version = useLibrary((s) => s.version)
  const state = useProcessing((s) => s.tasks[a.id])
  const [failed, fail] = useState(-1)
  useEffect(() => {
    prioritize(a.id, true)
    return () => prioritize(a.id, false)
  }, [a.id])
  const can =
    !offline &&
    a.thumbnailKey &&
    ['video', 'image'].includes(a.type) &&
    a.preview === 'supported' &&
    state === 'ready' &&
    failed !== version
  return (
    <div className={s.thumb}>
      {can ? (
        <img
          alt={uiText55('aPreview')}
          src={assetUrl(a.id, a.thumbnailKey, 'thumb')}
          draggable={false}
          loading="lazy"
          onError={() => fail(version)}
          style={{ objectFit: fit }}
        />
      ) : (
        <Icon size={26} />
      )}
      {a.metadata.duration !== null && <time>{duration(a.metadata.duration)}</time>}
      {offline && <AlertTriangle className="warn" />}
      {a.favorite && <Star size={13} fill="#ffce62" color="#ffce62" />}
    </div>
  )
}
interface Props {
  files: MediaAsset[]
  grid: boolean
  size: number
  sort: Column
  descending: boolean
  onSort: (c: Column) => void
  context: (e: MouseEvent, a: MediaAsset) => void
  empty: ReactNode
}
export function VirtualMedia({ files, grid, size, sort, descending, onSort, context, empty }: Props) {
  const t = useT(),
    ref = useRef<HTMLDivElement>(null)
  const [box, set] = useState({ width: 0, height: 0, top: 0 })
  const [widths, resize] = useState([200, 90, 95, 112, 92, 92, 124, 150, 350])
  const selected = useLibrary((s) => s.selected),
    anchor = useLibrary((s) => s.anchor)
  const offline = useProjectStore((s) => s.offline)
  const processing = useProcessing((s) => s.tasks)
  const count = grid ? Math.max(1, Math.floor((box.width - 10) / (size + 8))) : 1
  const step = grid ? Math.floor(Math.min(size, box.width - 16) * 0.5625) + 53 : 38
  const range = visibleRange(files.length, count, step, box.top, box.height)
  useLayoutEffect(() => {
    const el = ref.current!
    const observer = new ResizeObserver(() =>
      set((b) => ({ ...b, width: el.clientWidth, height: el.clientHeight }))
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const ids = () => files.map((a) => a.id)
  function choose(id: string, ctrl: boolean, shift: boolean) {
    selectAssets(selectIds(ids(), selected, id, anchor, ctrl, shift), shift ? anchor : id)
  }
  function arrow(e: KeyboardEvent) {
    const move: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: count, ArrowUp: -count }
    if (!move[e.key] || !files.length) return
    e.preventDefault()
    e.stopPropagation()
    const next = Math.max(
      0,
      Math.min(files.length - 1, files.findIndex((a) => a.id === selected.at(-1)) + move[e.key])
    )
    choose(files[next].id, false, e.shiftKey)
    const y = Math.floor(next / count) * step
    if (y < box.top || y + step > box.top + box.height)
      ref.current!.scrollTop = Math.max(0, y - box.height / 2)
  }
  const template = widths.map((w) => w + 'px').join(' ')
  return (
    <div
      ref={ref}
      className={s.viewport}
      tabIndex={0}
      onKeyDown={arrow}
      data-testid="media-viewport"
      onScroll={(e) => {
        const top = e.currentTarget.scrollTop
        set((b) => ({ ...b, top }))
      }}
    >
      {!files.length ? (
        empty
      ) : (
        <div
          style={{ width: grid ? '100%' : widths.reduce((n, w) => n + w, 0) }}
          onClick={(e) => {
            if (e.target === e.currentTarget) selectAssets([])
          }}
        >
          {!grid && (
            <div className={s.columns} style={{ gridTemplateColumns: template }}>
              {columns.map((c, i) => (
                <div key={c}>
                  <button onClick={() => onSort(c)}>
                    {t(c)} {sort === c ? (descending ? '↓' : '↑') : ''}
                  </button>
                  <i
                    role="separator"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId)
                    }}
                    onPointerMove={(e) => {
                      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
                      resize((w) => w.map((v, k) => (k === i ? Math.max(72, v + e.movementX) : v)))
                    }}
                  />
                </div>
              ))}
            </div>
          )}
          <div data-testid="virtual" style={{ height: range.height, position: 'relative' }}>
            {files.slice(range.start, range.end).map((a, n) => {
              const i = range.start + n,
                m = a.metadata,
                off = offline.includes(a.id),
                Icon = icons[a.type]
              const state = off
                ? t('offline')
                : a.preview === 'unsupported'
                  ? t(a.type === 'image' ? 'previewLimited' : 'codecError')
                  : processing[a.id] === 'analyzing'
                    ? t('analyzing')
                    : processing[a.id] === 'pending'
                      ? t('waiting')
                      : t('online')
              const badge = a.labelColor !== 'none' ? a.labelColor : undefined
              return (
                <button
                  data-asset={a.id}
                  draggable
                  onDragStart={(e) => beginMedia(e, libraryOrder(a.id, ids()))}
                  key={a.id}
                  aria-label={a.name}
                  aria-pressed={selected.includes(a.id)}
                  data-tip={a.name + ' · ' + state}
                  className={grid ? s.tile : s.row}
                  style={{
                    top: Math.floor(i / count) * step,
                    left: ((i % count) * 100) / count + '%',
                    width: 100 / count + '%',
                    height: step,
                    gridTemplateColumns: grid ? undefined : template
                  }}
                  onClick={(e) => choose(a.id, e.ctrlKey, e.shiftKey)}
                  onDoubleClick={() => openSource(a.id)}
                  onContextMenu={(e) => {
                    if (!selected.includes(a.id)) choose(a.id, false, false)
                    context(e, a)
                  }}
                >
                  {grid ? (
                    <>
                      <Thumb a={a} offline={off} />
                      <span className={s.filename}>
                        <Icon size={13} />
                        <span>{a.name}</span>
                        {badge && <b style={{ background: badge }} />}
                      </span>
                      {(off || a.preview === 'unsupported') && <small className="warn">{state}</small>}
                    </>
                  ) : (
                    <>
                      <span className={s.filename}>
                        <Icon size={15} />
                        <span>{a.name}</span>
                        {badge && <b style={{ background: badge }} />}
                      </span>
                      <span>{t(a.type)}</span>
                      <span>{duration(m.duration)}</span>
                      <span>{m.width ? m.width + ' × ' + m.height : '—'}</span>
                      <span>{m.frameRate ?? '—'}</span>
                      <span>{fileSize(a.bytes)}</span>
                      <span>{state}</span>
                      <span>{a.importedAt ? format55().dateTime(a.importedAt, 'date') : '—'}</span>
                      <span>{a.absolutePath}</span>
                    </>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
