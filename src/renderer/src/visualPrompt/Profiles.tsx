import { useT as useLocaleText } from '../i18n'
import { matches as searchBy } from '../i18n/search'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { assetUrl } from '../../../shared/media'
import {
  type Profile,
  type Binding,
  type Kind,
  refTypes,
  kinds,
  groups,
  modes
} from '../../../shared/visualPrompt/model'
import { create, copy, remove, actor, impact, sheet } from '../../../shared/visualPrompt/profiles'
import { outfits, positions, emotions, sheetEmotions } from '../../../shared/visualPrompt/presets'
import { writeProfile } from '../../../shared/visualPrompt/files'
import { useProjectStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import { call } from '../ai/state'
import { useVisual, change, changeProfile, configure, doc, load, save, safe, set, toggle } from './state'
import { type Item, type Context, word, Pick, Dual, copyText } from './ui'
type Refs = Binding['refs']
function References({ refs, on }: { refs: Refs; on: (x: Refs) => void }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    images = useProjectStore((s) => s.project.mediaAssets).filter((v) => v.type === 'image'),
    offline = useProjectStore((s) => s.offline)
  return (
    <>
      <select
        value=""
        onChange={(e) =>
          safe(() => on([...refs, { id: e.target.value, type: 'Character', primary: !refs.length }]))
        }
      >
        <option disabled value="">
          {l(...ui55.visualPrompt.uiAddFromMediaLibrary)}
        </option>
        {images
          .filter((x) => !refs.some((r) => r.id === x.id))
          .map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
      </select>
      {refs.map((r, i) => {
        const file = images.find((x) => x.id === r.id)
        return (
          <div key={i} className="vp-bar">
            {file && !offline.includes(r.id) ? (
              <>
                <img alt={uiText55('aPreview')} loading="lazy" src={assetUrl(file.id, null)} />
                {file.name}
              </>
            ) : (
              <b className="vp-warn">
                {l(...ui55.common.uiMissing)} · {r.id}
              </b>
            )}
            <Pick
              items={refTypes}
              value={r.type}
              on={(type) => on(refs.map((x) => (x === r ? { ...r, type } : x)))}
            />
            <button
              aria-pressed={r.primary}
              onClick={() => safe(() => on(refs.map((x) => ({ ...x, primary: x === r }))))}
            >
              {l(...ui55.visualPrompt.uiPrimary)}
            </button>
            <button
              aria-label={uiText55('aRemove')}
              onClick={() => safe(() => on(refs.filter((x) => x !== r)))}
            >
              ×
            </button>
          </div>
        )
      })}
    </>
  )
}
export function Gallery({ v, d, data }: Item) {
  const l = useLabel()
  return (
    <>
      <p>{l(...ui55.visualPrompt.uiLocalLinksOnlyNoImageUpload)}</p>
      <h3>{l(...ui55.common.uiProject)}</h3>
      <References refs={data.config.refs} on={(refs) => configure({ refs })} />
      <h3>{l(...ui55.common.uiShot)}</h3>
      <References refs={d.link.refs} on={(refs) => change(v, { link: { ...d.link, refs } })} />
    </>
  )
}
function Outfit({
  profiles,
  p,
  value,
  on
}: {
  profiles: Profile[]
  p: Profile
  value: string
  on: (id: string) => void
}) {
  const l = useLabel()
  return (
    <select value={value} aria-label={word('Costume')} onChange={(e) => safe(() => on(e.target.value))}>
      <option value="">{l(...ui55.visualPrompt.uiDefaultOutfit)}</option>
      {profiles
        .filter((v) => v.owner === p.id)
        .map((v) => (
          <option value={v.id} key={v.id}>
            {l(...v.name)}
          </option>
        ))}
    </select>
  )
}
export function Profiles({ v, d, data }: Item) {
  const l = useLabel(),
    [kind, pick] = useState<Kind>('Character'),
    [emotion, feel] = useState(0),
    [combined, combine] = useState(true),
    id = useVisual((s) => s.profile),
    p = data.profiles.find((x) => x.id === id),
    [owner, select] = useState(''),
    [search, filter] = useState('')
  function createProfile() {
    if (kind === 'Costume' && !owner) throw Error('costume')
    const n = data.profiles.length + 1
    changeProfile(create(kind, [kind + ' ' + n, word(kind) + ' ' + n], {}, kind === 'Costume' ? owner : ''))
  }
  return (
    <>
      <div className="vp-bar">
        <Pick value={kind} on={pick} items={kinds} />
        {kind === 'Costume' && (
          <select value={owner} onChange={(e) => select(e.target.value)}>
            <option value="">{l(...ui55.visualPrompt.uiChooseOwner)}</option>
            {data.profiles
              .filter((x) => x.kind === 'Character')
              .map((x) => (
                <option key={x.id} value={x.id}>
                  {l(...x.name)}
                </option>
              ))}
          </select>
        )}
        <button className="vp-primary" onClick={() => safe(createProfile)}>
          + {l(...ui55.visualPrompt.uiCreate)}
        </button>
        <button onClick={() => safe(() => load(true))}>{l(...ui55.visualPrompt.uiImportProfile)}</button>
      </div>
      <input
        type="search"
        value={search}
        placeholder={l(...ui55.common.uiSearch)}
        onChange={(e) => filter(e.target.value)}
      />
      <select value={id} onChange={(e) => set({ profile: e.target.value })}>
        <option value="">{l(...ui55.visualPrompt.uiProfileLibrary)}</option>
        {data.profiles
          .filter((x) => searchBy(search, ...x.name))
          .map((x) => (
            <option value={x.id} key={x.id}>
              {word(x.kind)} · {l(...x.name)}
            </option>
          ))}
      </select>
      {p && (
        <>
          <div className="vp-bar">
            <b>
              v{p.version} · {impact(data).get(p.id)?.size ?? 0} {l(...ui55.visualPrompt.uiLinkedShots)}
            </b>
            <button onClick={() => safe(() => changeProfile({ ...copy(p), outfit: '' }))}>
              {l(...ui55.common.uiDuplicate)}
            </button>
            <button onClick={() => safe(() => save(remove(data, p)))}>{l(...ui55.common.uiDelete)}</button>
            <button
              onClick={() =>
                safe(() =>
                  call({ op: 'storyboardFile', visual: true, format: 'JSON', text: writeProfile(p) })
                )
              }
            >
              {l(...ui55.visualPrompt.uiExportProfile)}
            </button>
          </div>
          {(['name', ...groups[p.kind]] as const).map((key) => (
            <Dual
              key={key}
              title={word(key)}
              value={key === 'name' ? p.name : p.traits[key]}
              presets={key === 'upper' ? outfits : key === 'expression' ? emotions : []}
              disabled={p.locks.includes(key)}
              lock={() => changeProfile({ ...p, locks: toggle(p.locks, key) })}
              on={(value) =>
                changeProfile(
                  key === 'name' ? { ...p, name: value } : { ...p, traits: { ...p.traits, [key]: value } },
                  key
                )
              }
            />
          ))}
          {p.kind === 'Character' && (
            <>
              <Outfit
                profiles={data.profiles}
                p={p}
                value={p.outfit}
                on={(outfit) => changeProfile({ ...p, outfit })}
              />
              <button onClick={() => safe(() => changeProfile({ ...p, locks: toggle(p.locks, 'outfit') }))}>
                {p.locks.includes('outfit')
                  ? l(...ui55.visualPrompt.uiUnlockOutfit)
                  : l(...ui55.visualPrompt.uiLockOutfit)}
              </button>
            </>
          )}
          <h3>{word('References')}</h3>
          <References refs={p.refs} on={(refs) => changeProfile({ ...p, refs })} />
          {p.kind === 'Character' && (
            <details>
              <summary>{l(...ui55.visualPrompt.uiCharacterSheetPrompts)}</summary>
              <select value={emotion} onChange={(e) => feel(+e.target.value)}>
                {sheetEmotions.map((a, i) => (
                  <option key={i} value={i}>
                    {l(...a)}
                  </option>
                ))}
              </select>
              <label>
                <input type="checkbox" checked={combined} onChange={() => combine(!combined)} />
                {l(...ui55.visualPrompt.uiSingleSheet)}
              </label>
              {sheet(data, p, combined, emotion).map(([en, ko], i) => (
                <section key={i}>
                  {en}
                  <br />
                  {ko}
                  <button onClick={() => safe(() => copyText(en + '\n' + ko))}>
                    {l(...ui55.common.uiCopy)}
                  </button>
                </section>
              ))}
            </details>
          )}
        </>
      )}
      <Cast {...{ v, d, data }} />
    </>
  )
}
export function Cast({ v, d, data }: Item) {
  const l = useLabel(),
    list = data.profiles,
    link = d.link
  const patch = (a: Partial<Binding>, key?: string) => change(v, { link: { ...link, ...a } }, key)
  return (
    <>
      <h3>{l(...ui55.visualPrompt.uiInThisShot)}</h3>
      <Pick items={modes} value={data.config.mode} on={(mode) => configure({ mode })} />
      {(['Character', 'Location', 'Object'] as const).map((k) => (
        <section key={k}>
          <b>{word(k)}</b>
          <div className="vp-bar">
            {list
              .filter((x) => x.kind === k)
              .map((p) => {
                const active =
                  k === 'Location'
                    ? p.id === link.location
                    : k === 'Object'
                      ? link.objects.includes(p.id)
                      : link.cast.some((a) => a.id === p.id)
                return (
                  <button
                    key={p.id}
                    aria-pressed={active}
                    onClick={() =>
                      safe(() =>
                        patch(
                          k === 'Location'
                            ? { location: active ? '' : p.id }
                            : k === 'Object'
                              ? { objects: toggle(link.objects, p.id) }
                              : {
                                  cast: active
                                    ? link.cast.filter((a) => a.id !== p.id)
                                    : [...link.cast, actor(p.id, link.cast.length)]
                                }
                        )
                      )
                    }
                  >
                    {l(...p.name)}
                  </button>
                )
              })}
          </div>
        </section>
      ))}
      {link.cast.map((a, i) => {
        const p = list.find((x) => x.id === a.id)
        if (!p)
          return (
            <button key={i} onClick={() => safe(() => patch({ cast: link.cast.filter((x) => x !== a) }))}>
              {l(...ui55.visualPrompt.uiRemoveMissingActor)}
            </button>
          )
        return (
          <details key={a.id}>
            <summary>
              {l(...p.name)} · {l(...a.position)}
            </summary>
            <Outfit
              profiles={list}
              p={p}
              value={a.outfit}
              on={(outfit) => patch({ cast: link.cast.map((x) => (x === a ? { ...a, outfit } : x)) })}
            />
            {(
              [
                'position',
                'facing',
                'action',
                'expression',
                'interaction',
                'distance',
                'scale',
                'occlusion'
              ] as const
            ).map((k) => (
              <Dual
                key={k}
                title={word(k)}
                value={a[k]}
                presets={k === 'expression' ? emotions : k === 'position' ? positions : []}
                on={(val) =>
                  patch({ cast: link.cast.map((x) => (x === a ? { ...a, [k]: val } : x)) }, a.id + k)
                }
              />
            ))}
          </details>
        )
      })}
      <label>
        <input
          type="checkbox"
          checked={link.elapsed}
          onChange={() => safe(() => patch({ elapsed: !link.elapsed }))}
        />
        {l(...ui55.visualPrompt.uiTimeHasElapsed)}
      </label>
      <input
        value={link.exception}
        maxLength={500}
        placeholder={l(...ui55.visualPrompt.uiExceptionReasonForWarnings)}
        onChange={(e) => safe(() => patch({ exception: e.target.value.trimStart() }, 'exception'))}
      />
    </>
  )
}
export function ApplyLinks({ v, d, data, rows }: Context) {
  const l = useLabel(),
    ids = useVisual((s) => s.ids)
  function apply(chapter: boolean) {
    const map = new Map(data.docs.map((x) => [x.shot, x]))
    for (const x of rows)
      if (x !== v && (chapter ? x.s.chapter === v.s.chapter : ids.includes(x.h.id))) {
        const old = doc(x, data)
        if (
          old.locks.length ||
          old.approved ||
          old.link.exception ||
          old.link.cast.length ||
          old.link.location ||
          old.link.objects.length
        )
          continue
        map.set(x.h.id, {
          ...old,
          link: { ...old.link, cast: d.link.cast, location: d.link.location, objects: d.link.objects },
          revision: old.revision + 1,
          updated: Date.now()
        })
      }
    save({ ...data, docs: [...map.values()] })
  }
  return (
    <>
      <p>{l(...ui55.visualPrompt.uiCopyProfilesToUnassignedUnlockedShots)}</p>
      <button onClick={() => safe(() => apply(false))}>
        {word('Selection')} · {ids.length}
      </button>
      <button onClick={() => safe(() => apply(true))}>{word('Chapter')}</button>
    </>
  )
}
