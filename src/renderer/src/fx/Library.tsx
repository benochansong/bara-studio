import { useT as useLocaleText } from '../i18n'
import { matches as searchBy } from '../i18n/search'
import { ui55 } from '../i18n/labels'
import { description, recommendation } from './descriptions'
import { useState, useMemo } from 'react'
import { Star, Plus } from 'lucide-react'
import {
  advanced,
  names,
  kor,
  category,
  categories,
  categoriesKo,
  isAdvanced
} from '../../../shared/fx/registry'
import { type Effect, type FxPreset, fxPreset, makeEffect, types } from '../../../shared/mixer/schema'
import { groups, preset } from '../../../shared/fx/presets'
import { send } from '../audio/playback'
import { useLabel } from '../components/engine/state'
import css from './FX.module.css'
type Label = ReturnType<typeof useLabel>
export function title(k: Effect['type'], l: Label) {
  const i = types.indexOf(k)
  return isAdvanced(k)
    ? l(names[advanced.indexOf(k)], kor[advanced.indexOf(k)])
    : l(k, ['게인', '팬', '밸런스', '폭', '위상 반전', '단순 딜레이'][i])
}
function saved(key: string): string[] {
  try {
    const a = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (Array.isArray(a)) return a.filter((k) => types.includes(k))
  } catch {
    return []
  }
  return []
}
export function Library({
  effects,
  f,
  custom,
  save,
  add,
  fail
}: {
  effects: Effect[]
  f?: Effect
  custom: FxPreset[]
  save: (rows: FxPreset[]) => void
  add: (v: Effect[], name: string) => void
  fail: () => void
}) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    [tab, show] = useState(0),
    [search, find] = useState(''),
    [name, rename] = useState(''),
    [group, label] = useState(''),
    [selected, pick] = useState(''),
    [fav, star] = useState(() => saved('bara.fx.fav.1')),
    [recent, used] = useState(() => saved('bara.fx.recent.1'))
  const buttons = l(...ui55.fx.uiProcessors60ChainsCompressorExpanderRoom).split(',')
  const recipes = useMemo(
    () => (tab >= 1 && tab <= 6 ? groups[tab - 1].map((_, i) => preset(tab - 1, i).map((f) => f.type)) : []),
    [tab]
  )
  const matches = (v: string) => searchBy(search.trim(), v)
  const item = custom.find((v) => v.id === selected)
  const store = (a: FxPreset[]) => {
    if (a.length > 256 || a.some((x) => !fxPreset.safeParse(x).success)) return fail()
    save(a)
  }
  const update = (values: Partial<FxPreset>) =>
    store(custom.map((v) => (v === item ? { ...v, ...values } : v)))
  const create = (effects: Effect[]) => {
    const id = crypto.randomUUID()
    store([
      ...custom,
      {
        schemaVersion: 1,
        id,
        effects,
        name: name.trim() || 'FX ' + (custom.length + 1),
        category: group.trim() || buttons[7],
        favorite: false
      }
    ])
    pick(id)
  }
  function effect(k: Effect['type']) {
    const t = title(k, l)
    if (!matches(t + ' ' + k)) return null
    const on = fav.includes(k)
    return (
      <div className={css.item} key={k}>
        <button
          title={description(k, l)}
          aria-label={l(...ui55.fx.uiAdd) + t}
          onClick={() => {
            const list = [k, ...recent.filter((x) => x !== k)].slice(0, 12)
            used(list)
            localStorage.setItem('bara.fx.recent.1', JSON.stringify(list))
            add([makeEffect(k)], t)
          }}
        >
          <Plus size={13} />
          {t}
        </button>
        <button
          aria-label={buttons[8] + ' ' + t}
          onClick={() => {
            const next = on ? fav.filter((v) => v !== k) : [...fav, k]
            star(next)
            localStorage.setItem('bara.fx.fav.1', JSON.stringify(next))
          }}
        >
          <Star size={13} color={on ? '#f59e0b' : '#a1a1aa'} fill={on ? '#f59e0b' : 'none'} />
        </button>
      </div>
    )
  }
  return (
    <div className={css.library}>
      <div className={css.row}>
        <b>{l(...ui55.fx.uiAudioEffects)}</b>
        <select
          aria-label={l(...ui55.fx.uiLibrary)}
          value={tab}
          onChange={(e) => {
            show(+e.target.value)
            find('')
          }}
        >
          {buttons.map((x, i) => (
            <option value={i} key={x}>
              {x}
            </option>
          ))}
        </select>
      </div>
      <input
        type="search"
        value={search}
        onChange={(e) => find(e.target.value)}
        placeholder={l(...ui55.fx.uiFindAnEffect)}
      />
      {tab === 0 &&
        [...categories, 'Stereo', 'Utility'].map((v, i) => (
          <section key={v}>
            <h4>{l(v, [...categoriesKo, '스테레오', '유틸리티'][i])}</h4>
            {types
              .filter((k) =>
                isAdvanced(k)
                  ? category(k) === i
                  : ['width', 'balance', 'pan'].includes(k)
                    ? i === 8
                    : i === 9
              )
              .map(effect)}
          </section>
        ))}
      {tab >= 1 &&
        tab <= 6 &&
        groups[tab - 1].map(
          (x, i) =>
            matches(x) && (
              <div className={css.item} key={x}>
                <button
                  title={
                    recommendation(tab - 1, i, l) + ' · ' + recipes[i].map((k) => title(k, l)).join(' → ')
                  }
                  onClick={() => add(preset(tab - 1, i), x)}
                >
                  <Plus size={12} />
                  {x}
                </button>
              </div>
            )
        )}
      {tab >= 8 && types.filter((k) => (tab === 8 ? fav : recent).includes(k)).map(effect)}
      {(tab === 7 || tab === 8) &&
        custom
          .filter((x) => (tab !== 8 || x.favorite) && matches(x.category + x.name))
          .map((x) => (
            <div className={css.item} key={x.id}>
              <button
                aria-pressed={item === x}
                onClick={() => {
                  pick(x.id)
                  rename(x.name)
                  label(x.category)
                }}
              >
                {x.favorite ? '★ ' : ''}
                {x.category} / {x.name}
              </button>
              <button
                aria-label={uiText55('aAdd')}
                onClick={() =>
                  add(
                    x.effects.map((f) => ({ ...f, id: crypto.randomUUID() })),
                    x.name
                  )
                }
              >
                ＋
              </button>
            </div>
          ))}
      {tab === 7 && (
        <>
          <input
            value={name}
            placeholder={l(...ui55.common.uiPresetName)}
            onChange={(e) => rename(e.target.value)}
          />
          <input
            value={group}
            placeholder={l(...ui55.common.uiCategory)}
            onChange={(e) => label(e.target.value)}
          />
          <div className={css.row}>
            <button disabled={!f} onClick={() => f && create([f])}>
              {l(...ui55.fx.uiSaveFX)}
            </button>
            <button disabled={!effects.length} onClick={() => create(effects)}>
              {l(...ui55.fx.uiSaveChain)}
            </button>
            <button
              onClick={async () => {
                const q = await send({ op: 'fxPreset' })
                if (q.error) return fail()
                if (q.fxPreset) store([...custom, { ...q.fxPreset, id: crypto.randomUUID() }])
              }}
            >
              {l(...ui55.common.uiImport)}
            </button>
            {item && (
              <>
                <button aria-label={uiText55('aStar')} onClick={() => update({ favorite: !item.favorite })}>
                  ★
                </button>
                <button onClick={() => update({ name, category: group })}>
                  {l(...ui55.common.uiRename)}
                </button>
                <button onClick={() => create(item.effects)}>{l(...ui55.common.uiDuplicate)}</button>
                <button disabled={!effects.length} onClick={() => update({ effects })}>
                  {l(...ui55.fx.uiUpdateChain)}
                </button>
                <button
                  onClick={async () => {
                    if ((await send({ op: 'fxPreset', value: item })).error) fail()
                  }}
                >
                  {l(...ui55.common.uiExport)}
                </button>
                <button onClick={() => store(custom.filter((v) => v !== item))}>
                  {l(...ui55.common.uiDelete)}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
