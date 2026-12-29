import { useT as useLocaleText } from '../i18n'
import { matches as searchBy } from '../i18n/search'
import { ui55 } from '../i18n/labels'
import { useState } from 'react'
import { active, type Project } from '../../../shared/project'
import { defaults, type Board, continuity } from '../../../shared/storyboard/model'
import * as c from '../../../shared/storyboard/catalog'
import { rows } from '../../../shared/research/evidence'
import { output } from '../../../shared/storyboard/files'
import { patch } from '../../../shared/storyboard/edit'
import { fix, type Issue } from '../../../shared/storyboard/validate'
import { estimate } from '../../../shared/storyboard/generate'
import type { Report } from '../../../shared/storyboard/requirements'
import { ui, set, settings, safe, send, save, stage, load, choose, produce } from './state'
import { Pick, useWord } from './labels'
import { call, useAI, openAI } from '../ai/state'
import { useLabel } from '../components/engine/state'
export function Sidebar({ p, b, r, issues }: { p: Project; b?: Board; r?: Report; issues: Issue[] }) {
  const uiText55 = useLocaleText()

  const l = useLabel(),
    w = useWord(),
    { raw, k, ids, model, scope, proposal, section, chapter, filter } = ui(),
    d = p.ai?.writer?.draft,
    seq = active(p),
    models =
      useAI((s) => s.info.providers)
        .find((a) => a.id === 'ollama')
        ?.models.filter((x) => x.local && x.online && x.capabilities.includes('json')) ?? []
  const [route, routeTo] = useState<(typeof c.routes)[number]>('New Sequence'),
    [titles, overlay] = useState(false),
    [skip, exclude] = useState(true),
    [ext, format] = useState<(typeof c.formats)[number]>('JSON'),
    [kind, list] = useState<(typeof c.lists)[number]>('Storyboard'),
    [thumbs, include] = useState(false),
    [query, search] = useState('')
  const start = b?.scenes.find((v) => ids.includes(v.id)) ?? b?.scenes[0],
    bounds = estimate(k, k.target || 1)
  const view = section === 'settings' || !b
  return (
    <aside className="sb-panel">
      {view ? (
        <>
          <h3>{l(...ui55.storyboard.uiScriptTiming)}</h3>
          <Pick
            id="input"
            label={l(...ui55.common.uiInput)}
            items={c.inputs}
            value={k.input}
            set={(input) => settings({ input, selection: '' })}
          />
          {(k.input === 'Writer' || k.input === 'Captions') && (
            <select value={k.selection} onChange={(e) => settings({ selection: e.target.value })}>
              <option value="">{l(...ui55.storyboard.uiEntireScriptFirstTrack)}</option>
              {k.input === 'Writer'
                ? d &&
                  rows(d).map(({ v, c, p }) => (
                    <optgroup key={v.id} label={c.title}>
                      {c.paragraphs[0] === p && v === p.sentences[0] && (
                        <option value={c.id}>▣ {c.title}</option>
                      )}
                      {p.sentences[0] === v && <option value={p.id}>¶ {v.text.slice(0, 35)}</option>}
                      <option value={v.id}>{v.text.slice(0, 52)}</option>
                    </optgroup>
                  ))
                : seq.captions?.tracks.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.languageCode}
                    </option>
                  ))}
            </select>
          )}
          {k.input === 'Direct' && (
            <textarea
              data-testid="sb-input-text"
              rows={5}
              placeholder={l(...ui55.storyboard.uiChapterThenScriptOnNextLine)}
              value={raw}
              onChange={(e) => set({ raw: e.target.value })}
            />
          )}
          <div className="sb-flex">
            <button data-testid="sb-load" onClick={() => safe(load)}>
              {l(...ui55.common.uiOpenFile)}
            </button>
            <button onClick={() => openAI('writer')}>{l(...ui55.storyboard.uiScriptEditor)}</button>
          </div>
          <small>TXT · MD · JSON · SRT · VTT</small>
          <Pick
            id="style"
            label={l(...ui55.common.uiDirection)}
            items={c.styles}
            value={k.style}
            set={(style) => {
              const v = defaults(style)
              settings({ style, pace: v.pace, min: v.min, max: v.max, avg: v.avg })
            }}
          />
          <Pick
            id="mode"
            label={l(...ui55.common.uiSplit)}
            items={c.modes}
            value={k.mode}
            set={(mode) => settings({ mode })}
          />
          <Pick
            label={l(...ui55.common.uiPace)}
            items={Object.keys(c.pace) as (keyof typeof c.pace)[]}
            value={k.pace}
            set={(pace) => {
              const [min, max] = c.pace[pace]
              settings({ pace, min, max, avg: (min + max) / 2 })
            }}
          />
          {(['target', 'count', 'avg'] as const).map((v, i) => (
            <label key={v}>
              {l(['Target (s)', 'Scenes', 'Mean (s)'][i], ['목표 (초)', '장면 수', '평균 (초)'][i])}
              <input
                data-testid={'sb-' + v}
                type="number"
                min={0}
                value={k[v]}
                onChange={(e) => settings({ [v]: +e.target.value })}
              />
            </label>
          ))}
          <small>
            0 = {w('Auto')}{' '}
            {k.target > 0 && ' · ≈ ' + bounds.count + ' (' + bounds.min + '–' + bounds.max + ')'}
          </small>
          <details>
            <summary>{l(...ui55.storyboard.uiFineTuning)}</summary>
            {(['min', 'max', 'density', 'variation', 'pause'] as const).map((v, i) => (
              <label key={v}>
                {l(
                  ['Min (s)', 'Max (s)', 'Density', 'Variation', 'Silence (s)'][i],
                  ['최소 (초)', '최대 (초)', '밀도', '변화량', '무음 (초)'][i]
                )}
                <input
                  min="0"
                  type="number"
                  step=".1"
                  value={k[v]}
                  onChange={(e) => settings({ [v]: +e.target.value })}
                />
              </label>
            ))}
            <label>
              {l(...ui55.storyboard.uiMarkerFrames)}
              <input
                defaultValue={k.markers.join(',')}
                onBlur={(e) =>
                  settings({
                    markers: e.target.value
                      .split(',')
                      .map(Number)
                      .filter((n) => Number.isInteger(n) && n > 0)
                  })
                }
              />
            </label>
            <label>
              {w('Keyword')}
              <input value={k.terms} onChange={(e) => settings({ terms: e.target.value })} />
            </label>
            <Pick
              label={l(...ui55.common.uiLanguage)}
              items={['en', 'ko'] as const}
              value={k.lang}
              set={(lang) => settings({ lang })}
            />
          </details>
          <label>
            {l(...ui55.common.uiAnalysis)}
            <select value={model} onChange={(e) => set({ model: e.target.value })}>
              <option value="">{w('Rules')}</option>
              {models.map((m) => (
                <option key={m.model} value={m.model}>
                  {m.model}
                </option>
              ))}
            </select>
          </label>
          {b && (
            <>
              <Pick
                label={l(...ui55.storyboard.uiUpdate)}
                items={c.scopes}
                value={scope}
                set={(scope) => set({ scope })}
              />
              <button disabled={!!proposal} onClick={() => safe(() => produce(true))}>
                {l(...ui55.common.uiRegenerate3)}
              </button>
            </>
          )}
        </>
      ) : null}
      {b && r && (
        <>
          {section === 'style' && (
            <fieldset disabled={!!proposal}>
              <h3>{l(...ui55.storyboard.uiContinuity)}</h3>
              <label>
                <input
                  type="checkbox"
                  checked={b.profile.locked}
                  onChange={() =>
                    safe(() => save({ ...b, profile: { ...b.profile, locked: !b.profile.locked } }))
                  }
                />
                {l(...ui55.storyboard.uiLockStylePalette)}
              </label>
              <fieldset disabled={b.profile.locked}>
                <Pick
                  label={l(...ui55.storyboard.uiImageStyle)}
                  items={c.paintings}
                  value={b.profile.style}
                  set={(style) => safe(() => save({ ...b, profile: { ...b.profile, style } }))}
                />
                {(
                  [
                    'palette',
                    'lighting',
                    'contrast',
                    'camera',
                    'characters',
                    'clothes',
                    'locations',
                    'objects',
                    'environment',
                    'period',
                    'typography',
                    'brand'
                  ] as const
                ).map((key, i) => (
                  <div key={key}>
                    {l(key, '색상|조명|대비|카메라|인물|의상|장소|소품|환경|시대|서체|브랜드'.split('|')[i])}
                    <input
                      value={b.profile[key]}
                      onChange={(e) =>
                        safe(() =>
                          save({ ...b, profile: { ...b.profile, [key]: e.target.value } }, b.id + key)
                        )
                      }
                    />
                  </div>
                ))}
                <label>
                  {l(...ui55.storyboard.uiReference)}
                  <select
                    value={b.profile.reference}
                    onChange={(e) =>
                      safe(() => save({ ...b, profile: { ...b.profile, reference: e.target.value } }))
                    }
                  >
                    <option value="">—</option>
                    {p.mediaAssets
                      .filter((a) => a.type === 'image')
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  onClick={() => safe(() => save({ ...b, profile: continuity(k.style, k.lang === 'ko') }))}
                >
                  {l(...ui55.storyboard.uiResetProfile)}
                </button>
              </fieldset>
            </fieldset>
          )}
          {section === 'export' && (
            <>
              <h3>{l(...ui55.common.uiExport)}</h3>
              <Pick id="format" items={c.formats} value={ext} set={format} />
              <Pick label={l(...ui55.common.uiList)} items={c.lists} value={kind} set={list} />
              {ext === 'PDF' && (
                <label>
                  <input type="checkbox" checked={thumbs} onChange={(e) => include(e.target.checked)} />
                  {l(...ui55.storyboard.uiCachedThumbnails100)}
                </label>
              )}
              <button
                data-testid="sb-file"
                onClick={() =>
                  safe(async () => {
                    const v = await call(output(p, b, r, ext, kind, chapter || start!.chapter, thumbs))
                    if (v.saved) set({ info: l(...ui55.common.uiSaved) })
                  })
                }
              >
                {l(...ui55.storyboard.uiSaveFile)}
              </button>
            </>
          )}
          {section === 'send' && (
            <>
              <h3>{l(...ui55.storyboard.uiTimelinePlan)}</h3>
              <Pick items={c.routes} value={route} set={routeTo} />
              <label>
                <input type="checkbox" checked={skip} onChange={(e) => exclude(e.target.checked)} />
                {l(...ui55.storyboard.uiExcludeLocked)}
              </label>
              <label>
                <input type="checkbox" checked={titles} onChange={(e) => overlay(e.target.checked)} />
                {l(...ui55.storyboard.uiApprovedTitles)}
              </label>
              <p>{l(...ui55.storyboard.uiApprovedMediaOnlyMissingShotsRemain)}</p>
              {[false, true].map((sel) => (
                <button
                  data-testid={sel ? 'sb-some' : 'sb-all'}
                  key={String(sel)}
                  disabled={!!proposal || (!sel && route === 'Add Selection')}
                  onClick={() =>
                    safe(() =>
                      send({
                        mode: route,
                        ids: sel ? (ids.length ? ids : [start!.id]) : undefined,
                        exclude: skip,
                        graphics: titles
                      })
                    )
                  }
                >
                  {sel ? l(...ui55.storyboard.uiPreviewSelection) : l(...ui55.storyboard.uiPreviewAll)}
                </button>
              ))}
            </>
          )}
          {section === 'check' && (
            <>
              <h3>
                {l(...ui55.common.uiChecks)} · {issues.length}
              </h3>
              <input
                value={query}
                placeholder={l(...ui55.storyboard.uiFindIssues)}
                onChange={(e) => search(e.target.value)}
              />
              <div className="sb-warnings">
                {issues
                  .filter((v) => searchBy(query, w(v.code), v.code))
                  .map((v, i) => (
                    <div key={i}>
                      <button
                        onClick={() => {
                          set({ chapter: '', filter: 'All' })
                          choose(v.id)
                        }}
                      >
                        {r.byScene.get(v.id)![0].number + 1} · {w(v.level)} · {w(v.code)} {w(v.detail)}
                      </button>
                      {v.fix && (
                        <button
                          aria-label={uiText55('aRefresh')}
                          disabled={!!proposal}
                          onClick={() => safe(() => stage(patch(b, [v.id], (s) => fix(s, v.fix!))))}
                        >
                          ↻
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            </>
          )}
          <h3>
            {l(...ui55.storyboard.uiOutline)} · {b.chapters.length}
          </h3>
          <Pick
            label={l(...ui55.common.uiFilter)}
            value={filter}
            items={['All', 'Missing', 'Required', 'Favorites', 'Locked', ...c.visuals]}
            set={(filter) => set({ filter })}
          />
          <select value={chapter} onChange={(e) => set({ chapter: e.target.value })}>
            <option value="">{l(...ui55.common.uiAllChapters)}</option>
            {b.chapters.map((v, i) => (
              <option key={v.id} value={v.id}>
                {i + 1} · {v.title}
              </option>
            ))}
          </select>
          {chapter && (
            <button
              disabled={!!proposal}
              aria-pressed={b.chapters.find((v) => v.id === chapter)?.locked}
              onClick={() =>
                safe(() =>
                  save({
                    ...b,
                    chapters: b.chapters.map((v) => (v.id === chapter ? { ...v, locked: !v.locked } : v))
                  })
                )
              }
            >
              {l(...ui55.storyboard.uiChapterLock)}
            </button>
          )}
          <h3>
            {l(...ui55.storyboard.uiRequirements)} · {r.statistics.shots}
          </h3>
          {Array.from(r.types, ([key, n]) => (
            <label key={key}>
              <button onClick={() => set({ filter: key })}>{w(key)}</button>
              {n}
            </label>
          ))}
          <small>
            {l(...ui55.storyboard.uiFilesPlacementsMissingSourceChecks)} ·{' '}
            {[r.statistics.unique, r.statistics.placements, r.statistics.missing, r.statistics.check].join(
              ' / '
            )}
          </small>
        </>
      )}
    </aside>
  )
}
