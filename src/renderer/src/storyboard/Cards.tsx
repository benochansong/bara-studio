import { useT as useLocaleText } from '../i18n'
import { useEffect, useState, useRef } from 'react'
import { Clapperboard, Lock, Star } from 'lucide-react'
import { assetUrl } from '../../../shared/media'
import type { Project } from '../../../shared/project'
import { time, toMS, seconds } from '../../../shared/subtitles/timing'
import { locked, narration, type Board, type Scene } from '../../../shared/storyboard/model'
import type { Report } from '../../../shared/storyboard/requirements'
import { ui, choose, safe, operation } from './state'
import { useWord } from './labels'
export function Cards({
  p,
  b,
  r,
  rows,
  width
}: {
  p: Project
  b: Board
  r: Report
  rows: Scene[]
  width: number
}) {
  const uiText55 = useLocaleText()

  const { ids, view, proposal } = ui(),
    w = useWord(),
    ref = useRef<HTMLDivElement>(null),
    [pos, setPos] = useState(0),
    [over, drop] = useState(''),
    [size, resize] = useState([500, 600])
  useEffect(() => {
    const d = ref.current!,
      o = new ResizeObserver(() => resize([d.clientWidth, d.clientHeight]))
    o.observe(d)
    return () => o.disconnect()
  }, [])
  const compact = view === 'Compact',
    grid = compact || view === 'Large',
    columns = grid ? Math.max(1, Math.floor((size[0] - 12) / (width || (compact ? 193 : 296)))) : 1,
    height = grid
      ? compact
        ? 265
        : 336
      : view === 'Table'
        ? 68
        : view === 'List'
          ? 105
          : view === 'Timeline'
            ? 92
            : 154
  const top = Math.max(0, Math.floor(pos / height) - 1),
    count = Math.ceil(size[1] / height) + 3
  useEffect(() => {
    const i = rows.findIndex((v) => v.id === ids[0]),
      el = ref.current!
    if (i < 0) return
    const y = Math.floor(i / columns) * height
    if (y < el.scrollTop || y + height > el.scrollTop + el.clientHeight) el.scrollTop = y
  }, [ids, rows, height, columns])
  const stamp = (f: number) => time(toMS(f, b.rate), '.').slice(0, 12)
  return (
    <div className="sb-grid" ref={ref} onScroll={(e) => setPos(e.currentTarget.scrollTop)}>
      <div style={{ height: Math.ceil(rows.length / columns) * height, position: 'relative' }}>
        {rows.slice(top * columns, (top + count) * columns).map((s, i) => {
          const list = r.byScene.get(s.id)!,
            v = list[0],
            h = v.h,
            m = p.mediaAssets.find((a) => a.id === h.asset),
            chapter = b.chapters.find((c) => c.id === s.chapter)!,
            key = b.chapters.indexOf(chapter) + 1
          return (
            <article
              data-testid="sb-card"
              tabIndex={0}
              key={s.id}
              className={
                (grid ? '' : 'row ') +
                (ids.includes(s.id) ? 'selected ' : '') +
                (over === s.id ? 'over ' : '') +
                view
              }
              style={{
                width: 'calc(' + 100 / columns + '% - 8px)',
                left: ((i % columns) * 100) / columns + '%',
                top: (top + Math.floor(i / columns)) * height,
                height: height - 8
              }}
              draggable={!proposal && !locked(b, s)}
              onDragStart={(e) => e.dataTransfer.setData('text/x-bara-scene', s.id)}
              onDragOver={(e) => {
                e.preventDefault()
                drop(s.id)
              }}
              onDragLeave={() => drop('')}
              onDrop={(e) => {
                drop('')
                const id = e.dataTransfer.getData('text/x-bara-scene')
                if (!proposal && id) {
                  choose(id)
                  safe(() => operation('Move', v.number))
                }
              }}
              onClick={(e) => choose(s.id, e.ctrlKey || e.shiftKey)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.ctrlKey) choose(s.id)
              }}
            >
              <div className="sb-art" style={{ height: grid ? (compact ? 87 : 148) : '100%' }}>
                {m?.thumbnailKey && v.ready ? (
                  <img
                    alt={uiText55('aPreview')}
                    loading="lazy"
                    src={assetUrl(m.id, m.thumbnailKey, 'thumb')}
                  />
                ) : (
                  <>
                    <Clapperboard size={20} />
                    <small>{w(h.visual)}</small>
                  </>
                )}
                <span>{seconds(s.end - s.start, b.rate).toFixed(1)}s</span>
              </div>
              <div className="sb-copy">
                <small>
                  {key} / {String(v.number + 1).padStart(3, '0')} {locked(b, s) && <Lock size={11} />}{' '}
                  {s.star && <Star size={11} />} · {stamp(s.start)} – {stamp(s.end)}
                </small>
                <b>
                  {view === 'Chapter' ? chapter.title + ' · ' : ''}
                  {s.title}
                </b>
                <p>{narration(r.map, s)}</p>
                <small>
                  {w(h.camera)} · {w(h.motion)} · {w(h.transition)}
                </small>
                {view === 'Timeline' && <progress max={b.total} value={s.end} />}
                <div className={list.every((x) => x.ready) ? 'ready' : 'needed'}>
                  {w(list.find((x) => !x.ready)?.status ?? v.status)} · {w(h.review)} · {s.shots.length} ◫
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
