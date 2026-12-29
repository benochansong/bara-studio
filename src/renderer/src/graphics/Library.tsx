import { matches as searchBy } from '../i18n/search'
import { ui55 } from '../i18n/labels'
import { useEffect, useRef, useState } from 'react'
import { Star, Plus, Shapes, Type, Image, FolderOpen } from 'lucide-react'
import { library, compose, brands, brandNames, fromKit, applyBrand } from '../../../shared/graphics/catalog'
import { categories, element, shapes } from '../../../shared/graphics/model'
import { linear, icons } from '../../../shared/graphics/vector'
import { drawGraphic } from '../../../shared/graphics/render'
import { seed } from '../../../shared/graphics/director'
import { tr } from './labels'
import type { Session } from './session'
function Tile({ s, index }: { s: Session; index: number }) {
  const ref = useRef<HTMLCanvasElement>(null),
    item = library[index]
  const { a, ko, d } = s
  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.clearRect(0, 0, 240, 135)
    ctx.save()
    ctx.scale(1 / 8, 1 / 8)
    const doc = compose(
      { ...seed(a), width: 1920, height: 1080 },
      item.id,
      d.brand,
      ko ? item.ko : item.name,
      ko ? '방송 그래픽' : 'Broadcast',
      ko
    )
    drawGraphic(ctx, doc, 40, doc, 40, new Map())
    ctx.restore()
  }, [a, item, ko, d.brand])
  return <canvas ref={ref} width={240} height={135} />
}
function load(k: string): string[] {
  try {
    const a = JSON.parse(localStorage.getItem('graphics.' + k) ?? '[]')
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}
export function Library({ s }: { s: Session }) {
  const { a, d, l, ko, change, add } = s
  const [tab, open] = useState(0),
    [cat, pick] = useState(() =>
      Math.max(
        0,
        categories.findIndex((c) => c === library.find((t) => t.id === d.templateId)?.category)
      )
    ),
    [q, query] = useState(''),
    [stars, star] = useState(() => load('stars')),
    [recent, save] = useState(() => load('recent')),
    [filter, by] = useState('all')
  const has = (id: string, ...names: string[]) =>
    (filter === 'all' || (filter === 'stars' ? stars : recent).includes(id)) && searchBy(q, ...names)
  function remember(id: string) {
    const items = [id, ...recent.filter((x) => x !== id)].slice(0, 30)
    save(items)
    localStorage.setItem('graphics.recent', JSON.stringify(items))
  }
  function fav(id: string) {
    return (
      <button
        className="gc-fav"
        aria-pressed={stars.includes(id)}
        title={l(...ui55.common.uiFavorite)}
        onClick={() => {
          const items = stars.includes(id) ? stars.filter((x) => x !== id) : [...stars, id]
          star(items)
          localStorage.setItem('graphics.stars', JSON.stringify(items))
        }}
      >
        <Star size={12} />
      </button>
    )
  }
  return (
    <aside className="gc-library">
      <div className="gc-row">
        {[l(...ui55.common.uiTemplates), l(...ui55.graphics.uiElements), l(...ui55.common.uiBrand)].map(
          (x, i) => (
            <button
              key={i}
              aria-pressed={tab === i}
              onClick={() => {
                open(i)
                query('')
              }}
            >
              {x}
            </button>
          )
        )}
      </div>
      {tab < 2 && (
        <div className="gc-row">
          <input placeholder={l(...ui55.common.uiSearch)} value={q} onChange={(e) => query(e.target.value)} />
          <select value={filter} onChange={(e) => by(e.target.value)}>
            <option value="all">{l(...ui55.common.uiAll)}</option>
            <option value="stars">★</option>
            <option value="recent">{l(...ui55.common.uiRecent)}</option>
          </select>
        </div>
      )}
      {tab === 0 && (
        <>
          <select data-testid="gc-category" value={cat} onChange={(e) => pick(+e.target.value)}>
            {categories.map((v, i) => (
              <option key={v} value={i}>
                {tr(ko, v)} · {library.filter((t) => t.category === v).length}
              </option>
            ))}
            <option value={10}>{l(...ui55.graphics.uiAllTemplates)}</option>
          </select>
          <div className="gc-tiles">
            {library.map(
              (item, i) =>
                (cat === 10 || item.category === categories[cat] || q || filter !== 'all') &&
                has(item.id, item.name, item.ko) && (
                  <div key={item.id}>
                    <button
                      data-testid={'gc-' + item.id}
                      aria-pressed={d.templateId === item.id}
                      onClick={() => {
                        s.replace(item.id)
                        remember(item.id)
                      }}
                    >
                      <Tile s={s} index={i} />
                      {ko ? item.ko : item.name}
                    </button>
                    {fav(item.id)}
                  </div>
                )
            )}
          </div>
          <div className="gc-row">
            <button onClick={() => s.file({ op: 'open', format: 'graphic' })}>
              <FolderOpen size={14} />
              {l(...ui55.common.uiOpen)}
            </button>
            <button onClick={() => s.file({ op: 'graphic', doc: d })}>
              {l(...ui55.common.uiSaveTemplate)}
            </button>
          </div>
        </>
      )}
      {tab === 1 && (
        <>
          <div className="gc-row">
            <button
              onClick={() => add([element(d.brand, 'text', { text: l(...ui55.common.uiText), w: 0.36 })])}
            >
              <Type size={14} />
              {l(...ui55.common.uiText)}
            </button>
            <button
              onClick={() =>
                add([
                  element(d.brand, 'lens', {
                    mask: 'Ellipse',
                    strokeWidth: 5,
                    x: 0.72,
                    y: 0.31,
                    h: (0.2 * d.width) / d.height
                  })
                ])
              }
            >
              {l(...ui55.graphics.uiLens)}
            </button>
            <button onClick={() => s.file({ op: 'open', format: 'svg' })}>
              <Plus size={14} />
              SVG
            </button>
          </div>
          <h4>
            <Shapes size={14} />
            {l(...ui55.graphics.uiVectorShapes)}
          </h4>
          <div className="gc-grid">
            {shapes.map(
              (shape, i) =>
                has(shape, shape, tr(true, shape)) && (
                  <button
                    data-testid={'gc-shape-' + i}
                    key={shape}
                    onClick={() => {
                      add([
                        element(d.brand, 'shape', {
                          name: shape,
                          shape,
                          outline: linear(shape),
                          strokeWidth: linear(shape) ? 5 : 0,
                          points:
                            shape === 'Custom Path'
                              ? [
                                  { x: 0, y: 1 },
                                  { x: 0.5, y: 0 },
                                  { x: 1, y: 1 }
                                ]
                              : []
                        })
                      ])
                      remember(shape)
                    }}
                  >
                    {tr(ko, shape)}
                  </button>
                )
            )}
          </div>
          <h4>{l(...ui55.graphics.uiIconsBARAOriginals)}</h4>
          <div className="gc-grid">
            {icons.map(
              (icon, i) =>
                has(icon, icon, tr(true, icon)) && (
                  <div className="gc-row" key={icon}>
                    <button
                      onClick={() => {
                        add([
                          element(d.brand, 'icon', {
                            name: icon,
                            icon: i,
                            w: 0.08,
                            h: (0.08 * d.width) / d.height,
                            effect: 'Trim Paths',
                            strokeWidth: 6
                          })
                        ])
                        remember(icon)
                      }}
                    >
                      {tr(ko, icon)}
                    </button>
                    {fav(icon)}
                  </div>
                )
            )}
          </div>
          <h4>
            <Image size={14} />
            {l(...ui55.graphics.uiProjectImages)}
          </h4>
          {a.p.mediaAssets
            .filter((m) => m.type === 'image')
            .map((m) => (
              <button
                key={m.id}
                onClick={() => add([element(d.brand, 'image', { asset: m.id, name: m.name, role: 'image' })])}
              >
                {m.name}
              </button>
            ))}
        </>
      )}
      {tab === 2 && (
        <>
          <h4>{l(...ui55.graphics.uiChannelProfile)}</h4>
          <select
            data-testid="gc-brand"
            value={d.brand.id}
            onChange={(e) => {
              const b = brands.findIndex((b) => b.id === e.target.value)
              if (b >= 0) s.brand(b)
              else {
                const k = a.p.kits?.brands.find((x) => x.id === e.target.value)
                if (k) change(applyBrand(d, fromKit(k)))
              }
            }}
          >
            {brands.map((b, i) => (
              <option key={b.id} value={b.id}>
                {ko ? brandNames[i] : b.name}
              </option>
            ))}
            {a.p.kits?.brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <label>
            {l(...ui55.common.uiChannel)}
            <input
              value={d.brand.channelName}
              onChange={(e) => change({ ...d, brand: { ...d.brand, channelName: e.target.value } })}
            />
          </label>
          {(['background', 'text', 'accent', 'primary', 'secondary'] as const).map((k, i) => (
            <label key={k}>
              {l(k, ['배경', '텍스트', '강조', '기본', '보조'][i])}
              <input
                type="color"
                value={d.brand[k]}
                onChange={(e) => change(applyBrand(d, { ...d.brand, [k]: e.target.value }))}
              />
            </label>
          ))}
          {(['font', 'secondaryFont', 'numberFont'] as const).map((k, i) => (
            <label key={k}>
              {l(k, ['제목 글꼴', '본문 글꼴', '숫자 글꼴'][i])}
              <input
                defaultValue={d.brand[k]}
                key={d.brand[k]}
                onBlur={(e) => change(applyBrand(d, { ...d.brand, [k]: e.target.value }))}
              />
            </label>
          ))}
          <label>
            {l(...ui55.common.uiIntensity)}
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              value={d.brand.intensity}
              onPointerDown={s.begin}
              onPointerUp={s.end}
              onChange={(e) => change({ ...d, brand: { ...d.brand, intensity: +e.target.value } })}
            />
          </label>
          <label>
            {l(...ui55.common.uiLogo)}
            <select
              value={d.brand.logo ?? ''}
              onChange={(e) => {
                const logo = e.target.value
                if (!logo) return
                const layers = d.layers.some((v) => v.role === 'logo')
                  ? d.layers
                  : [
                      ...d.layers,
                      element(d.brand, 'image', {
                        asset: logo,
                        role: 'logo',
                        x: 0.87,
                        y: 0.12,
                        w: 0.1,
                        h: 0.08
                      })
                    ]
                change(applyBrand({ ...d, layers }, { ...d.brand, logo }))
              }}
            >
              <option value="">—</option>
              {a.p.mediaAssets
                .filter((m) => m.type === 'image')
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
            </select>
          </label>
          <div className="gc-row">
            <button onClick={() => s.file({ op: 'brand', brand: d.brand })}>
              {l(...ui55.common.uiSaveProfile)}
            </button>
            <button onClick={() => s.file({ op: 'open', format: 'brand' })}>
              {l(...ui55.graphics.uiLoad)}
            </button>
          </div>
        </>
      )}
    </aside>
  )
}
