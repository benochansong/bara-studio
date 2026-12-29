import { Profiles } from './Profiles'
import { useMemo, useState } from 'react'
import { assetUrl } from '../../../shared/media'
import { compare, usage, type Scope } from '../../../shared/exchange/timeline'
import { modes, fits, type Fit, type Link } from '../../../shared/exchange/model'
import { useProjectStore } from '../stores/editor'
import { format } from '../i18n/runtime'
import { useCanvasText } from './labels'
import { apply, choose, locateAll, patch, changeLink, restore, run, send, useLinks } from './controller'
function packageItem({ assetId, partHash, name, visible, locked, layerId, blend }: Link['current']) {
  return { assetId, partHash, name, visible, locked, layerId, blend }
}
export function Links() {
  const x = useCanvasText(),
    s = useLinks()
  const p = useProjectStore((a) => a.project)
  const refs = useMemo(() => usage(p), [p])
  const [filter, set] = useState('AllAssets'),
    [pos, scroll] = useState(0)
  const all = p.canvasLinks ?? []
  function status(l: Link) {
    if (!l.handle) return 'embedded'
    if (l.mode === 'locked') return 'locked'
    return s.changes[l.id] ?? 'linked'
  }
  const rows = all.filter(
    (l) =>
      filter === 'AllAssets' ||
      status(l) === filter ||
      (filter === 'canvas' && l.application === 'BARA CANVAS')
  )
  const first = Math.max(0, Math.min(rows.length - 1, Math.floor(pos / 54) - 1))
  const l = rows.find((a) => a.id === s.selected) ?? rows[0]
  const [scope, target] = useState<Scope>('project'),
    [fit, size] = useState<Fit>('visual'),
    [custom, input] = useState(100)
  const [include, source] = useState('')
  const sheet = s.sheet
  const a = l?.current,
    b = sheet?.parts.find((v) => v.layerId === a?.layerId)
  const changed = l && sheet ? compare(l, sheet) : ''
  const matches = all.filter((v) => v.handle && v.handle === l?.handle)
  const group = sheet ? matches.filter((v) => v.mode !== 'locked' && compare(v, sheet) === 'modified') : []
  const check = (item: Link) => {
    patch({ selected: item.id, sheet: undefined, page: 'links', issue: '' })
    target('project')
    size('visual')
  }
  return (
    <div className="bxGrid">
      <div className="bxList">
        <select
          aria-label={x('Filter')}
          value={filter}
          onChange={(e) => {
            set(e.target.value)
            scroll(0)
            patch({ sheet: undefined })
          }}
        >
          {[
            'AllAssets',
            'linked',
            'modified',
            'locked',
            'embedded',
            'missing',
            'offline',
            'conflict',
            'canvas'
          ].map((v) => (
            <option value={v} key={v}>
              {v === 'canvas' ? 'BARA CANVAS' : x(v)}
            </option>
          ))}
        </select>
        <div className="bxVirtual" onScroll={(e) => scroll(e.currentTarget.scrollTop)} key={filter}>
          <div style={{ height: rows.length * 54, position: 'relative' }}>
            {rows.slice(first, first + 16).map((v, i) => (
              <button
                type="button"
                data-testid="canvas-row"
                key={v.id}
                style={{ top: (i + first) * 54 }}
                aria-pressed={v === l}
                onClick={() => check(v)}
              >
                <img alt="" loading="lazy" src={assetUrl(v.current.assetId, null)} />
                <span>
                  {v.current.name}
                  <small>
                    {x(status(v))} · {x(v.role)}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {!l ? (
        <div className="bxDetail">
          <p>{x('NoAssets')}</p>
          <button onClick={() => choose()}>{x('Pick')}</button>
        </div>
      ) : (
        <div className="bxDetail">
          {s.relinked > 0 && (
            <p role="status">
              {x('Relinked')} · {s.relinked}
            </p>
          )}
          <b>
            {l.application} / {a.name} · {x(status(l))}
          </b>
          <div className="bxPair">
            <div>
              <img alt={x('Current')} src={assetUrl(a.assetId, null)} />
              <small>
                {x('Current')} · {a.width} × {a.height} · {a.revision}
              </small>
            </div>
            {b && (
              <div>
                <img alt={x('New')} src={b.thumb} />
                <small>
                  {x('New')} · {b.width} × {b.height} · {sheet?.revision}
                </small>
              </div>
            )}
          </div>
          <small>
            {format().dateTime(a.modified)} · {a.source}
          </small>
          <small>
            {x('Usage')} ·{' '}
            {(refs.get(a.assetId) ?? [])
              .map((i) => i.name + ' / ' + i.clip.slice(0, 8) + (i.locked ? ' 🔒' : ''))
              .join(', ') || '—'}
          </small>
          <div className="bxActions">
            <button
              type="button"
              data-testid="canvas-compare"
              disabled={!l.handle}
              onClick={() => choose(l.handle, true)}
            >
              {x('Compare')}
            </button>
            <button type="button" onClick={() => choose(undefined, true)}>
              {x('Locate')}
            </button>
            <button
              type="button"
              data-testid="canvas-directory"
              disabled={!all.some((v) => v.handle)}
              onClick={() => locateAll()}
            >
              {x('RelinkAll')}
            </button>
            <button type="button" onClick={() => patch({ page: 'edit', asset: a.assetId, selected: l.id })}>
              {x('Edit')}
            </button>
            {l.handle && (
              <button
                type="button"
                onClick={() =>
                  run(async () => {
                    await send({ op: 'reveal', handle: l.handle! })
                  })
                }
              >
                {x('Reveal')}
              </button>
            )}
          </div>
          <Profiles key={l.id} link={l} />
          <label>
            {x('Mode')}
            <select
              data-testid="canvas-mode"
              value={l.mode}
              onChange={(e) => changeLink(l, { mode: e.target.value as Link['mode'] })}
            >
              {modes.map((m) => (
                <option key={m} value={m}>
                  {x(m)}
                </option>
              ))}
            </select>
          </label>
          {l.mode === 'auto' && <small>{x('AutoNote')}</small>}
          {sheet && (
            <>
              <b data-testid="canvas-delta">{x(changed)}</b>
              <small>
                {sheet.source} ·{' '}
                {sheet.parts
                  .filter(
                    (q) => q.layerId !== 'composite' && !matches.some((o) => o.current.layerId === q.layerId)
                  )
                  .map((q) => '+ ' + q.name)
                  .join(' · ')}{' '}
                {matches
                  .filter((o) => compare(o, sheet) === 'removed')
                  .map((o) => '− ' + o.current.name)
                  .join(' · ')}
              </small>
              <p className="warn">{x('Review')}</p>
              <label>
                {x('Scope')}
                <select value={scope} onChange={(e) => target(e.target.value as Scope)}>
                  {['project', 'sequence', 'clip'].map((v) => (
                    <option key={v} value={v}>
                      {x(v)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {x('Fit')}
                <select value={fit} onChange={(e) => size(e.target.value as Fit)}>
                  {fits.map((v) => (
                    <option key={v} value={v}>
                      {x(v)}
                    </option>
                  ))}
                </select>
              </label>
              {fit === 'custom' && (
                <input
                  type="number"
                  aria-label={x('custom')}
                  min={1}
                  max={2000}
                  value={custom}
                  onChange={(e) => input(Math.min(2000, Math.max(1, +e.target.value)))}
                />
              )}
              <div className="bxActions">
                <button
                  type="button"
                  data-testid="canvas-update"
                  className="bxPrimary"
                  disabled={!b || l.mode === 'locked'}
                  onClick={() => run(() => apply(sheet, [l], scope, fit, custom))}
                >
                  {x('Update')}
                </button>
                {group.length > 1 && (
                  <button type="button" onClick={() => run(() => apply(sheet, group, scope, fit, custom))}>
                    {x('All')}
                  </button>
                )}
                <button type="button" onClick={() => check(l)}>
                  {x('Keep')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    changeLink(l, { ignored: sheet.hash })
                    check(l)
                  }}
                >
                  {x('Ignore')}
                </button>
                <button type="button" onClick={() => patch({ page: 'import' })}>
                  {x('Add')}
                </button>
              </div>
            </>
          )}
          <div className="bxActions">
            {l.handle && (
              <button
                type="button"
                onClick={() => {
                  changeLink(l, { handle: null, mode: 'manual' })
                  check(l)
                }}
              >
                {x('Embed')} · {x('Detach')}
              </button>
            )}
            {l.handle && a.source.toLowerCase().endsWith('.bcanvas') && (
              <label>
                <input
                  type="checkbox"
                  data-testid="canvas-include"
                  checked={include === a.id}
                  onChange={(e) => source(e.target.checked ? a.id : '')}
                />
                {x('IncludeOriginal')}
              </label>
            )}
            <button
              type="button"
              data-testid="canvas-package"
              onClick={() =>
                run(async () => {
                  const { saved } = await send({
                    op: 'package',
                    assets: (matches.length ? matches : [l])
                      .map((o) => o.current)
                      .sort((u, v) => u.order - v.order)
                      .map(packageItem),
                    original: include === a.id && l.handle ? { handle: l.handle, hash: a.hash } : undefined,
                    name: p.name
                  })
                  patch({ saved })
                })
              }
            >
              {x('Package')}
            </button>
          </div>
          {l.versions
            .slice()
            .reverse()
            .map((v) => (
              <div key={v.id} className="bxActions">
                <img alt={v.name} src={assetUrl(v.assetId, null)} width="60" loading="lazy" />
                <button
                  type="button"
                  disabled={l.mode === 'locked'}
                  onClick={() => run(async () => restore(l, v))}
                >
                  {x('Restore')} · {v.revision}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    run(async () => {
                      const { saved } = await send({ op: 'package', assets: [packageItem(v)], name: p.name })
                      patch({ saved })
                    })
                  }
                >
                  {x('Package')}
                </button>
                <small>{format().dateTime(v.at)}</small>
              </div>
            ))}
        </div>
      )}
    </div>
  )
}
