import { useT as useLocaleText } from '../i18n'
import { ui55 } from '../i18n/labels'
import { useEffect, useState, useMemo } from 'react'
import { defaults, providers, kinds, type Candidate } from '../../../shared/stock/model'
import { isExternal, rank, usage, local, keywords } from '../../../shared/stock/search'
import { scopes } from '../../../shared/stock/plan'
import { originLabel, type Origin } from '../../../shared/imageGen/origin'
import { openAI, useAI } from '../ai/state'
import { init } from '../imageGen/state'
import { ko, useLabel } from '../components/engine/state'
import { useProjectStore } from '../stores/editor'
import { beginMedia } from '../timeline/drag'
import { pickMedia } from '../features/media'
import {
  ui,
  set,
  safe,
  data,
  rows,
  scene,
  keys,
  patch,
  translate,
  build,
  stop,
  find,
  apply,
  toggle,
  write,
  select,
  placeholder,
  favorite
} from './state'
import { Tabs, word, Pick, Num, errorText, preview, Credit } from './ui'
import { Inspect } from './Inspect'
import { Services, Coverage, Queue, History, Credits, Collections } from './Panels'
import './stock.css'
function Filters() {
  const u = ui(),
    f = u.filter,
    l = useLabel(),
    s = useAI((s) => s.info.settings),
    locked = s.mode === 'localOnly' || s.privacy === 'localOnly'
  const assets = useProjectStore((s) => s.project.mediaAssets)
  return (
    <>
      <h3>{l(...ui55.stock.uiSources)}</h3>
      {providers.map((p) => (
        <label key={p}>
          <input
            type="checkbox"
            checked={u.providers.includes(p)}
            disabled={isExternal(p) && (locked || !u.info.keys?.[p]) && !u.providers.includes(p)}
            onChange={() => set({ providers: toggle(u.providers, p) })}
          />
          {word(p)}
          {isExternal(p) && (!u.info.keys?.[p] || locked) && (
            <small> · {locked ? l(...ui55.common.uiLocalOnly) : l(...ui55.stock.uiKeyRequired)}</small>
          )}
        </label>
      ))}
      <button onClick={() => set({ tab: 'Services' })}>{l(...ui55.stock.uiManageKeys)}</button>
      <button onClick={() => safe(() => pickMedia(true))}>{l(...ui55.common.uiImportFolder)}</button>
      <details>
        <summary>{l(...ui55.stock.uiCatalogProjectMedia)}</summary>
        {assets
          .filter((a) => a.type === 'image' || a.type === 'video')
          .slice(0, 150)
          .map((a) => (
            <label key={a.id}>
              <input
                type="checkbox"
                checked={data().catalog.includes(a.id)}
                onChange={() => safe(() => write({ ...data(), catalog: toggle(data().catalog, a.id) }))}
              />
              {a.name}
            </label>
          ))}
      </details>
      <h3>{l(...ui55.stock.uiSearchFilters)}</h3>
      <Pick items={kinds} value={f.kind} on={(kind) => patch({ kind })} />
      <Pick
        items={['Any', 'Landscape', 'Portrait', 'Square'] as const}
        value={f.direction}
        on={(direction) => patch({ direction })}
      />
      <Pick
        items={['en', 'ko', 'ja', 'zh'] as const}
        value={f.lang}
        on={(lang) => patch({ lang })}
        label={l(...ui55.common.uiLanguage)}
      />
      <Pick items={['Relevant', 'Latest'] as const} value={f.sort} on={(sort) => patch({ sort })} />
      <label>
        <input type="checkbox" checked={f.safe} onChange={() => patch({ safe: !f.safe })} />
        {l(...ui55.stock.uiSafeSearchWhereAvailable)}
      </label>
      <Num
        label={l(...ui55.stock.uiMaxAPICallsSearch)}
        n={u.max}
        on={(max) => set({ max })}
        min={1}
        max={6}
      />
      <small>{l(...ui55.stock.uiFiltersAlsoApplyLocallyMissingMetadata)}</small>
      <select
        value=""
        onChange={(e) => {
          const [width, height] = e.target.value.split('x').map(Number)
          patch(f.direction === 'Portrait' ? { width: height, height: width } : { width, height })
        }}
      >
        <option disabled value="">
          {l(...ui55.stock.uiMinimumResolution)}
        </option>
        {['0x0', '640x360', '1280x720', '1920x1080', '2560x1440', '3840x2160', '7680x4320'].map((z, i) => (
          <option key={z} value={z}>
            {['—', 'SD', 'HD', 'Full HD', 'QHD', '4K', '8K'][i]}
          </option>
        ))}
      </select>
      {(['width', 'height', 'min', 'max', 'fps'] as const).map((k, i) => (
        <Num
          key={k}
          label={l(
            ['Width', 'Height', 'Min s', 'Max s', 'FPS'][i],
            ['너비', '높이', '최소 초', '최대 초', '프레임률'][i]
          )}
          n={f[k]}
          on={(n) => patch({ [k]: n })}
        />
      ))}
      {(['ratio', 'format', 'color', 'category', 'include', 'exclude'] as const).map((k, i) => (
        <label key={k}>
          {l(
            ['Ratio', 'Format', 'Color', 'Category', 'Include', 'Exclude'][i],
            ['비율', '형식', '색', '분류', '포함', '제외'][i]
          )}
          <input
            placeholder={['16:9', 'mp4', 'blue', 'industry', 'aerial', 'portrait'][i]}
            value={f[k]}
            onChange={(e) => patch({ [k]: e.target.value })}
          />
        </label>
      ))}
    </>
  )
}
function Matches({ list }: { list: Candidate[] }) {
  const u = ui(),
    l = useLabel(),
    plan = data().plan
  return (
    <>
      <div className="st-row">
        <Pick items={scopes} value={u.scope} on={(scope) => set({ scope })} />
        <Num label={l(...ui55.stock.uiTop)} min={1} max={30} n={u.top} on={(top) => set({ top })} />
        <button data-testid="st-build" onClick={() => safe(build)}>
          {l(...ui55.stock.uiPlanFromAvailableResults)}
        </button>
      </div>
      <p>{l(...ui55.stock.uiLocalMediaAndExistingResultsOnly)}</p>
      {!plan &&
        rows().map((v) => (
          <label key={v.h.id}>
            <input
              type="checkbox"
              checked={u.selected.includes(v.h.id)}
              onChange={() => set({ selected: toggle(u.selected, v.h.id) })}
            />
            {v.index + 1} · {v.s.title}
          </label>
        ))}
      {plan && (
        <small>
          {plan.rows.length} {l(...ui55.common.uiShots)} · {plan.rows.filter((r) => !r.ids.length).length}{' '}
          {l(...ui55.stock.uiWithoutMatches)} · Rev {plan.revision}
        </small>
      )}
      {plan?.rows.map((r, i) => (
        <section key={r.shot}>
          <label>
            <input
              type="checkbox"
              checked={u.selected.includes(r.shot)}
              onChange={() => set({ selected: toggle(u.selected, r.shot) })}
            />
            {i + 1} · {word(r.type)} · {rows().find((x) => x.h.id === r.shot)?.s.title}
          </label>
          <div className="st-row">
            {r.queries.slice(0, 5).map((q, j) => (
              <button key={j} onClick={() => set({ query: q, shot: r.shot, tab: 'Search' })}>
                {j + 1} · {q}
              </button>
            ))}
          </div>
          {r.ids.map((id) => {
            const x = list.find((x) => x.id === id)
            return (
              x && (
                <button
                  key={id}
                  onClick={() => {
                    select(x)
                    set({ shot: r.shot, tab: 'Search' })
                  }}
                >
                  {word(x.provider)} · {x.title || x.externalId}
                </button>
              )
            )
          })}
        </section>
      ))}
    </>
  )
}
function Card({ x }: { x: Candidate }) {
  const u = ui(),
    l = useLabel(),
    src = preview(x, true)
  return (
    <div
      className="st-card"
      draggable={!!x.media && !x.offline}
      onDragStart={(e) => beginMedia(e, [x.media], 'videoOnly')}
    >
      <button data-testid="st-card" aria-pressed={u.chosen === x.id} onClick={() => select(x)}>
        {src && <img loading="lazy" referrerPolicy="no-referrer" src={src} alt="" />}
        <b>{x.title || x.externalId}</b>
        <small>
          {x.offline ? l(...ui55.common.uiOffline) : (x.width ?? '—') + ' × ' + (x.height ?? '—')}{' '}
          {x.duration ? x.duration.toFixed(1) + 's' : ''} ·{' '}
          {x.origin ? originLabel(x.origin as Origin, ko()) : word(x.kind)}
        </small>
      </button>
      <Credit x={x} />
      <div className="st-row">
        <button onClick={() => safe(() => favorite(x))}>{data().favorites.includes(x.id) ? '★' : '☆'}</button>
        <input
          type="checkbox"
          aria-label={l(...ui55.common.uiCompare)}
          checked={u.compare.includes(x.id)}
          onChange={() => set({ compare: toggle(u.compare, x.id).slice(-4) })}
        />
        <small>{word(x.license.state)}</small>
      </div>
    </div>
  )
}
export function Stock() {
  const uiText55 = useLocaleText()

  const u = ui(),
    p = useProjectStore((s) => s.project),
    offline = useProjectStore((s) => s.offline),
    l = useLabel(),
    v = scene(),
    b = data()
  const [mode, view] = useState('Standard'),
    [limit, more] = useState(48)
  const all = useMemo(() => local(p, offline), [p, offline])
  const list = useMemo(() => {
    const cards = new Map([...b.records.map(placeholder), ...u.results, ...all].map((x) => [x.id, x]))
    for (const r of b.records) {
      const x = cards.get(r.id)
      if (x) cards.set(x.id, { ...x, ...r })
    }
    return [...cards.values()]
  }, [all, b, u.results])
  const chosen = list.find((x) => x.id === u.chosen)
  const words = keywords(u.query, v),
    q = u.query ? keywords(u.query).queries : words.queries
  const metrics = useMemo(() => {
    const used = usage(p),
      lookup = new Map(list.map((x) => [x.id, x]))
    const input = mode === 'Compare' ? list.filter((x) => u.compare.includes(x.id)) : u.results
    return input
      .map((x) =>
        rank(
          lookup.get(x.id) ?? x,
          q,
          v?.plan.stock.minimumDuration ?? 0,
          p.settings.width,
          p.settings.height,
          used.get(x.media)?.length,
          b.favorites.includes(x.id)
        )
      )
      .sort((a, b) => b.score - a.score)
  }, [p, list, mode, u.compare, u.results, v, b, u.query])
  const rating = metrics.find((r) => r.x.id === chosen?.id)
  useEffect(() => {
    safe(keys)
  }, [])
  useEffect(() => {
    if (!ui.getState().shot) set({ shot: rows()[0]?.h.id ?? '' })
    if (
      ui.getState().providers.join() === 'Local' &&
      !ui.getState().query &&
      JSON.stringify(ui.getState().filter) === JSON.stringify(defaults())
    )
      set({ results: all, chosen: ui.getState().chosen || all[0]?.id || '' })
  }, [all])
  return (
    <div className="st" data-testid="stock">
      <Tabs />
      <div className="st-row st-search">
        <select
          data-testid="st-shot"
          value={u.shot}
          onChange={(e) =>
            set({ shot: e.target.value, query: '', translations: [], draft: undefined, ranges: [] })
          }
        >
          <option value="">{l(...ui55.stock.uiNoActiveShot)}</option>
          {rows().map((x) => (
            <option value={x.h.id} key={x.h.id}>
              {x.index + 1}.{x.shotIndex + 1} · {x.s.title}
            </option>
          ))}
        </select>
        <input
          data-testid="st-query"
          placeholder={l(...ui55.stock.uiSearchKeywordsNameOrTag)}
          value={u.query}
          maxLength={100}
          onChange={(e) => set({ query: e.target.value, translations: [] })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) safe(() => find())
          }}
        />
        <button data-testid="st-find" className="st-main" onClick={() => safe(() => find())}>
          {l(...ui55.common.uiSearch)}
        </button>
        <button onClick={() => safe(translate)} disabled={!u.query}>
          {l(...ui55.stock.uiLocalAIKeywords)}
        </button>
        {u.busy && <button onClick={stop}>{l(...ui55.common.uiCancel)}</button>}
        {v && (
          <button
            onClick={() => {
              init(v.h.id)
              openAI('imageGen')
            }}
          >
            {l(...ui55.common.uiGenerateImage)}
          </button>
        )}
      </div>
      {u.draft ? (
        <main className="st-panel">
          <h3>
            {l(...ui55.stock.uiReviewPlacement)} · {u.draft.plan.ops.length}
          </h3>
          <div className="st-row">
            <button data-testid="st-apply" className="st-main" onClick={() => safe(apply)}>
              {l(...ui55.common.uiApplyToTimeline)}
            </button>
            <button onClick={() => set({ draft: undefined })}>{l(...ui55.common.uiCancel)}</button>
          </div>
          {u.draft.plan.ops.map((x) => (
            <p key={x.id}>
              {x.track} · {x.type} · {x.at}–{x.at + x.length}f
            </p>
          ))}
          {u.draft.plan.issues.map((x, i) => (
            <p key={i}>
              {x.code} · {x.detail}
            </p>
          ))}
        </main>
      ) : (
        <div className="st-grid">
          <aside>
            <Filters />
          </aside>
          <main className="st-panel">
            {u.tab === 'Services' ? (
              <Services />
            ) : u.tab === 'Matches' ? (
              <Matches list={list} />
            ) : u.tab === 'Coverage' ? (
              <Coverage />
            ) : u.tab === 'Downloads' ? (
              <Queue />
            ) : u.tab === 'Credits' ? (
              <Credits />
            ) : u.tab === 'History' ? (
              <History />
            ) : u.tab === 'Collections' ? (
              <Collections list={list} />
            ) : (
              <>
                <div className="st-row">
                  <Pick value={mode} items={['Compact', 'Standard', 'Large', 'List', 'Compare']} on={view} />
                  <b>
                    {metrics.length} {l(...ui55.stock.uiMatches)}
                  </b>
                  {u.providers.some(isExternal) && (
                    <>
                      <button
                        aria-label={uiText55('aPrevious')}
                        disabled={u.page === 1}
                        onClick={() => safe(() => find(u.page - 1))}
                      >
                        ‹
                      </button>
                      {u.page}
                      <button
                        aria-label={uiText55('aNext')}
                        disabled={u.page >= 50}
                        onClick={() => safe(() => find(u.page + 1))}
                      >
                        ›
                      </button>
                    </>
                  )}
                </div>
                <small>{l(...ui55.stock.uiSuggestedTermsVerifyBeforeSearching)}</small>
                <div className="st-row">
                  {[...u.translations, ...words.queries].slice(0, 8).map((q, i) => (
                    <button key={i} onClick={() => set({ query: q })}>
                      {q}
                    </button>
                  ))}
                </div>
                {!metrics.length && <p>{l(...ui55.stock.uiTryAnotherTermImportAFolder)}</p>}
                <div className={'st-results st-' + mode}>
                  {metrics.slice(0, limit).map((r) => (
                    <section key={r.x.id}>
                      <Card x={r.x} />
                      <small>
                        {l(...ui55.stock.uiFit)} · {r.score} / 100 · {r.used} {l(...ui55.stock.uiUses)}
                      </small>
                    </section>
                  ))}
                </div>
                {metrics.length > limit && (
                  <button onClick={() => more(limit + 48)}>{l(...ui55.common.uiMore)}</button>
                )}
              </>
            )}
          </main>
          <aside>
            {rating && (
              <details>
                <summary>
                  {l(...ui55.stock.uiHowThisScoreWorks)} · {rating.score}
                </summary>
                {rating.evidence.map((r) => (
                  <p key={r.key}>
                    {word(r.key)} · {r.weight}% · {r.value === null ? 'N/A' : r.value.toFixed(2)}
                  </p>
                ))}
                <small>{l(...ui55.stock.uiMetadataOnlyUnknownsExcludedFavoriteBonus)}</small>
              </details>
            )}
            {chosen && <Inspect key={chosen.id + u.shot + chosen.media} item={chosen} />}
          </aside>
        </div>
      )}
      <div className="st-row st-foot">
        {u.error ? (
          <button role="alert" className="st-warn" onClick={() => set({ error: '' })}>
            {errorText(u.error)} ×
          </button>
        ) : (
          <span>{u.msg || l(...ui55.stock.uiReviewUsageBeforeLinking)}</span>
        )}
        <small>
          {u.providers.map(word).join(' · ')} · {u.calls} / {u.max} · {u.tasks.length}{' '}
          {l(...ui55.stock.uiRequests)}
        </small>
      </div>
    </div>
  )
}
