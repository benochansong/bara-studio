import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useState, useEffect, useRef } from 'react'
import { useLabel } from '../components/engine/state'
import { session } from './runtime'
import { file, capture, reduced, pixels } from './batch'
import { set, saveLib, apply, edit, useColor, attempt, alertColor, type Target } from './state'
import { preset, names, korean } from '../../../shared/color/presets'
import {
  uid,
  freshGrade,
  spaces,
  inputs,
  type Grade,
  type Custom,
  type Lut
} from '../../../shared/color/model'
import { processPixels } from '../../../shared/color/pipeline'
import { combine, spatial } from '../../../shared/color/correction'
import { writeCube } from '../../../shared/color/lut'
import { Pick } from './Fields'
import css from './desk.module.css'
function preview(list: Grade[], luts: Lut[]) {
  const source = session.before
  if (!source) return
  const c = reduced(source, 96),
    f = pixels(c)
  f.data.set(processPixels(f.data, c.width, c.height, list, luts, 0))
  c.getContext('2d')!.putImageData(f, 0, 0)
  return c
}
function Tile({ list, luts }: { list: Grade[]; luts: Lut[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const node = ref.current!
    let seen = 0
    const paint = () => {
      if (seen === session.version || !session.before) return
      const r = node.getBoundingClientRect()
      if (r.bottom < 0 || r.top > window.innerHeight) return
      seen = session.version
      try {
        const c = preview(list, luts)
        if (c) {
          node.width = c.width
          node.height = c.height
          node.getContext('2d')!.drawImage(c, 0, 0)
        }
      } catch {
        node.width = 1
      }
    }
    const t = setInterval(paint, 800)
    const handle = requestAnimationFrame(paint)
    return () => {
      clearInterval(t)
      cancelAnimationFrame(handle)
    }
  }, [list, luts])
  return <canvas ref={ref} width={96} height={54} />
}
const builtin = names.map((_, i) => [preset(i + 1, 'tile')])
function Looks({ v }: { v: Target }) {
  const { lib } = v,
    l = useLabel(),
    [q, search] = useState(''),
    [cat, category] = useState('all'),
    [append, toggle] = useState(false)
  const categories =
    l('a', 'b') === 'a'
      ? [
          'All',
          'Favorites',
          'Recent',
          'Basic',
          'Cinema',
          'Documentary',
          'Business',
          'Technology',
          'Vintage',
          'Mono',
          'Social'
        ]
      : ['전체', '즐겨찾기', '최근', '기본', '영화', '다큐', '비즈니스', '기술', '빈티지', '흑백', '소셜']
  const ids = names
    .map((_, i) => i + 1)
    .filter(
      (i) =>
        (cat === 'all' ||
          (cat === 'fav' && lib.favorites.includes(String(i))) ||
          (cat === 'recent' && lib.recent.includes(String(i))) ||
          +cat === Math.floor((i - 1) / 10)) &&
        (names[i - 1] + korean[i - 1] + i).toLowerCase().includes(q.toLowerCase())
    )
  if (cat === 'recent') ids.sort((a, b) => lib.recent.indexOf(String(a)) - lib.recent.indexOf(String(b)))
  return (
    <>
      <div className={css.row}>
        <Pick
          name={l(...ui55.common.uiCategory)}
          values={['all', 'fav', 'recent', '0', '1', '2', '3', '4', '5', '6', '7']}
          value={cat}
          labels={categories}
          on={category}
        />
        <button aria-pressed={append} onClick={() => toggle(!append)}>
          {append ? l(...ui55.color.uiAppend) : l(...ui55.common.uiReplace)}
        </button>
      </div>
      <input
        placeholder={l(...ui55.color.uiSearch80Looks)}
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <div className={css.tiles}>
        {ids.map((i) => {
          const name = l(names[i - 1], korean[i - 1]),
            key = String(i),
            fav = lib.favorites.includes(key),
            list = builtin[i - 1]
          return (
            <div key={key}>
              <button title={name} data-preset={i} onClick={() => apply(list, key, append)}>
                <Tile list={list} luts={lib.luts} />
                {name}
              </button>
              <button
                aria-pressed={fav}
                onClick={() =>
                  saveLib({
                    favorites: fav ? lib.favorites.filter((x) => x !== key) : [...lib.favorites, key]
                  })
                }
              >
                {fav ? '★' : '☆'}
              </button>
            </div>
          )
        })}
      </div>
    </>
  )
}
function User({ v }: { v: Target }) {
  const uiText55 = useLocaleText()

  const { lib, grades } = v,
    l = useLabel(),
    [name, rename] = useState(''),
    [cat, group] = useState(''),
    [desc, note] = useState(''),
    [filter, search] = useState('')
  function save(a?: Custom) {
    const c = session.after
    if (!c || !grades.length) return alertColor('empty')
    const next: Custom = {
      id: a?.id ?? uid(),
      name: name || a?.name || 'Look ' + (lib.looks.length + 1),
      description: desc || a?.description || '',
      category: cat || a?.category || 'BARA',
      preview: reduced(c, 200).toDataURL(),
      version: 1,
      grades,
      favorite: a?.favorite ?? false,
      created: a?.created ?? new Date().toISOString()
    }
    saveLib({ looks: a ? lib.looks.map((x) => (x === a ? next : x)) : [next, ...lib.looks] })
  }
  return (
    <>
      <input
        maxLength={90}
        placeholder={l(...ui55.color.uiLookName)}
        value={name}
        onChange={(e) => rename(e.target.value)}
      />
      <input
        maxLength={90}
        placeholder={l(...ui55.common.uiCategory)}
        value={cat}
        onChange={(e) => group(e.target.value)}
      />
      <input
        maxLength={512}
        placeholder={l(...ui55.common.uiDescription)}
        value={desc}
        onChange={(e) => note(e.target.value)}
      />
      <div className={css.row}>
        <button onClick={() => save()}>{l(...ui55.color.uiSaveLook)}</button>
        <button
          onClick={() =>
            attempt(async () => {
              const a = await file({ op: 'open', kind: 'json' })
              if (a?.look) saveLib({ looks: [{ ...a.look, id: uid() }, ...lib.looks] })
            })
          }
        >
          + JSON
        </button>
      </div>
      <input
        placeholder={l(...ui55.color.uiSearchNameOrCategory)}
        value={filter}
        onChange={(e) => search(e.target.value)}
      />
      {lib.looks
        .filter((x) => (x.name + x.category).includes(filter))
        .sort((a, b) => +b.favorite - +a.favorite)
        .map((x) => {
          function patch(delta: Partial<Custom>) {
            saveLib({ looks: lib.looks.map((y) => (y === x ? { ...x, ...delta } : y)) })
          }
          return (
            <div key={x.id} className={css.card}>
              <button title={x.description} onClick={() => apply(x.grades)}>
                <img alt={uiText55('aPreview')} src={x.preview} />
                {x.category} · {x.name}
              </button>
              <div className={css.row}>
                <button onClick={() => patch({ favorite: !x.favorite })}>{x.favorite ? '★' : '☆'}</button>
                <button onClick={() => save(x)}>{l(...ui55.common.uiUpdate)}</button>
                <button disabled={!name} onClick={() => patch({ name })}>
                  {l(...ui55.common.uiRename)}
                </button>
                <button
                  onClick={() =>
                    saveLib({ looks: [{ ...x, id: uid(), name: x.name.slice(0, 250) + ' 2' }, ...lib.looks] })
                  }
                >
                  ×2
                </button>
                <button onClick={() => attempt(() => file({ op: 'saveLook', look: x }))}>↓ JSON</button>
                <button
                  aria-label={uiText55('aRemove')}
                  onClick={() => saveLib({ looks: lib.looks.filter((z) => z !== x) })}
                >
                  ×
                </button>
              </div>
            </div>
          )
        })}
    </>
  )
}
function Luts({ v }: { v: Target }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    { g, grades, lib } = v,
    [size, choose] = useState('33'),
    [q, search] = useState(''),
    [order, sort] = useState('all')
  const load = (id?: string) =>
    attempt(async () => {
      const t = (await file({ op: 'open', kind: 'cube' }))?.lut
      if (!t) return
      if (/log|hdr|vlog|cineon/i.test(t.name)) t.input = 'log'
      if (id) t.id = id
      saveLib({ luts: [t, ...lib.luts.filter((x) => x.id !== id)] })
    })
  const missing = g.lut.id && !lib.luts.some((x) => x.id === g.lut.id)
  const blocked = grades.some(
    (x) =>
      x.enabled &&
      (spatial(x) ||
        x.animationChannels.length ||
        x.range === 'limited' ||
        !['auto', 'srgb'].includes(x.inputColorSpace))
  )
  const exportLut = () =>
    attempt(() => file({ op: 'saveCube', data: writeCube(+size, combine(grades, lib.luts)) }))
  return (
    <>
      <div className={css.row}>
        <button onClick={() => load()}>{l(...ui55.color.uiImportCube)}</button>
        {missing && <button onClick={() => load(g.lut.id)}>{l(...ui55.common.uiRelink)}</button>}
        <Pick name="Size" values={['17', '33', '65']} value={size} on={choose} />
        <button disabled={blocked || !!missing || !grades.length} onClick={exportLut}>
          {l(...ui55.color.uiExportCube)}
        </button>
      </div>
      <small>sRGB → sRGB · {l(...ui55.color.uiSelectedStackOnly)}</small>
      {blocked && <p role="alert">{l(...ui55.color.uiDisableSpatialEffectsMasksKeysAnd)}</p>}
      <input
        value={q}
        onChange={(e) => search(e.target.value)}
        placeholder={l(...ui55.color.uiNameOrCategory)}
      />
      <Pick
        name="Library"
        value={order}
        on={sort}
        values={['all', 'fav', 'recent']}
        labels={[l(...ui55.common.uiProject), l(...ui55.common.uiFavorites), l(...ui55.common.uiRecent)]}
      />
      {lib.luts
        .filter(
          (x) =>
            (x.name + x.category).toLowerCase().includes(q.toLowerCase()) &&
            (order === 'all' || (order === 'fav' ? x.favorite : lib.recent.includes(x.id)))
        )
        .sort((x, y) => (order === 'recent' ? lib.recent.indexOf(x.id) - lib.recent.indexOf(y.id) : 0))
        .map((x) => {
          const patch = (a: Partial<Lut>) =>
            saveLib({ luts: lib.luts.map((y) => (x === y ? { ...x, ...a } : y)) })
          const a = freshGrade('tile')
          a.lut.id = x.id
          const bad = ['log', 'hdr'].includes(x.input)
          return (
            <div key={x.id} className={css.card}>
              <button
                disabled={bad}
                aria-pressed={x.id === g.lut.id}
                onClick={() => {
                  edit({ lut: { ...g.lut, id: x.id } }, undefined, x.id)
                  set({ tab: 'lut' })
                }}
              >
                <Tile list={[a]} luts={lib.luts} />
                {x.name} · {x.dim}D {x.size}
              </button>
              <div className={css.row}>
                <button onClick={() => patch({ favorite: !x.favorite })}>{x.favorite ? '★' : '☆'}</button>
                <button onClick={() => load(x.id)}>{l(...ui55.common.uiReplace)}</button>
                <button
                  aria-label={uiText55('aRemove')}
                  onClick={() => saveLib({ luts: lib.luts.filter((y) => y !== x) })}
                >
                  ×
                </button>
                <input
                  key={x.id}
                  defaultValue={x.category}
                  placeholder={l(...ui55.common.uiCategory)}
                  onBlur={(e) => {
                    if (x.category !== e.target.value) patch({ category: e.target.value })
                  }}
                />
                <Pick
                  name="LUT"
                  values={['technical', 'creative'] as const}
                  labels={[l(...ui55.color.uiTechnical), l(...ui55.color.uiCreative)]}
                  value={x.kind}
                  on={(kind) => patch({ kind })}
                />
                <Pick name="In" values={inputs} value={x.input} on={(input) => patch({ input })} />→
                <Pick name="Out" values={spaces} value={x.output} on={(output) => patch({ output })} />
              </div>
              {bad && <p role="alert">{l(...ui55.color.uiLogOrHDRIsUnsupported)}</p>}
            </div>
          )
        })}
    </>
  )
}
function References({ v }: { v: Target }) {
  const uiText55 = useLocaleText()

  const { lib, p, ref } = v,
    l = useLabel(),
    images = p.mediaAssets.filter((x) => x.type === 'image')
  return (
    <>
      <div className={css.row}>
        <button onClick={() => attempt(() => capture('current'))}>{l(...ui55.color.uiCaptureFrame)}</button>
        <button onClick={() => attempt(() => capture('before'))}>{l(...ui55.common.uiOriginal)}</button>
        <button onClick={() => attempt(() => capture('import'))}>+ PNG / JPG</button>
      </div>
      <Pick
        name={l(...ui55.common.uiMedia)}
        value=""
        values={['', ...images.map((x) => x.id)]}
        labels={[l(...ui55.color.uiFromLibrary), ...images.map((x) => x.name)]}
        on={(id) => {
          if (id) attempt(() => capture('asset', id))
        }}
      />
      {lib.refs
        .slice()
        .sort((a, b) => +b.favorite - +a.favorite)
        .map((x) => {
          const patch = (delta: Partial<typeof x>) =>
            saveLib({ refs: lib.refs.map((y) => (x === y ? { ...y, ...delta } : y)) })
          return (
            <div key={x.id} className={css.card}>
              <button aria-pressed={ref === x} onClick={() => set({ ref: x.id, view: 'reference' })}>
                <img alt={uiText55('aPreview')} src={x.preview} />
                {x.name}
              </button>
              <input
                maxLength={120}
                defaultValue={x.name}
                onBlur={(e) => {
                  if (e.target.value !== x.name) patch({ name: e.target.value })
                }}
              />
              <div className={css.row}>
                <button onClick={() => patch({ favorite: !x.favorite })}>{x.favorite ? '★' : '☆'}</button>
                <button onClick={() => set({ ref: x.id, tab: 'auto', matchRef: true, view: 'refSplit' })}>
                  {l(...ui55.color.uiMatch)}
                </button>
                <button
                  aria-label={uiText55('aRemove')}
                  onClick={() => saveLib({ refs: lib.refs.filter((y) => y !== x) })}
                >
                  ×
                </button>
              </div>
            </div>
          )
        })}
    </>
  )
}
export function Library({ v }: { v: Target }) {
  const page = useColor((s) => s.page),
    l = useLabel()
  return (
    <div className={css.panel}>
      <div className={css.row}>
        {['looks', 'lut', 'custom', 'refs'].map((x, i) => (
          <button key={x} aria-pressed={page === x} onClick={() => set({ page: x })}>
            {[l(...ui55.color.uiLooks), 'LUT', l(...ui55.color.uiCustom), l(...ui55.common.uiReference)][i]}
          </button>
        ))}
      </div>
      <div className={css.scroll}>
        {page === 'looks' ? (
          <Looks v={v} />
        ) : page === 'custom' ? (
          <User v={v} />
        ) : page === 'lut' ? (
          <Luts v={v} />
        ) : (
          <References v={v} />
        )}
      </div>
    </div>
  )
}
