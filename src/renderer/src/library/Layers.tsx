import { ui55 } from '../i18n/labels'
import { useMemo } from 'react'
import { active, type Project } from '../../../shared/project'
import { nameOf, seconds, type Item } from '../../../shared/library/model'
import { layer, type Options } from '../../../shared/library/plan'
import { recommend, sceneText } from '../../../shared/library/recommend'
import { useLabel } from '../components/engine/state'
import { Check, Num, Pick } from './Fields'
import { localReason } from './labels'
import { options, select, useSounds } from './state'
import { listen } from './player'

export function Layers({ p, o, pool, duration }: { p: Project; o: Options; pool: Item[]; duration: number }) {
  const l = useLabel(),
    policy = useSounds((s) => s.db.prefs.policy)
  const buses =
    active(p).mixer?.buses.filter((b) => !b.locked && (b.type === 'bus' || b.type === 'submix')) ?? []
  const { style, mood, energy, bpm, description } = o
  const ranked = useMemo(
    () =>
      recommend(pool, 'Ambience', {
        style,
        mood,
        energy,
        bpm,
        duration,
        description: sceneText(p, 0, duration) + ' ' + description
      }),
    [pool, p, style, mood, energy, bpm, duration, description]
  )
  return (
    <>
      {ranked.slice(0, 4).map(({ item, reasons }) => (
        <button
          className="sl-entry"
          key={item.id}
          onClick={() => {
            select(item, false, false)
            void listen(item, policy)
          }}
        >
          <span>
            ▶ {nameOf(item)}
            <small>{reasons.map((x) => l(x, localReason(x))).join(' / ')}</small>
          </span>
        </button>
      ))}
      {o.layers.map((v, i) => {
        const update = (x: Partial<typeof layer>) =>
          options({ layers: o.layers.map((a, j) => (i === j ? { ...a, ...x } : a)) })
        const selected = ranked.find((row) => row.item.id === v.sourceId)?.item
        const source = selected && v.sourceId ? v.sourceId : ''
        const length = selected ? seconds(selected) : 0
        return (
          <div key={i}>
            <h4>
              {l(...ui55.library.uiAmbient)} {i + 1}
            </h4>
            <label>
              {l(...ui55.library.uiSource)}
              <select
                value={source}
                onChange={(e) => update({ sourceId: e.target.value || undefined, loop: undefined })}
              >
                <option value="">{l(...ui55.library.uiAutoByScene)}</option>
                {selected && !ranked.slice(0, 100).some((row) => row.item === selected) && (
                  <option value={source}>{nameOf(selected)}</option>
                )}
                {ranked.slice(0, 100).map(({ item }) => (
                  <option key={item.id} value={item.id}>
                    {nameOf(item)}
                  </option>
                ))}
              </select>
            </label>
            {v.sourceId && !source && (
              <p className="warn">{l(...ui55.library.uiSourceOutsideCurrentResultsResetOr)}</p>
            )}
            <div className="sl-fields">
              <Num value={v.gain} min={-100} max={12} label="dB" change={(gain) => update({ gain })} />
              <Num
                label={l(...ui55.common.uiPan)}
                min={-100}
                max={100}
                value={v.pan}
                change={(pan) => update({ pan })}
              />
              <Num
                label={l(...ui55.library.uiWidth)}
                max={200}
                value={v.width}
                change={(width) => update({ width })}
              />
              <Num
                label={l(...ui55.library.uiOffset)}
                value={v.offset}
                change={(offset) => update({ offset })}
              />
              <Num
                label={l(...ui55.common.uiFadeIn)}
                value={v.fadeIn ?? o.fadeIn}
                change={(fadeIn) => update({ fadeIn })}
              />
              <Num
                label={l(...ui55.common.uiFadeOut)}
                value={v.fadeOut ?? o.fadeOut}
                change={(fadeOut) => update({ fadeOut })}
              />
              {selected && (
                <>
                  <Num
                    label={l(...ui55.library.uiLoopStart)}
                    max={length}
                    value={v.loop?.[0] ?? selected.note.loop?.[0] ?? 0}
                    change={(a) => update({ loop: [a, v.loop?.[1] ?? selected.note.loop?.[1] ?? length] })}
                  />
                  <Num
                    label={l(...ui55.library.uiLoopEnd)}
                    max={length}
                    value={v.loop?.[1] ?? selected.note.loop?.[1] ?? length}
                    change={(b) => update({ loop: [v.loop?.[0] ?? selected.note.loop?.[0] ?? 0, b] })}
                  />
                </>
              )}
              <Check
                label={l(...ui55.library.uiRandomStart)}
                value={v.random}
                change={(random) => update({ random })}
              />
              <Pick
                label={l(...ui55.common.uiOutput)}
                list={['', 'MASTER', ...buses.map((b) => b.id)]}
                names={[l(...ui55.common.uiAuto), 'Master', ...buses.map((b) => b.name)]}
                value={v.outputId ?? ''}
                change={(outputId) => update({ outputId })}
              />
              <button
                onClick={() => options({ layers: o.layers.map((x, j) => (j === i ? { ...layer } : x)) })}
              >
                {l(...ui55.common.uiReset)}
              </button>
              {i > 0 && (
                <button onClick={() => options({ layers: o.layers.filter((_, j) => j !== i) })}>
                  {l(...ui55.library.uiRemove)}
                </button>
              )}
            </div>
          </div>
        )
      })}
      <button
        disabled={o.layers.length >= 8}
        onClick={() => options({ layers: [...o.layers, { ...layer, random: true }] })}
      >
        ＋ {l(...ui55.common.uiLayer)}
      </button>
    </>
  )
}
