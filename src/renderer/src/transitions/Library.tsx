import { matches as searchBy } from '../i18n/search'
import { ui55 } from '../i18n/labels'
import { useEffect, useState, useRef } from 'react'
import { Star, Grid2x2, List, Check } from 'lucide-react'
import { registry, categories, standard, labels } from '../../../shared/transitions/registry'
import { rate } from '../../../shared/transitions/timing'
import type { Recipe, Transition } from '../../../shared/transitions/model'
import { paint } from '../../../shared/transitions/painter'
import { active } from '../../../shared/project'
import { useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { choose, save, set, useFX, commit, show } from './state'
import s from './transition.module.css'
const make = (w: number, h: number) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
const images = () => {
  const pair = [make(144, 81), make(144, 81)]
  pair.forEach((c, i) => {
    const g = c.getContext('2d')!,
      grad = g.createLinearGradient(0, 0, 144, 81)
    grad.addColorStop(0, i ? '#e17450' : '#3268b7')
    grad.addColorStop(1, i ? '#4d2455' : '#132039')
    g.fillStyle = grad
    g.fillRect(0, 0, 144, 81)
    g.fillStyle = i ? '#ffcd94' : '#9be8ee'
    if (i) {
      g.translate(96, 36)
      g.rotate(0.35)
      g.fillRect(-23, -23, 46, 46)
      g.resetTransform()
    } else {
      g.beginPath()
      g.arc(43, 41, 25, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#212b47'
    g.font = 'bold 25px Segoe UI'
    g.fillText(i ? 'B' : 'A', i ? 89 : 34, i ? 45 : 50)
    g.fillStyle = '#0a182990'
    g.beginPath()
    g.moveTo(0, 81)
    g.lineTo(0, i ? 35 : 74)
    g.lineTo(144, i ? 80 : 40)
    g.lineTo(144, 81)
    g.fill()
  })
  return pair
}
let pair: HTMLCanvasElement[] | undefined
function Card({ r }: { r: Recipe }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    [hover, play] = useState(false),
    [visible, see] = useState(false)
  useEffect(() => {
    const obs = new IntersectionObserver(([e]) => see(e.isIntersecting))
    obs.observe(canvas.current!)
    return () => obs.disconnect()
  }, [])
  useEffect(() => {
    if (!visible) return
    const ctx = canvas.current!.getContext('2d')!
    const [a, b] = (pair ??= images())
    const t: Transition = {
      ...r,
      id: 'sample',
      sequenceId: 's',
      trackId: 'v',
      outgoingClipId: r.presetId === 9 ? null : 'a',
      incomingClipId: r.presetId === 10 ? null : 'b',
      enabled: true,
      locked: false,
      createdBy: 'manual',
      schemaVersion: 1,
      cutFrame: 30,
      startFrame: 0,
      endFrame: 60
    }
    const start = performance.now()
    const render = () => {
      ctx.clearRect(0, 0, 144, 81)
      paint(ctx, a, b, t, hover ? ((performance.now() - start) % 1550) / 1550 : 0.37, true, make)
    }
    render()
    if (hover) {
      const id = setInterval(render, 44)
      return () => clearInterval(id)
    }
  }, [visible, hover, r])
  return (
    <canvas
      width="144"
      height="81"
      ref={canvas}
      onMouseEnter={() => play(true)}
      onMouseLeave={() => play(false)}
    />
  )
}
export const dragType = 'application/x-bara-transition'
export function TransitionLibrary() {
  const l = useLabel(),
    p = useProjectStore((s) => s.project),
    [search, query] = useState(''),
    [category, filter] = useState('all'),
    [list, toggle] = useState(false)
  const { recent, favorites, defaultId, open } = useFX()
  const choices = ['all', 'favorites', 'recent', ...categories, 'custom']
  const options =
    category === 'custom'
      ? (p.transitionPresets ?? []).map(({ name, recipe }, index) => ({
          id: recipe.presetId,
          name,
          r: recipe,
          index
        }))
      : (category === 'recent' ? recent.map((i) => registry[i - 1]) : registry)
          .filter(
            (v) =>
              category === 'all' ||
              category === 'recent' ||
              (category === 'favorites' ? favorites.includes(v.id) : v.group === category)
          )
          .map((v) => ({ name: l(v.name, v.ko), id: v.id, r: standard(v.id, rate(p)), index: -1 }))
  return (
    <div className={s.library} data-fx="">
      <div className={s.bar}>
        <input
          value={search}
          onChange={(e) => query(e.target.value)}
          placeholder={l(...ui55.transitions.uiSearchTransitions)}
        />
        <button onClick={() => toggle(!list)} title={l(...ui55.transitions.uiGridList)}>
          {list ? <Grid2x2 size={14} /> : <List size={14} />}
        </button>
      </div>
      <select
        value={category}
        aria-label={l(...ui55.transitions.uiTransitionCategory)}
        onChange={(e) => filter(e.target.value)}
      >
        {choices.map((v, i) => (
          <option key={v} value={v}>
            {
              l(
                'All|Favorites|Recently used|Basic|Dissolve|Slide|Wipe|Zoom|Blur|Light|Cinematic|Digital|3D|Shape|Custom',
                '전체|즐겨찾기|최근 사용|기본|디졸브|슬라이드|와이프|줌|블러|빛|시네마틱|디지털|3D|도형|사용자 지정'
              ).split('|')[i]
            }
          </option>
        ))}
      </select>
      <button
        className={s.auto}
        onClick={() => {
          show()
          set({ batch: true })
        }}
      >
        {l(...ui55.transitions.uiAutoTransition)}
      </button>
      {!open && <button onClick={() => show()}>{l(...ui55.transitions.uiOpenTransitionEditor)}</button>}
      {!!active(p).rejectedTransitions?.length && (
        <p>{l(...ui55.transitions.uiDamagedEffectsReviewInInspector)}</p>
      )}
      <div className={list ? s.list : s.grid}>
        {options
          .filter(({ name, id }) => [name, ...labels[id - 1]].some((x) => searchBy(search, x)))
          .map(({ name, id, r, index }) => {
            const star = favorites.includes(id)
            return (
              <article key={id + '-' + index}>
                <button
                  data-preset-id={id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(dragType, String(id))
                    e.dataTransfer.effectAllowed = 'copy'
                    set({ drag: { recipe: r } })
                  }}
                  onDragEnd={() => set({ drag: undefined, over: '' })}
                  title={name + ' · ' + l(...ui55.transitions.uiDragToCutOrDoubleClick)}
                  onClick={() => choose(id, r)}
                  onDoubleClick={() => choose(id, r, true)}
                >
                  <Card r={r} />
                  <span>{name}</span>
                </button>
                <div className={s.bar}>
                  <button
                    aria-pressed={star}
                    title={l(...ui55.common.uiFavorite)}
                    onClick={() =>
                      save('favorites', star ? favorites.filter((v) => v !== id) : [...favorites, id])
                    }
                  >
                    <Star size={12} fill={star ? '#f5a623' : 'none'} />
                  </button>
                  {index >= 0 ? (
                    <button
                      title={l(...ui55.transitions.uiRemovePreset)}
                      onClick={() =>
                        commit({
                          ...p,
                          transitionPresets: p.transitionPresets?.filter((_, j) => j !== index)
                        })
                      }
                    >
                      ×
                    </button>
                  ) : (
                    <button
                      title={l(...ui55.transitions.uiSetDefault)}
                      onClick={() => save('defaultId', [id])}
                      aria-pressed={defaultId === id}
                    >
                      {defaultId === id ? <Check size={12} /> : l(...ui55.common.uiDefault)}
                    </button>
                  )}
                </div>
              </article>
            )
          })}
      </div>
    </div>
  )
}
