import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useMemo, useState } from 'react'
import { assetUrl } from '../../../shared/media'
import { sources } from '../../../shared/visualPrompt/direction'
import { validate } from '../../../shared/visualPrompt/validate'
import { current, fields } from '../../../shared/visualPrompt/model'
import { choose } from '../../../shared/visualPrompt/batch'
import { references, impact } from '../../../shared/visualPrompt/profiles'
import { styles } from '../../../shared/visualPrompt/styles'
import { openAI } from '../ai/state'
import { useProjectStore, useWorkspaceStore } from '../stores/editor'
import { useLabel } from '../components/engine/state'
import {
  useVisual,
  set,
  tabs,
  views,
  plan,
  book,
  doc,
  change,
  configure,
  execute,
  stop,
  toggle,
  safe,
  board
} from './state'
import { type Context, word, reason, Pick, copyText } from './ui'
import { Editor, Structured, Compare, lockField } from './Editor'
import { Profiles, Gallery, Cast } from './Profiles'
import { Model, Style, Batch, Export, Target, Plan } from './Production'
import './visual.css'
function go(shot: string) {
  set({ shot, translation: undefined, error: '', status: '', tab: 'Edit' })
}
function Rail({ data, rows, v, issues }: Context) {
  const uiText55 = useLocaleText()

  const u = useVisual(),
    l = useLabel(),
    [y, scroll] = useState(0),
    [only, filter] = useState(''),
    [star, favorites] = useState(false)
  const links = useMemo(() => impact(data), [data]),
    docs = useMemo(() => new Map(data.docs.map((d) => [d.shot, d])), [data]),
    warnings = new Set(issues.map((i) => i.shot))
  const list = rows.filter(
    (x) =>
      (!u.chapter || x.s.chapter === u.chapter) &&
      (!star || docs.get(x.h.id)?.star) &&
      (!only || links.get(only)?.has(x.h.id)) &&
      (!u.filter ||
        [x.body, x.s.title, x.h.description, current(docs.get(x.h.id))?.en, current(docs.get(x.h.id))?.ko]
          .join(' ')
          .toLowerCase()
          .includes(u.filter.toLowerCase()))
  )
  const height = u.view === 'Cards' ? 236 : u.view === 'Table' ? 49 : 76,
    start = Math.max(0, Math.min(list.length - 25, Math.floor(y / height) - 3))
  return (
    <aside className="vp-rail">
      <select value={u.chapter} onChange={(e) => set({ chapter: e.target.value })}>
        <option value="">{l(...ui55.common.uiAllChapters)}</option>
        {board().chapters.map((x) => (
          <option value={x.id} key={x.id}>
            {x.title}
          </option>
        ))}
      </select>
      <select value={only} onChange={(e) => filter(e.target.value)}>
        <option value="">{l(...ui55.visualPrompt.uiAllProfiles)}</option>
        {data.profiles.map((p) => (
          <option key={p.id} value={p.id}>
            {l(...p.name)} · {links.get(p.id)?.size ?? 0}
          </option>
        ))}
      </select>
      <input
        value={u.filter}
        onChange={(e) => set({ filter: e.target.value })}
        placeholder={l(...ui55.visualPrompt.uiSearchScriptOrPrompt)}
      />
      <div className="vp-bar">
        <button aria-label={uiText55('aStar')} onClick={() => favorites(!star)} aria-pressed={star}>
          ★
        </button>
        <button onClick={() => set({ ids: list.map((x) => x.h.id) })}>
          {word('All')} {list.length}
        </button>
        <button onClick={() => set({ ids: [] })}>× {u.ids.length}</button>
      </div>
      <div className="vp-scroll" onScroll={(e) => scroll(e.currentTarget.scrollTop)}>
        <div style={{ height: list.length * height, paddingTop: start * height }}>
          {list.slice(start, start + 40).map((x) => {
            const id = x.h.id,
              d = docs.get(id),
              a = current(d),
              refs = d && references(data, d),
              image = refs?.assets[0]
            return (
              <div key={id} style={{ height }} className="vp-row">
                <input
                  aria-label={word('Selection') + ' ' + id}
                  type="checkbox"
                  checked={u.ids.includes(id)}
                  onChange={() => set({ ids: toggle(u.ids, id) })}
                />
                <button aria-pressed={x === v} onClick={() => go(id)}>
                  <b>
                    {d?.star ? '★ ' : ''}
                    {x.index + 1}.{x.shotIndex + 1} ·{' '}
                    {x.eligible
                      ? 'AI'
                      : x.s.footage === 'Required'
                        ? l(...ui55.visualPrompt.uiOriginal)
                        : l(...ui55.visualPrompt.uiAlternate)}{' '}
                    <span className={warnings.has(id) ? 'vp-warn' : 'vp-ok'}>
                      {warnings.has(id) ? '⚠' : a ? '✓' : '–'}
                    </span>
                  </b>
                  <span>{x.s.title}</span>
                  {u.view !== 'Table' && <small>{x.body}</small>}
                  {u.view === 'Cards' && (
                    <>
                      {image && <img alt={uiText55('aPreview')} loading="lazy" src={assetUrl(image, null)} />}
                      <span>{refs?.profiles.map((p) => l(...p.name)).join(', ')}</span>
                      <span>
                        {l(...styles[data.config.style].name)} · {d?.intent.ratio?.[0]}
                      </span>
                      <span>{a?.en}</span>
                      <span>{a?.ko}</span>
                      <small>
                        {l(...ui55.visualPrompt.uiEnginePending)} · {refs?.assets.length ?? 0} {word('refs')}
                      </small>
                    </>
                  )}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </aside>
  )
}
function Validation({ issues, rows }: Context) {
  const l = useLabel(),
    [limit, more] = useState(100)
  return (
    <>
      <h3>
        {word('Validate')} · {issues.length}
      </h3>
      {issues.slice(0, limit).map((x, i) => {
        const a = rows.find((v) => v.h.id === x.shot)!
        return (
          <section key={i}>
            <button
              className={x.level === 'Blocked' ? 'vp-error' : 'vp-warn'}
              onClick={() => {
                go(x.shot)
                const field = fields.find((f) => f === x.field)
                if (field) {
                  set({ field, tab: 'Structured' })
                  requestAnimationFrame(() =>
                    document.getElementById('vp-' + field)?.scrollIntoView({ block: 'center' })
                  )
                }
              }}
            >
              {a.index + 1}.{a.shotIndex + 1} · {word(x.level)} · {word(x.field)}
            </button>{' '}
            {reason(x.code)} {x.detail}
          </section>
        )
      })}
      {issues.length > limit && <button onClick={() => more(limit + 100)}>{l(...ui55.common.uiMore)}</button>}
    </>
  )
}
function Actions({ v, rows, data, issues, d }: Context) {
  const l = useLabel(),
    u = useVisual(),
    q = u.plan,
    one = (force = false) => plan(choose(data, rows, issues, { ...u, shot: v.h.id, scope: 'Shot' }), force)
  const selected = () => plan(choose(data, rows, issues, { ...u, shot: v.h.id, scope: 'Selection' }))
  useEffect(() => {
    function on(e: KeyboardEvent) {
      if (
        e.isComposing ||
        e.keyCode === 229 ||
        e.defaultPrevented ||
        e.metaKey ||
        useWorkspaceStore.getState().dialog ||
        (e.target instanceof Element && e.target.closest('input,select,textarea,[contenteditable=true]'))
      )
        return
      const c = e.code
      let action: (() => unknown) | undefined
      if (c === 'Escape' && (u.busy || q || u.translation)) action = stop
      else if (!u.busy && !q) {
        if (e.ctrlKey && !e.altKey) {
          if (c === 'KeyG' && e.shiftKey) action = selected
          if (c === 'KeyR' && !e.shiftKey) action = () => one(true)
          if (c === 'KeyC' && e.shiftKey && current(d)) action = () => copyText(current(d)!.en)
          if (c === 'KeyL')
            action = e.shiftKey
              ? () => configure({ styleLock: !data.config.styleLock })
              : () => lockField(v, u.field)
        } else if (e.altKey && !e.shiftKey) {
          if (e.ctrlKey && c === 'KeyG') action = () => set({ tab: 'Batch' })
          if (!e.ctrlKey && (c === 'ArrowLeft' || c === 'ArrowRight'))
            action = () =>
              go(rows.find((x) => x.index === v.index + (c === 'ArrowLeft' ? -1 : 1))?.h.id ?? v.h.id)
        }
      }
      if (action) {
        e.preventDefault()
        e.stopImmediatePropagation()
        safe(action)
      }
    }
    window.addEventListener('keydown', on, true)
    return () => window.removeEventListener('keydown', on, true)
  })
  if (q)
    return (
      <div className="vp-alert">
        <b>
          {q.model ? tokenName(q.model) : l(...ui55.visualPrompt.uiLocalTemplate)} · {q.list.length} ×{' '}
          {q.count} {l(...ui55.visualPrompt.uiVersions)}
        </b>{' '}
        · {l(...ui55.visualPrompt.uiTextRequestsUpTo)} {q.price.requests} ·{' '}
        {q.price.cost === null ? l(...ui55.visualPrompt.uiUnknownCost) : '$' + q.price.cost} ·{' '}
        {l(...ui55.visualPrompt.uiReferenceAnalysis0FutureImagesCost)} × {q.price.images}
        {q.model && !q.model.local && (
          <strong>{l(...ui55.visualPrompt.uiExternalServiceReceivesSelectedSceneText)}</strong>
        )}
        <small>{q.list.map((x) => x.index + 1 + '.' + (x.shotIndex + 1)).join(' · ')}</small>
        <button data-testid="vp-confirm" className="vp-primary" onClick={() => safe(execute)}>
          {l(...ui55.visualPrompt.uiConfirmWriting)}
        </button>
        <button onClick={stop}>{l(...ui55.common.uiCancel)}</button>
      </div>
    )
  if (u.busy)
    return (
      <div className="vp-alert">
        {u.busy} <button onClick={stop}>{l(...ui55.common.uiCancel)}</button>
      </div>
    )
  return (
    <div className="vp-bar">
      <Pick value={u.view} items={views} on={(view) => set({ view })} />
      <Model />
      <button
        className="vp-primary"
        data-testid="vp-generate"
        disabled={v.s.footage === 'Required' || (!v.eligible && !u.alternative && !d.alternative)}
        onClick={() => safe(() => one())}
      >
        {l(...ui55.common.uiGenerate)}
      </button>
      <button onClick={() => safe(selected)}>
        {l(...ui55.visualPrompt.uiGenerateSelected)} · {u.ids.length || 1}
      </button>
      <button disabled={!current(d)} onClick={() => safe(() => one(true))}>
        {l(...ui55.common.uiRegenerate)}
      </button>
      {!v.eligible && (
        <label>
          <input
            disabled={v.s.footage === 'Required'}
            type="checkbox"
            checked={u.alternative}
            onChange={() => set({ alternative: !u.alternative })}
          />
          {v.s.footage === 'Required' ? reason('original') : word('alternative')}
        </label>
      )}
    </div>
  )
}
function tokenName(m: { provider: string; model: string }) {
  return m.provider + ' / ' + m.model
}
const content = {
  Edit: Editor,
  Structured,
  Profiles,
  References: Gallery,
  Validate: Validation,
  Compare,
  Batch,
  Export,
  Plan
}
export function VisualPrompts() {
  const uiText55 = useLocaleText()

  const p = useProjectStore((s) => s.project),
    offline = useProjectStore((s) => s.offline),
    l = useLabel(),
    u = useVisual(),
    b = p.ai?.storyboard,
    data = b && book(),
    rows = useMemo(() => (b ? sources(b) : []), [b]),
    v = rows.find((x) => x.h.id === u.shot) ?? rows[0]
  const issues = useMemo(() => (data ? validate(data, rows, p, offline) : []), [data, rows, p, offline])
  if (!data || !v)
    return (
      <div className="vp">
        <p>{l(...ui55.visualPrompt.uiApplyAStoryboardFromYourScript)}</p>
        <button onClick={() => openAI('storyboard')}>{l(...ui55.common.uiStoryboard)}</button>
      </div>
    )
  const d = doc(v, data),
    props = { d, v, data, rows, issues },
    Body = u.tab !== 'Style' ? content[u.tab] : undefined,
    refs = references(data, d)
  return (
    <div data-testid="vp" className={'vp vp-' + u.view}>
      <Actions {...props} />
      <div className="vp-bar vp-tabs">
        {tabs.map((tab) => (
          <button
            data-testid={'vp-tab-' + tab}
            key={tab}
            aria-pressed={tab === u.tab}
            onClick={() => set({ tab })}
          >
            {word(tab)}
            {tab === 'Validate' ? ' ' + issues.length : ''}
          </button>
        ))}
      </div>
      <div className="vp-grid" inert={!!(u.plan || u.busy)}>
        {!['Editor', 'Full'].includes(u.view) && <Rail {...props} />}
        <main key={u.tab + v.h.id}>
          <div className="vp-scene">
            <div className="vp-bar">
              <button onClick={() => safe(() => change(v, { star: !d.star }))}>{d.star ? '★' : '☆'}</button>
              <b>
                {v.index + 1}.{v.shotIndex + 1} · {v.name} / {v.s.title}
              </b>
            </div>
            <p>{v.body}</p>
            <small>
              {v.h.description} · {v.h.camera} · {v.h.angle}
            </small>
            {refs.assets.map((id) => (
              <img alt={uiText55('aPreview')} key={id} loading="lazy" src={assetUrl(id, null)} />
            ))}
          </div>
          {Body ? <Body {...props} /> : <Style c={data.config} />}
        </main>
        {u.view === 'Split' && (
          <aside>
            <h3>{l(...ui55.visualPrompt.uiDirection)}</h3>
            <p>
              {l(...styles[data.config.style].name)} · {d.intent.ratio?.[0]}
            </p>
            {(['subject', 'environment', 'shot', 'lens', 'light', 'composition', 'palette'] as const).map(
              (k) => (
                <button
                  key={k}
                  className="vp-detail"
                  onClick={() => {
                    set({ field: k, tab: 'Structured' })
                    requestAnimationFrame(() =>
                      document.getElementById('vp-' + k)?.scrollIntoView({ block: 'center' })
                    )
                  }}
                >
                  {word(k)} · {l(...(d.intent[k] ?? ['—', '—']))}
                </button>
              )
            )}
            <Cast {...props} />
            <Target c={data.config} />
          </aside>
        )}
      </div>
      <div className="vp-bar vp-foot">
        <b>
          {l(...ui55.visualPrompt.uiPrompts)} {data.docs.filter(current).length} / {rows.length}
        </b>{' '}
        · {l(...ui55.common.uiPending)} {data.pending.length} · {l(...ui55.common.uiFailed)}{' '}
        {data.failed.length} · {l(...ui55.visualPrompt.uiImageEnginePending)}{' '}
        <span className="vp-ok">{u.status}</span>
        {u.error && (
          <button className="vp-error" role="alert" onClick={() => set({ error: '' })}>
            {reason(u.error)} ×
          </button>
        )}
      </div>
    </div>
  )
}
