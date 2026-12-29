import { matches as searchBy } from '../i18n/search'
import { ui55 } from '../i18n/labels'
import { useRef, useState, useEffect, useMemo } from 'react'
import { Star, Type, MousePointer2 } from 'lucide-react'
import { catalog, template } from '../../../shared/titles/templates'
import { action, names, korean } from '../../../shared/titles/motion'
import { TitleRenderer } from '../../../shared/titles/renderer'
import { titleClip } from '../../../shared/titles/plan'
import type { Face } from '../../../shared/titles/model'
import type { TimelineTrack } from '../../../shared/project'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { add, set, show, rate, get, save, useTitles, prefs, chosen, update, warn } from './state'
import { face } from '../../../shared/titles/model'
import css from './titles.module.css'
const make = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
function Preview({ f }: { f: Face }) {
  const ref = useRef<HTMLCanvasElement>(null),
    [hover, play] = useState(false),
    [visible, see] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([r]) => see(r.isIntersecting))
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!visible) return
    const ctx = ref.current!.getContext('2d')!,
      renderer = new TitleRenderer(make)
    const start = performance.now(),
      clip = titleClip(f, 'V4', 0, 100)
    const paint = () => {
      const gradient = ctx.createLinearGradient(0, 0, 320, 180)
      gradient.addColorStop(0, '#344967')
      gradient.addColorStop(1, '#101823')
      ctx.fillStyle = gradient
      ctx.fillRect(0, 0, 320, 180)
      renderer.draw(
        ctx,
        clip,
        { width: 320, height: 180 },
        hover ? Math.floor((performance.now() - start) * 0.03) % 100 : 60,
        30,
        new Map()
      )
    }
    paint()
    const id = hover ? setInterval(paint, 65) : undefined
    return () => {
      clearInterval(id)
      renderer.dispose()
    }
  }, [visible, hover, f])
  return (
    <canvas
      width={320}
      height={180}
      ref={ref}
      onMouseEnter={() => play(true)}
      onMouseLeave={() => play(false)}
    />
  )
}
export function DropArea({ track, px }: { track: TimelineTrack; px: number }) {
  const drag = useTitles((s) => s.drag)
  return !drag ? null : (
    <div
      data-title-target={track.id}
      className={css.drop}
      style={{ backgroundColor: track.locked ? '#a91a2d55' : '#4285ff4d' }}
      onDragOver={(e) => {
        e.stopPropagation()
        e.preventDefault()
      }}
      onDrop={(e) => {
        e.stopPropagation()
        e.preventDefault()
        const r = e.currentTarget.getBoundingClientRect()
        const n = Math.max(0, Math.round(((e.clientX - r.left) * e.currentTarget.offsetWidth) / r.width / px))
        add(drag, n, track.id)
        set({ drag: undefined })
      }}
    />
  )
}
export function TitleLibrary() {
  const l = useLabel(),
    [cat, category] = useState(0),
    [search, query] = useState('')
  const p = useProjectStore((s) => s.project),
    kit = prefs(p),
    favorites = useTitles((s) => s.favorites),
    recent = useTitles((s) => s.recent),
    tool = useTitles((s) => s.tool)
  const labels = l(
    'All templates|Basic text|YouTube|Economy & news|Ranking graphics|Lower thirds|Cinematic|Information cards|Shorts|Number graphics|Callouts|Text animation|Favorites|Recently used|Custom templates',
    '전체 템플릿|기본 텍스트|유튜브|경제 및 뉴스|순위 그래픽|하단 자막|시네마틱|정보 카드|쇼츠|숫자 그래픽|설명선|텍스트 애니메이션|즐겨찾기|최근 사용|사용자 템플릿'
  ).split('|')
  const ko = l('en', 'ko') === 'ko'
  const list = useMemo(() => {
    const rows: { f: Face; label: string; alias: string; animation?: number }[] = []
    if (cat === 14)
      return kit.saved.map(({ text, name }) => ({ f: text, label: name, alias: name, animation: undefined }))
    if (cat === 11) {
      names.forEach((name, i) => {
        const f = template(1, ko ? '글자 • BARA' : 'Bara Studio')
        f.design.entrance = action(i + 1)
        rows.push({ f, label: ko ? korean[i] : name, alias: name + korean[i], animation: i + 1 })
      })
      return rows
    }
    const filtered = cat === 13 ? recent.flatMap((n) => catalog[+n - 1] ?? []) : catalog
    for (const v of filtered) {
      if (cat && cat <= 8 && Math.floor((v.id - 1) / 10) !== cat - 1) continue
      if (cat === 12 && !favorites.includes(String(v.id))) continue
      const f = template(v.id, ko ? v.ko : v.name, rate())
      if (cat === 9 && !f.design.counter) continue
      if (cat === 10) {
        if (v.id !== 66) continue
        f.design.graphic.kind = 'callout'
        f.design.box.w = 0.44
        f.design.box.x = 0.32
        f.design.box.y = 0.3
      }
      rows.push({ f, label: ko ? v.ko : v.name, alias: v.name + v.ko })
    }
    return rows
  }, [ko, cat, recent, favorites, kit.saved])
  return (
    <div className={css.library} data-titles="">
      <div className={css.row}>
        <button className={css.primary} onClick={() => add(undefined, undefined, undefined, true)}>
          <Type size={13} />
          {l(...ui55.titles.uiAddText)}
        </button>
        <button
          aria-pressed={tool}
          onClick={() => {
            show()
            set({ tool: !tool })
          }}
          title={l(...ui55.titles.uiClickOnProgramMonitorT)}
        >
          <MousePointer2 size={13} />T
        </button>
      </div>
      <div className={css.row}>
        <button onClick={() => show('batch')}>{l(...ui55.titles.uiAutoTitle)}</button>
        <button onClick={() => show('kit')}>{l(...ui55.common.uiBrandKit)}</button>
      </div>
      <input
        value={search}
        placeholder={l(...ui55.titles.uiSearchTitles)}
        onChange={(e) => query(e.target.value)}
      />
      <select
        aria-label={l(...ui55.titles.uiTitleCategory)}
        value={cat}
        onChange={(e) => category(+e.target.value)}
      >
        {labels.map((name, i) => (
          <option value={i} key={i}>
            {name}
          </option>
        ))}
      </select>
      <div className={css.grid}>
        {list
          .filter((v) => searchBy(search, v.alias))
          .map(({ f, label, animation }, i) => {
            const id = String(f.design.template),
              fav = favorites.includes(id)
            return (
              <article key={cat + '-' + i}>
                <button
                  draggable
                  data-title-template={id}
                  title={label + ' · ' + l(...ui55.titles.uiAddOrDragToAFree)}
                  onDragStart={(e) => {
                    e.dataTransfer.setData('application/x-bara-title', id)
                    set({ drag: f })
                  }}
                  onDragEnd={() => set({ drag: undefined })}
                  onClick={() => {
                    const c = chosen()
                    if (animation && c && !c.text.design?.locked) {
                      const a = face(c.text)
                      update({
                        ...c,
                        text: {
                          ...a,
                          design: { ...a.design, entrance: action(animation, rate()), edited: true }
                        }
                      })
                      show('motion')
                    } else if (get().edit) warn()
                    else add(f)
                  }}
                >
                  <Preview f={f} />
                  <span>{label}</span>
                </button>
                {!animation && cat !== 14 && (
                  <button
                    className={css.star}
                    title={l(...ui55.common.uiFavorite)}
                    aria-pressed={fav}
                    onClick={() => {
                      const next = fav ? favorites.filter((v) => v !== id) : [id, ...favorites]
                      save('favorites', next)
                      set({ favorites: next })
                    }}
                  >
                    <Star size={11} fill={fav ? '#ffbc43' : 'none'} />
                  </button>
                )}
              </article>
            )
          })}
      </div>
    </div>
  )
}
